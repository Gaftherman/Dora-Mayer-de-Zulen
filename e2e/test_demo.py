import json
import os
import re
import subprocess
import time
import urllib.error
import urllib.request
import unittest
from pathlib import Path
from tempfile import TemporaryDirectory
from urllib.parse import parse_qs, urlsplit
from uuid import uuid4

from selenium import webdriver
from selenium.common.exceptions import ElementClickInterceptedException, TimeoutException
from selenium.webdriver.common.by import By
from selenium.webdriver.support import expected_conditions as conditions
from selenium.webdriver.support.ui import Select, WebDriverWait


ROOT = Path(__file__).resolve().parents[1]
BASE_URL = os.environ.get("E2E_BASE_URL", "http://localhost:4200").rstrip("/")
COMPOSE = ["docker", "compose", "-f", "docker-compose.yml", "-f", "docker-compose.demo.yml"]
ARTIFACTS = ROOT / "e2e-artifacts"
FAMILY_BALANCES = (By.CSS_SELECTOR, 'section[aria-labelledby="family-balances"]')
FAMILY_ANNOUNCEMENTS = (By.CSS_SELECTOR, 'section[aria-labelledby="family-announcements"]')


def mysql(sql):
    result = subprocess.run(
        [
            *COMPOSE,
            "exec",
            "-T",
            "dora-mayer-db",
            "sh",
            "-euc",
            'MYSQL_PWD="$MYSQL_PASSWORD" mysql --batch --skip-column-names --default-character-set=utf8mb4 '
            '-h 127.0.0.1 -u "$MYSQL_USER" "$MYSQL_DATABASE"',
        ],
        input=sql,
        capture_output=True,
        encoding="utf-8",
        cwd=ROOT,
        timeout=30,
        check=False,
    )
    if result.returncode:
        raise RuntimeError(result.stderr)
    return result.stdout.strip()


class DemoTest(unittest.TestCase):
    def setUp(self):
        if os.environ.get("E2E_BROWSER", "chrome").lower() == "firefox":
            options = webdriver.FirefoxOptions()
            options.page_load_strategy = "eager"
            options.add_argument("--headless")
            options.add_argument("--width=1440")
            options.add_argument("--height=1040")
            self.browser = webdriver.Firefox(options=options)
        else:
            options = webdriver.ChromeOptions()
            options.page_load_strategy = "eager"
            options.add_argument("--headless")
            options.add_argument("--disable-dev-shm-usage")
            options.add_argument("--window-size=1440,1040")
            self.browser = webdriver.Chrome(options=options)
        self.addCleanup(self.browser.quit)
        self.browser.set_page_load_timeout(30)
        self.wait = WebDriverWait(self.browser, 20)
        self.navigate("/")

    def tearDown(self):
        if not hasattr(self, "browser"):
            return
        failed = any(
            test is self
            for test, _ in (*self._outcome.result.errors, *self._outcome.result.failures)
        )
        if failed:
            ARTIFACTS.mkdir(exist_ok=True)
            self.browser.save_screenshot(str(ARTIFACTS / f"{self._testMethodName}.png"))

    def fill(self, form, fields):
        for name, value in fields.items():
            field = form.find_element(By.CSS_SELECTOR, f'[formControlName="{name}"]')
            field.clear()
            field.send_keys(value)

    def accept(self, form, *names):
        for name in names:
            checkbox = form.find_element(By.CSS_SELECTOR, f'input[formControlName="{name}"]')
            self.assertFalse(checkbox.is_selected(), f"{name} debe quedar desmarcado al abrir")
            checkbox.click()
            self.assertTrue(checkbox.is_selected())

    def click(self, selector):
        def reachable(driver):
            # Deferred sections render only after scrolling; keep scrolling until the target exists.
            found = driver.find_elements(*selector)
            if not found:
                driver.execute_script("window.scrollTo(0,document.body.scrollHeight)")
                return False
            driver.execute_script("arguments[0].scrollIntoView({block:'center'})", found[0])
            return found[0] if found[0].is_displayed() and found[0].is_enabled() else False
        element = self.wait.until(reachable)
        self.browser.execute_script("arguments[0].scrollIntoView({block:'center'})", element)
        try:
            element.click()
        except ElementClickInterceptedException:
            # Fixed overlays (chat, banners) can cover the target on slower runners.
            self.browser.execute_script("arguments[0].click()", element)

    def navigate(self, path):
        self.browser.get(f"{BASE_URL}{path}")
        if path == "/":
            # Angular consumes the hydration marker when it takes over the prerendered DOM.
            selector = "app-root:not([ngh])"
        else:
            # Las rutas privadas y /privacidad/arco no se prerenderizan: basta el componente de la ruta.
            selector = "school-shell > :not(router-outlet)"
        self.wait.until(conditions.presence_of_element_located((By.CSS_SELECTOR, selector)))
        if path == "/":
            self.dismiss_announcement()

    ANNOUNCEMENT = (By.CSS_SELECTOR, '[role="dialog"][aria-labelledby="modal-announcement-title"]')

    def dismiss_announcement(self, timeout=10):
        """El último comunicado se abre solo (una vez por sesión) y taparía los clics de cada prueba."""
        try:
            WebDriverWait(self.browser, timeout).until(conditions.visibility_of_element_located(self.ANNOUNCEMENT))
        except TimeoutException:
            return
        self.browser.find_element(By.CSS_SELECTOR, 'button[aria-label="Cerrar comunicado"]').click()
        WebDriverWait(self.browser, 5).until(conditions.invisibility_of_element_located(self.ANNOUNCEMENT))

    def present(self, selector):
        """Elemento de una sección diferida: desplaza hasta que exista."""
        def found(driver):
            elements = driver.find_elements(*selector)
            if elements:
                return elements[0]
            driver.execute_script("window.scrollTo(0,document.body.scrollHeight)")
            return False
        return self.wait.until(found)

    def open_assistant(self):
        self.click((By.ID, "assistant-toggle"))
        self.click((By.ID, "assistant-open"))
        return self.wait.until(conditions.visibility_of_element_located((By.ID, "assistant-panel")))

    def portal_chat(self, body=None):
        """Chat persistente con secretaría (canales externos): ya no tiene interfaz pública, se usa la API."""
        self.browser.set_script_timeout(30)
        return self.browser.execute_async_script("""
            const [body, done] = [arguments[0], arguments[arguments.length - 1]];
            fetch('/api/portal/chat', {
              method: body ? 'POST' : 'GET', credentials: 'same-origin',
              headers: body ? {'Content-Type': 'application/json', 'X-Requested-With': 'DoraPortal'} : {},
              body: body ? JSON.stringify({body}) : undefined
            }).then(r => r.status === 204 ? '' : r.text()).then(done).catch(e => done('ERR ' + e));
        """, body)

    def wait_for_chat_text(self, text):
        self.wait.until(lambda _: text in self.portal_chat())

    def wait_for_api(self, timeout=120):
        deadline = time.monotonic() + timeout
        while time.monotonic() < deadline:
            try:
                with urllib.request.urlopen(f"{BASE_URL}/api/levels", timeout=5) as response:
                    if response.status == 200:
                        return
            except OSError:
                pass
            time.sleep(2)
        self.fail("El backend no volvió a responder tras el reinicio")

    def login_as(self, route, username, password_variable, *, reset_session=True):
        if reset_session:
            # La cookie de sesión tiene ruta /api/portal: delete_all_cookies() no la ve desde /secretaria.
            if hasattr(self.browser, "execute_cdp_cmd"):
                self.browser.execute_cdp_cmd("Network.clearBrowserCookies", {})
            else:
                self.browser.delete_all_cookies()
        self.navigate(f"/{route}")
        username_field = self.wait.until(conditions.visibility_of_element_located(
            (By.ID, "portal-username")
        ))
        username_field.send_keys(username)
        self.browser.find_element(By.ID, "portal-password").send_keys(os.environ[password_variable])
        self.click((By.CSS_SELECTOR, 'app-portal-login button[type="submit"]'))

    def test_admision_muestra_enlace_despues_de_persistir(self):
        token = uuid4().hex[:12]
        email = f"admision-{token}@example.test"
        form = self.wait.until(conditions.visibility_of_element_located(
            (By.CSS_SELECTOR, "app-hero:not([ngh]) #formulario-admision form")
        ))
        self.fill(form, {
            "apoderadoNombres": "Gabriela",
            "apoderadoApellidos": "Ejemplo Prueba",
            "celular": "900000001",
            "correo": email,
            "alumnoNombre": "Estudiante de prueba",
        })
        Select(form.find_element(By.CSS_SELECTOR, 'select[formControlName="nivel"]')).select_by_value("PRIMARIA")
        grado = Select(form.find_element(By.CSS_SELECTOR, 'select[formControlName="grado"]'))
        self.wait.until(lambda _: len(grado.options) > 1)
        grado.select_by_index(1)
        submit = form.find_element(By.CSS_SELECTOR, 'button[type="submit"]')
        self.assertTrue(submit.is_enabled(), "el botón no debe quedar inerte sin explicación")
        submit.click()
        issues = self.wait.until(conditions.visibility_of_element_located((By.ID, "lead-issues")))
        self.assertIn("autorización", issues.text)
        self.assertEqual(mysql(f"SELECT COUNT(*) FROM leads WHERE correo = '{email}';"), "0")
        self.accept(form, "aceptaPoliticaDatos", "aceptaTerminos")
        self.wait.until(lambda _: submit.is_enabled())

        self.browser.execute_cdp_cmd("Network.enable", {})
        self.browser.execute_cdp_cmd("Network.setBlockedURLs", {"urls": ["*/api/leads"]})
        whatsapp_link = (By.CSS_SELECTOR, '#formulario-admision [role="status"] a[href^="https://wa.me/"]')
        try:
            submit.click()
            self.wait.until(conditions.visibility_of_element_located(
                (By.CSS_SELECTOR, '#formulario-admision [role="alert"]')
            ))
            self.assertFalse(self.browser.find_elements(*whatsapp_link))
            self.assertEqual(mysql(f"SELECT COUNT(*) FROM leads WHERE correo = '{email}';"), "0")
        finally:
            self.browser.execute_cdp_cmd("Network.setBlockedURLs", {"urls": []})

        self.wait.until(lambda _: submit.is_enabled())
        submit.click()
        link = self.wait.until(conditions.visibility_of_element_located(whatsapp_link))
        message = parse_qs(urlsplit(link.get_attribute("href")).query)["text"][0]
        receipt = re.search(r"Ref: ([A-Za-z0-9_-]{43})\Z", message)
        self.assertIsNotNone(receipt, message)
        reference = receipt.group(1)
        row = mysql(f"""
            SELECT whatsapp_reference, nivel, acepta_datos, acepta_terminos, origen,
                   consent_timestamp IS NOT NULL, LENGTH(ip_address) > 0, LENGTH(user_agent) > 0,
                   whatsapp_reference_expires_at IS NOT NULL
            FROM leads WHERE correo = '{email}';
        """)
        self.assertEqual(row, f"{reference}\tPRIMARIA\t1\t1\tWEB\t1\t1\t1\t1")

    def test_reclamacion_muestra_codigo_y_plazo_persistidos(self):
        token = uuid4().hex[:12]
        email = f"reclamo-{token}@example.test"
        self.browser.execute_script("window.scrollTo(0,document.body.scrollHeight)")
        self.click((
            By.XPATH, "//button[contains(., 'Libro de Reclamaciones Virtual')]"
        ))
        form = self.wait.until(conditions.visibility_of_element_located((
            By.XPATH, "//form[.//input[@formcontrolname='reclamanteNombres']]"
        )))
        self.fill(form, {
            "reclamanteNombres": "Gabriela",
            "reclamanteApellidos": "Ejemplo Prueba",
            "reclamanteDocumento": "00000001",
            "reclamanteTelefono": "900000001",
            "reclamanteCorreo": email,
            "reclamanteDomicilio": "Calle de prueba 1, Lima",
            "descripcionBienServicio": "Servicio educativo de prueba",
            "detalle": "Descripción ficticia para verificar el registro del reclamo.",
            "pedido": "Solicito una respuesta de prueba al expediente.",
        })
        submit = form.find_element(By.CSS_SELECTOR, 'button[type="submit"]')
        self.assertFalse(submit.is_enabled())
        self.accept(form, "aceptaPoliticaDatos")
        self.wait.until(lambda _: submit.is_enabled())
        submit.click()
        receipt = self.wait.until(lambda browser: re.search(
            r"\b(DMS-LR-\d{4}-\d{4,})\. La fecha límite de respuesta es el (\d{4}-\d{2}-\d{2})\.",
            browser.find_element(By.TAG_NAME, "body").text,
        ))
        code, deadline = receipt.groups()
        row = mysql(f"""
            SELECT codigo_reclamacion, tipo_accion, estado, fecha_limite_respuesta,
                   fecha_limite_respuesta > DATE(created_at), consent_timestamp IS NOT NULL,
                   LENGTH(ip_address) > 0, LENGTH(user_agent) > 0
            FROM reclamos WHERE reclamante_correo = '{email}';
        """)
        self.assertEqual(row, f"{code}\tRECLAMO\tPENDIENTE\t{deadline}\t1\t1\t1\t1")

    def test_tesoreria_importa_secretaria_publica_y_familia_ve_sus_estudiantes(self):
        token = uuid4().hex[:12]
        title = f"Aviso de prueba {token}"
        period = f"{2060 + int(token[:4], 16) % 2000}-01"
        self.login_as("secretaria", "tesoreria.demo", "PORTAL_DEMO_TREASURY_PASSWORD")
        upload = self.wait.until(conditions.presence_of_element_located((By.ID, "treasury-csv")))
        with TemporaryDirectory() as temp_dir:
            csv = Path(temp_dir) / "saldos.csv"
            csv.write_text(
                "cuenta,estudiante,periodo,saldo\n"
                f"FAM-DEMO-001,ALU-DEMO-001,{period},123.45\n"
                f"FAM-DEMO-001,ALU-DEMO-002,{period},45.67\n"
                f"FAM-DEMO-002,ALU-DEMO-003,{period},67.89\n",
                encoding="utf-8",
            )
            upload.send_keys(str(csv))
            self.click((By.XPATH, "//button[normalize-space()='Revisar archivo']"))
            self.click((By.XPATH, "//button[normalize-space()='Confirmar importación']"))
            self.wait.until(conditions.text_to_be_present_in_element(
                (By.TAG_NAME, "body"), "Saldos importados: 3."
            ))

        balances = mysql(f"""
            SELECT account_code, student_code, amount
            FROM portal_balances
            WHERE period_key = '{period}'
            ORDER BY account_code, student_code;
        """)
        self.assertEqual(balances.splitlines(), [
            "FAM-DEMO-001\tALU-DEMO-001\t123.45",
            "FAM-DEMO-001\tALU-DEMO-002\t45.67",
            "FAM-DEMO-002\tALU-DEMO-003\t67.89",
        ])

        self.login_as("secretaria", "secretaria.demo", "PORTAL_DEMO_STAFF_PASSWORD")
        self.wait.until(conditions.visibility_of_element_located(
            (By.ID, "notice-title")
        )).send_keys(title)
        self.browser.find_element(By.ID, "notice-body").send_keys("Comunicado ficticio para una familia.")
        Select(self.browser.find_element(By.ID, "notice-audience")).select_by_value("FAM-DEMO-001")
        self.click((By.XPATH, "//button[normalize-space()='Publicar']"))
        self.wait.until(conditions.text_to_be_present_in_element((By.TAG_NAME, "body"), title))
        self.assertEqual(mysql(f"""
            SELECT account_code FROM portal_announcements WHERE title = '{title}';
        """), "FAM-DEMO-001")

        self.login_as("familia", "familia.demo", "PORTAL_DEMO_FAMILY_PASSWORD")
        self.choose_student("ALU-DEMO-001")
        self.assert_family_view("123.45", "67.89")
        self.wait.until(conditions.text_to_be_present_in_element(FAMILY_ANNOUNCEMENTS, title))
        self.choose_student("ALU-DEMO-002")
        self.assert_family_view("45.67", "123.45")

        self.login_as("familia", "familia.vecina", "PORTAL_DEMO_SECOND_FAMILY_PASSWORD")
        self.assert_family_view("67.89", "123.45")
        announcements = self.browser.find_element(*FAMILY_ANNOUNCEMENTS).text
        self.assertNotIn(title, announcements)
        forbidden_status = self.browser.execute_async_script(
            """
            const done = arguments[0];
            fetch('/api/portal/family?student=ALU-DEMO-001')
                .then(response => done(response.status))
                .catch(() => done(null));
            """
        )
        self.assertEqual(forbidden_status, 404)

    def choose_student(self, code):
        student = self.wait.until(conditions.visibility_of_element_located((By.ID, "family-student")))
        Select(student).select_by_value(code)

    def test_chat_web_persiste_el_traspaso_a_secretaria(self):
        token = uuid4().hex[:12]
        message = f"Consulta ficticia de prueba {token}"
        reply = f"Respuesta de secretaría de prueba {token}"
        self.assertIn(message, self.portal_chat(message))
        self.wait_for_chat_text("Secretaría revisará tu consulta")

        reference = mysql(f"""
            SELECT conversation_ref
            FROM portal_chat_messages
            JOIN portal_conversations ON reference_id = conversation_ref
            WHERE body = '{message}' AND handoff_requested = 1;
        """)
        self.assertRegex(reference, r"\A[0-9a-f-]{36}\Z")
        self.login_as("secretaria", "secretaria.demo", "PORTAL_DEMO_STAFF_PASSWORD", reset_session=False)
        self.click((By.XPATH, f"//section[@aria-labelledby='inbox-heading']//button[contains(., '{reference[:8]}')]"))
        self.click((By.XPATH, "//button[normalize-space()='Tomar conversación']"))
        self.wait.until(conditions.element_to_be_clickable((By.ID, "staff-reply"))).send_keys(reply)
        self.click((By.XPATH, "//button[normalize-space()='Enviar respuesta']"))
        self.wait.until(conditions.text_to_be_present_in_element(
            (By.CSS_SELECTOR, 'ol[aria-labelledby="thread-heading"]'), reply
        ))

        self.assertEqual(mysql(f"""
            SELECT channel, assigned_to
            FROM portal_conversations WHERE reference_id = '{reference}';
        """), "WEB_CHAT\tsecretaria.demo")
        self.assertEqual(mysql(f"""
            SELECT direction, delivery FROM portal_chat_messages
            WHERE conversation_ref = '{reference}' AND body IN ('{message}', '{reply}')
            ORDER BY id;
        """), "INBOUND\tRECEIVED\nOUTBOUND\tSENT")

        self.navigate("/")
        self.wait_for_chat_text(reply)

    def assert_family_view(self, own_amount, other_amount):
        expected = own_amount.replace(".", "[.,]")
        forbidden = other_amount.replace(".", "[.,]")
        own_balance = self.wait.until(lambda browser: re.search(
            rf"\b{expected}\b", browser.find_element(*FAMILY_BALANCES).text
        ))
        self.assertIsNotNone(own_balance)
        balances = self.browser.find_element(*FAMILY_BALANCES).text
        self.assertNotRegex(balances, rf"\b{forbidden}\b")



    def test_doble_envio_de_admision_guarda_una_sola_fila(self):
        email = f"doble-{uuid4().hex[:12]}@example.test"
        form = self.wait.until(conditions.visibility_of_element_located(
            (By.CSS_SELECTOR, "app-hero:not([ngh]) #formulario-admision form")
        ))
        self.fill(form, {
            "apoderadoNombres": "Gabriela",
            "apoderadoApellidos": "Ejemplo Prueba",
            "celular": "900000002",
            "correo": email,
            "alumnoNombre": "Estudiante de prueba",
        })
        Select(form.find_element(By.CSS_SELECTOR, 'select[formControlName="nivel"]')).select_by_value("PRIMARIA")
        grado = Select(form.find_element(By.CSS_SELECTOR, 'select[formControlName="grado"]'))
        self.wait.until(lambda _: len(grado.options) > 1)
        grado.select_by_index(1)
        self.accept(form, "aceptaPoliticaDatos", "aceptaTerminos")
        submit = form.find_element(By.CSS_SELECTOR, 'button[type="submit"]')
        self.wait.until(lambda _: submit.is_enabled())
        self.browser.execute_script("arguments[0].click(); arguments[0].click();", submit)
        self.wait.until(conditions.visibility_of_element_located(
            (By.CSS_SELECTOR, '#formulario-admision [role="status"] a[href^="https://wa.me/"]')
        ))
        self.assertEqual(mysql(f"SELECT COUNT(*) FROM leads WHERE correo = '{email}';"), "1")

    def test_sin_eleccion_no_se_cargan_scripts_de_analitica(self):
        self.browser.execute_script("localStorage.setItem('school.analytics.v1','deny')")
        self.navigate("/")
        hosts = self.browser.execute_script(
            "return performance.getEntriesByType('resource').map(e => e.name)")
        self.assertFalse([h for h in hosts if "googletagmanager" in h or "google-analytics" in h], hosts)

    def test_movil_360_sin_desbordamiento_horizontal(self):
        self.browser.set_window_size(360, 800)
        self.navigate("/")
        overflow = self.browser.execute_script(
            "return document.documentElement.scrollWidth - document.documentElement.clientWidth")
        self.assertLessEqual(overflow, 1)

    def test_solicitud_arco_se_registra_con_plazo(self):
        self.navigate("/privacidad/arco")
        form = self.wait.until(conditions.visibility_of_element_located((By.CSS_SELECTOR, "app-arco-request form")))
        email = f"arco-{uuid4().hex[:12]}@example.test"
        self.fill(form, {"nombre": "Persona Ficticia", "documento": "12345678", "correo": email,
                         "detalle": "Solicitud de prueba con datos ficticios."})
        self.click((By.CSS_SELECTOR, 'app-arco-request button[type="submit"]'))
        self.wait.until(conditions.visibility_of_element_located((By.CSS_SELECTOR, 'app-arco-request [role="status"]')))
        self.assertEqual(mysql(f"SELECT COUNT(*) FROM arco_request WHERE solicitante_correo = '{email}';"), "1")


    def test_solicitud_arco_persiste_tras_reiniciar_el_backend(self):
        self.navigate("/privacidad/arco")
        form = self.wait.until(conditions.visibility_of_element_located((By.CSS_SELECTOR, "app-arco-request form")))
        email = f"reinicio-{uuid4().hex[:12]}@example.test"
        self.fill(form, {"nombre": "Persona Ficticia", "documento": "12345678", "correo": email,
                         "detalle": "Solicitud previa al reinicio con datos ficticios."})
        self.click((By.CSS_SELECTOR, 'app-arco-request button[type="submit"]'))
        self.wait.until(conditions.visibility_of_element_located((By.CSS_SELECTOR, 'app-arco-request [role="status"]')))
        subprocess.run([*COMPOSE, "restart", "dora-mayer-backend"], cwd=ROOT, check=True, timeout=120)
        self.wait_for_api()
        self.assertEqual(mysql(f"SELECT COUNT(*) FROM arco_request WHERE solicitante_correo = '{email}';"), "1")


    def test_revocacion_por_finalidad_precarga_la_solicitud_arco(self):
        self.click((By.XPATH, "//button[normalize-space()='Finalidades de tus datos']"))
        self.click((By.CSS_SELECTOR, '#privacy-purposes a[href*="finalidad=ADMISION"]'))
        form = self.wait.until(conditions.visibility_of_element_located((By.CSS_SELECTOR, "app-arco-request form")))
        tipo = Select(form.find_element(By.CSS_SELECTOR, 'select[formControlName="tipo"]'))
        self.assertEqual(tipo.first_selected_option.get_attribute("value"), "REVOCACION")
        self.assertIn("ADMISION", form.find_element(By.CSS_SELECTOR, 'textarea[formControlName="detalle"]').get_attribute("value"))

    def test_fotos_de_comunicado_usan_480_en_tarjeta_y_1280_al_ampliar(self):
        # Mismo formato que escribe FacebookAnnouncements al aprobar la media (480 miniatura, 1280 ampliación).
        title = f"Comunicado ficticio {uuid4().hex[:8]}"
        mysql(f"""
            INSERT INTO events (titulo, tipo, fecha, resumen, contenido, imagen_url, imagenes, destacado, publicado, anio)
            VALUES ('{title}', 'COMUNICADO', CURDATE(), 'Resumen ficticio', 'Contenido ficticio',
                    '/media/e2e/photo-480.webp', JSON_ARRAY('/media/e2e/photo-1280.webp'), 0, 1, YEAR(CURDATE()));
        """)
        # La lista pública está en caché (Caffeine); el reinicio la vacía.
        subprocess.run([*COMPOSE, "restart", "dora-mayer-backend"], cwd=ROOT, check=True, timeout=120)
        self.wait_for_api()
        self.navigate("/")
        card = (By.XPATH, f"//div[@role='button'][@aria-label='Abrir comunicado: {title}']")
        def card_found(driver):
            found = driver.find_elements(*card)
            if not found:
                driver.execute_script("window.scrollTo(0,document.body.scrollHeight)")  # sección con @defer
            return found[0] if found else False
        element = self.wait.until(card_found)
        self.browser.execute_script("arguments[0].scrollIntoView({block:'center'})", element)  # imágenes loading=lazy
        # La demo no sirve /media (el componente cae al marcador); se comprueba qué URL pidió el navegador.
        def requested(suffix):
            return self.browser.execute_script(
                "return performance.getEntriesByType('resource').map(e => e.name).filter(n => n.endsWith(arguments[0]))",
                suffix)
        self.wait.until(lambda _: requested("/media/e2e/photo-480.webp"))
        self.assertFalse(requested("/media/e2e/photo-1280.webp"), "la tarjeta no debe pedir la variante 1280")
        self.click(card)
        self.wait.until(conditions.visibility_of_element_located((By.CSS_SELECTOR, '[role="dialog"]')))
        self.wait.until(lambda _: requested("/media/e2e/photo-1280.webp"))

    def test_comunicado_se_abre_solo_una_vez_por_sesion(self):
        self.browser.execute_script("sessionStorage.clear()")
        self.browser.get(f"{BASE_URL}/")
        dialog = self.wait.until(conditions.visibility_of_element_located(self.ANNOUNCEMENT))
        self.assertTrue(dialog.text.strip())
        self.dismiss_announcement()
        self.browser.refresh()
        time.sleep(3)
        self.assertFalse(self.browser.find_elements(*self.ANNOUNCEMENT))

    def test_cabecera_no_recorta_el_nombre_en_movil(self):
        self.browser.set_window_size(360, 900)
        self.navigate("/")
        clipped = self.browser.execute_script("""
            return [...document.querySelectorAll('header a')].flatMap(a => [...a.querySelectorAll('div')])
              .filter(e => /Dora Mayer|Estudio, Trabajo/.test(e.textContent) && e.children.length === 0)
              .map(e => e.scrollWidth > e.clientWidth + 1 || getComputedStyle(e).textOverflow === 'ellipsis');
        """)
        self.assertEqual(len(clipped), 2)
        self.assertFalse(any(clipped))

    def test_nivel_y_grado_quedan_alineados(self):
        tops = self.browser.execute_script("""
            return ['lead-nivel', 'lead-grado'].map(id => document.getElementById(id).getBoundingClientRect().top);
        """)
        self.assertLess(abs(tops[0] - tops[1]), 2)

    def test_mapa_visible_sin_pulsar_nada(self):
        frame = self.present((By.CSS_SELECTOR, 'iframe[title^="Mapa de ubicación"]'))
        self.assertIn("maps", frame.get_attribute("src"))
        self.assertFalse([b for b in self.browser.find_elements(By.TAG_NAME, "button") if "Cargar mapa" in b.text])

    def test_testimonios_permiten_seleccionar_el_texto(self):
        quote = self.present((By.CSS_SELECTOR, "#testimonios p.italic"))
        self.assertNotEqual(self.browser.execute_script("return getComputedStyle(arguments[0]).userSelect", quote), "none")

    def test_asistente_responde_con_botones_y_texto_libre(self):
        panel = self.open_assistant()
        self.click((By.XPATH, "//section[@id='assistant-panel']//button[normalize-space()='¿Cuál es su horario de atención?']"))
        self.wait.until(conditions.text_to_be_present_in_element((By.ID, "assistant-log"), "lunes a viernes"))
        box = self.browser.find_element(By.ID, "assistant-input")
        box.send_keys("dónde están ubicados")
        box.submit()
        self.wait.until(conditions.text_to_be_present_in_element((By.ID, "assistant-log"), "Ricardo Bentín 749"))
        box.send_keys("¿cuánto es la pensión?")
        box.submit()
        self.wait.until(conditions.text_to_be_present_in_element((By.ID, "assistant-log"), "la confirma secretaría"))
        links = [a.get_attribute("href") for a in panel.find_elements(By.CSS_SELECTOR, 'a[href^="https://wa.me/"]')]
        self.assertTrue(links and all("text=" in href for href in links), links)

    def test_whatsapp_directo_con_mensajes_predefinidos(self):
        self.click((By.ID, "assistant-toggle"))
        self.click((By.ID, "assistant-whatsapp"))
        options = self.wait.until(conditions.visibility_of_element_located((By.ID, "whatsapp-options")))
        links = options.find_elements(By.CSS_SELECTOR, "a")
        self.assertGreaterEqual(len(links), 4)
        for link in links:
            self.assertRegex(link.get_attribute("href"), r"^https://wa\.me/51966057981\?text=.+")

    def test_etiquetas_aclaran_que_los_datos_son_del_estudiante(self):
        for field in ("lead-nivel", "lead-grado"):
            label = self.browser.find_element(By.CSS_SELECTOR, f'label[for="{field}"]')
            self.assertIn("estudiante", label.text.lower())

    MOBILE_SIZES = ((360, 740), (390, 844), (412, 915))

    def mobile(self, width, height):
        if hasattr(self.browser, "execute_cdp_cmd"):
            self.browser.execute_cdp_cmd("Emulation.setDeviceMetricsOverride", {
                "width": width, "height": height, "deviceScaleFactor": 2, "mobile": True})
        else:
            self.browser.set_window_size(width, height)
        self.browser.execute_script("sessionStorage.clear()")
        self.browser.get(f"{BASE_URL}/")
        self.wait.until(conditions.presence_of_element_located((By.CSS_SELECTOR, "app-root:not([ngh])")))

    def shot(self, name):
        ARTIFACTS.mkdir(exist_ok=True)
        self.browser.save_screenshot(str(ARTIFACTS / f"{name}.png"))

    def test_movil_al_iniciar_en_tres_tamanos(self):
        for width, height in self.MOBILE_SIZES:
            with self.subTest(width=width):
                self.mobile(width, height)
                # El comunicado emergente aparece primero: debe caber y poder cerrarse.
                dialog = self.wait.until(conditions.visibility_of_element_located(self.ANNOUNCEMENT))
                close = self.browser.find_element(By.CSS_SELECTOR, 'button[aria-label="Cerrar comunicado"]')
                rect = self.browser.execute_script(
                    "const r=arguments[0].getBoundingClientRect();return [r.top,r.left,r.bottom,r.right,innerWidth,innerHeight]", close)
                self.assertTrue(0 <= rect[0] and rect[2] <= rect[5] and 0 <= rect[1] and rect[3] <= rect[4], rect)
                self.assertLessEqual(dialog.size["width"], width)
                self.shot(f"movil-{width}-comunicado")
                self.dismiss_announcement()

                self.assertLessEqual(self.browser.execute_script(
                    "return document.documentElement.scrollWidth - document.documentElement.clientWidth"), 1)
                h1 = self.browser.find_element(By.TAG_NAME, "h1")
                top = self.browser.execute_script("return arguments[0].getBoundingClientRect().top", h1)
                self.assertLess(top, height, "el título debe verse sin desplazar")
                clipped = self.browser.execute_script("""
                    return [...document.querySelectorAll('header a div')]
                      .filter(e => /Dora Mayer|Estudio, Trabajo/.test(e.textContent) && e.children.length === 0)
                      .map(e => e.scrollWidth > e.clientWidth + 1);""")
                self.assertFalse(any(clipped))
                self.shot(f"movil-{width}-inicio")

                # Formulario: etiquetas completas, campos alineados o apilados sin recorte y sin lanzador encima.
                for field in ("lead-nivel", "lead-grado"):
                    element = self.browser.find_element(By.ID, field)
                    self.browser.execute_script("arguments[0].scrollIntoView({block:'center',behavior:'instant'})", element)
                    covered = self.browser.execute_script("""
                        const r = arguments[0].getBoundingClientRect();
                        const hit = document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2);
                        return !(hit === arguments[0] || arguments[0].contains(hit));""", element)
                    self.assertFalse(covered, f"{field} tapado a {width}px")
                    label = self.browser.find_element(By.CSS_SELECTOR, f'label[for="{field}"]')
                    self.assertFalse(self.browser.execute_script(
                        "return arguments[0].scrollWidth > arguments[0].clientWidth + 1", label))
                self.shot(f"movil-{width}-formulario")

                # El asistente cabe en la pantalla.
                self.browser.execute_script("window.scrollTo(0, 0)")
                panel = self.open_assistant()
                box = self.browser.execute_script(
                    "const r=arguments[0].getBoundingClientRect();return [r.left,r.top,r.right,r.bottom,innerWidth,innerHeight]", panel)
                self.assertTrue(box[0] >= 0 and box[1] >= 0 and box[2] <= box[4] and box[3] <= box[5], box)
                self.shot(f"movil-{width}-asistente")

    def test_enlace_de_cabecera_baja_a_la_seccion(self):
        self.click((By.CSS_SELECTOR, 'header nav a[href="#contacto"]'))
        self.wait.until(lambda d: d.execute_script(
            "const t=document.getElementById('contacto').getBoundingClientRect().top;return t>=0&&t<220"))

    def test_zz_limite_de_envios_responde_429(self):
        # Última prueba (orden alfabético): agota el cubo por IP con peticiones que el honeypot descarta.
        url = os.environ.get("E2E_BACKEND_URL", BASE_URL) + "/api/privacy/arco"
        body = json.dumps({"tipo": "ACCESO", "nombre": "Bot", "documento": "12345678", "correo": "bot@example.test",
                           "detalle": "descartada", "website": "http://spam.example.test"}).encode()
        statuses = []
        for _ in range(60):
            request = urllib.request.Request(url, data=body, headers={"Content-Type": "application/json"})
            try:
                with urllib.request.urlopen(request, timeout=10) as response:
                    statuses.append(response.status)
            except urllib.error.HTTPError as error:
                statuses.append(error.code)
                if error.code == 429:
                    break
        self.assertEqual(statuses[-1], 429, statuses)
        self.assertTrue(all(code == 200 for code in statuses[:-1]), statuses)


if __name__ == "__main__":
    unittest.main()
