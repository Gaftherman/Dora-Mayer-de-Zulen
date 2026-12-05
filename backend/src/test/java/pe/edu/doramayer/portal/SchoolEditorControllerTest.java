package pe.edu.doramayer.portal;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.fasterxml.jackson.databind.node.ObjectNode;
import jakarta.servlet.http.Cookie;
import org.h2.jdbcx.JdbcDataSource;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.core.io.ClassPathResource;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.jdbc.datasource.DataSourceTransactionManager;
import org.springframework.jdbc.datasource.init.ResourceDatabasePopulator;
import org.springframework.mock.env.MockEnvironment;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.request.MockHttpServletRequestBuilder;
import org.springframework.test.web.servlet.setup.MockMvcBuilders;
import org.springframework.transaction.support.TransactionTemplate;

import java.util.UUID;

import static org.assertj.core.api.Assertions.assertThat;
import static org.springframework.http.MediaType.APPLICATION_JSON;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.put;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.*;

class SchoolEditorControllerTest {
    private static final String EDITOR = "/api/portal/staff/school-editor";
    private static final String PASSWORD = "fictional-password-489";
    private final ObjectMapper mapper = new ObjectMapper();
    private JdbcTemplate jdbc;
    private PortalAccounts accounts;
    private MockMvc mvc;
    private Auth secretaria;
    private Auth tesoreria;

    @BeforeEach
    void setup() {
        mvc = build(true);
    }

    private MockMvc build(boolean enabled) {
        var dataSource = new JdbcDataSource();
        dataSource.setURL("jdbc:h2:mem:" + UUID.randomUUID() + ";MODE=MySQL;DB_CLOSE_DELAY=-1");
        new ResourceDatabasePopulator(new ClassPathResource("db/migration/V10__private_portal.sql"),
                new ClassPathResource("db/migration/V16__school_editor.sql"),
                new ClassPathResource("db/migration/V18__portal_invites_mfa.sql")).execute(dataSource);
        jdbc = new JdbcTemplate(dataSource);
        var hash = PortalSecrets.passwordHash(PASSWORD);
        for (var account : new String[][]{{"secretaria.demo", "SECRETARIA"}, {"tesoreria.demo", "TESORERIA"}}) {
            jdbc.update("INSERT INTO portal_accounts (username, password_hash, display_name, role) VALUES (?, ?, ?, ?)",
                    account[0], hash, account[0], account[1]);
        }
        accounts = new PortalAccounts(jdbc, new PortalMfa(""));
        secretaria = login("secretaria.demo");
        tesoreria = login("tesoreria.demo");
        var store = new SchoolBrandStore(jdbc, new TransactionTemplate(new DataSourceTransactionManager(dataSource)), mapper);
        var env = new MockEnvironment().withProperty("portal.private.enabled", String.valueOf(enabled));
        env.setActiveProfiles("demo");
        return MockMvcBuilders.standaloneSetup(new SchoolEditorController(accounts, store, env))
                .setControllerAdvice(new PortalProblemHandler()).build();
    }

    @Test
    void publicEndpointIs404UntilSomethingIsPublished() throws Exception {
        mvc.perform(get("/api/public/school-brand")).andExpect(status().isNotFound());
    }

    @Test
    void onlySecretariaWithCsrfCanEdit() throws Exception {
        mvc.perform(get(EDITOR)).andExpect(status().isUnauthorized());
        mvc.perform(secretaria.get(EDITOR)).andExpect(status().isOk());
        mvc.perform(tesoreria.get(EDITOR)).andExpect(status().isForbidden());
        mvc.perform(tesoreria.put(EDITOR + "/draft", config())).andExpect(status().isForbidden());
        mvc.perform(secretaria.putWithoutCsrf(EDITOR + "/draft", config())).andExpect(status().isForbidden());
        mvc.perform(secretaria.put(EDITOR + "/draft", config())).andExpect(status().isOk());
    }

    @Test
    void privateGateOffBlocksEverything() throws Exception {
        var closed = build(false);
        closed.perform(secretaria.get(EDITOR)).andExpect(status().isServiceUnavailable());
        closed.perform(secretaria.put(EDITOR + "/draft", config())).andExpect(status().isServiceUnavailable());
    }

    @Test
    void invalidDraftsAreRejectedAndNeverStored() throws Exception {
        var badColor = config();
        ((ObjectNode) badColor.get("palette")).put("navy", "azul");
        mvc.perform(secretaria.put(EDITOR + "/draft", badColor)).andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.detail").value(org.hamcrest.Matchers.containsString("palette.navy")));

        var unknown = config();
        unknown.put("injected", "<script>");
        mvc.perform(secretaria.put(EDITOR + "/draft", unknown)).andExpect(status().isBadRequest());

        var badUrl = config();
        ((ObjectNode) badUrl.get("contact")).put("facebookUrl", "javascript:alert(1)");
        mvc.perform(secretaria.put(EDITOR + "/draft", badUrl)).andExpect(status().isBadRequest());

        assertThat(jdbc.queryForObject("SELECT COUNT(*) FROM school_brand_state WHERE draft_json IS NOT NULL",
                Integer.class)).isZero();
    }

    @Test
    void publishWithoutDraftIs409() throws Exception {
        mvc.perform(secretaria.post(EDITOR + "/publish", null)).andExpect(status().isConflict());
    }

    @Test
    void draftPublishAndRevertAreVersionedAndImmediatelyPublic() throws Exception {
        var v1 = config();
        mvc.perform(secretaria.put(EDITOR + "/draft", v1)).andExpect(status().isOk())
                .andExpect(jsonPath("$.unpublishedChanges").value(true))
                .andExpect(jsonPath("$.published").doesNotExist());
        mvc.perform(get("/api/public/school-brand")).andExpect(status().isNotFound());

        mvc.perform(secretaria.post(EDITOR + "/publish", java.util.Map.of("note", "Primera")))
                .andExpect(status().isOk()).andExpect(jsonPath("$.published.version").isNumber())
                .andExpect(jsonPath("$.unpublishedChanges").value(false));
        mvc.perform(get("/api/public/school-brand")).andExpect(status().isOk())
                .andExpect(header().exists("ETag"))
                .andExpect(header().string("Cache-Control", org.hamcrest.Matchers.containsString("public")))
                .andExpect(jsonPath("$.config.hero.title").value("Título uno"));

        var v2 = config();
        ((ObjectNode) v2.get("hero")).put("title", "Título dos");
        mvc.perform(secretaria.put(EDITOR + "/draft", v2)).andExpect(status().isOk())
                .andExpect(jsonPath("$.unpublishedChanges").value(true));
        // Publicar cambia lo público al instante (la caché se invalida).
        mvc.perform(secretaria.post(EDITOR + "/publish", null)).andExpect(status().isOk());
        mvc.perform(get("/api/public/school-brand")).andExpect(jsonPath("$.config.hero.title").value("Título dos"));

        var firstId = jdbc.queryForObject("SELECT MIN(id) FROM school_brand_versions", Long.class);
        mvc.perform(secretaria.post(EDITOR + "/versions/" + firstId + "/revert", null)).andExpect(status().isOk())
                .andExpect(jsonPath("$.versions.length()").value(3))
                .andExpect(jsonPath("$.versions[0].published").value(true))
                .andExpect(jsonPath("$.versions[0].revertedFrom").value(firstId));
        mvc.perform(get("/api/public/school-brand")).andExpect(jsonPath("$.config.hero.title").value("Título uno"));
        mvc.perform(secretaria.get(EDITOR + "/versions/" + firstId)).andExpect(status().isOk())
                .andExpect(jsonPath("$.hero.title").value("Título uno"));
        mvc.perform(secretaria.post(EDITOR + "/versions/9999/revert", null)).andExpect(status().isNotFound());
    }

    private ObjectNode config() {
        try {
            return (ObjectNode) mapper.readTree("""
                    {"schemaVersion":1,"installationId":"colegio-demo","analytics":{"gaMeasurementId":""},
                     "identity":{"shortName":"Colegio Demo","legalName":"Colegio Demo SAC","motto":"Estudio, Trabajo y Amistad",
                       "foundedYear":1957,"city":"Rímac","crestUrl":"/images/insignia.png","crestAlt":"Escudo"},
                     "palette":{"navy":"#0F296B","sky":"#0284C7","gold":"#F59E0B","red":"#DC2626","fog":"#F8FAFC","action":"#254EB6"},
                     "contact":{"phoneDisplay":"(01) 000 0000","phoneTel":"+5110000000","whatsappE164":"51900000000",
                       "whatsappDisplay":"900 000 000","emails":["secretaria@colegio.example"],"address":"Calle Falsa 123, Rímac",
                       "addressShort":"Calle Falsa 123","mapQuery":"Calle Falsa 123 Rimac","facebookUrl":"https://www.facebook.com/colegio.demo/",
                       "facebookHandle":"@colegio.demo","scheduleLabel":"Lunes a Viernes 8:00 – 15:00"},
                     "header":{"tagline":"Lema · Rímac","badgeTemplate":"FUNDADO EN {foundedYear} · {years} AÑOS"},
                     "hero":{"badge":"Fundado en 1957","title":"Título uno","subtitle":"Subtítulo","primaryCta":"Solicitar información",
                       "visitCta":"Agendar visita","visitMessage":"Hola, deseo una visita.",
                       "quickLinks":[{"label":"Ratificación","message":"Hola, ratificación."}],
                       "formTitle":"Solicite su vacante","formSubtitle":"Complete los datos.","imageBase":"/images/optimized/banner_001"},
                     "footer":{"sectionBadge":"Atención directa","sectionTitle":"Contáctanos","sectionIntro":"Estamos para ayudarle.",
                       "sedeTitle":"Sede central","copyrightSuffix":"Todos los derechos reservados."}}
                    """);
        } catch (Exception e) {
            throw new IllegalStateException(e);
        }
    }

    private Auth login(String username) {
        var login = accounts.login(username, PASSWORD, null, PortalAccounts.Area.STAFF, null);
        return new Auth(new Cookie("dora_portal_session", login.token()), login.auth().session().csrf());
    }

    private record Auth(Cookie cookie, String csrf) {
        MockHttpServletRequestBuilder get(String path) {
            return org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get(path).cookie(cookie);
        }

        MockHttpServletRequestBuilder put(String path, Object data) throws Exception {
            return json(org.springframework.test.web.servlet.request.MockMvcRequestBuilders.put(path), data, true);
        }

        MockHttpServletRequestBuilder putWithoutCsrf(String path, Object data) throws Exception {
            return json(org.springframework.test.web.servlet.request.MockMvcRequestBuilders.put(path), data, false);
        }

        MockHttpServletRequestBuilder post(String path, Object data) throws Exception {
            return json(org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post(path), data, true);
        }

        private MockHttpServletRequestBuilder json(MockHttpServletRequestBuilder builder, Object data, boolean withCsrf)
                throws Exception {
            builder.cookie(cookie).header("X-Requested-With", "DoraPortal");
            if (withCsrf) {
                builder.header("X-Portal-CSRF", csrf);
            }
            return data == null ? builder : builder.contentType(APPLICATION_JSON)
                    .content(new ObjectMapper().writeValueAsBytes(data));
        }
    }
}
