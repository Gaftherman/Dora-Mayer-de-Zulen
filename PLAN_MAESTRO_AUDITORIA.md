# Portal escolar Dora Mayer de Zulen · Plan maestro de auditoría e implementación

Revisión inicial 0b37272. Esta hoja define la entrega y su aceptación. AUDIT_LOG.md registra el estado verificado de la implementación.

## Objetivo y recorridos

Una instalación independiente por colegio. La familia consulta la portada y realiza una solicitud, secretaría toma el chat y responde, y un apoderado consulta comunicados y saldos de sus estudiantes. Datos ficticios en demo. Meta real, dominio institucional, cuentas externas y uso de datos de menores requieren configuración y validación del titular.

## Arquitectura
```text
Familias -> Pages SSG + CDN -> proxy /api -> Caddy -> Spring Boot 3 / Java 21 -> MySQL
Secretaría y apoderados -> sesión privada -> autorización por rol y estudiante
Messenger y WhatsApp -> webhook firmado -> inbox durable -> bandeja y handoff
Facebook oficial -> trabajo periódico -> última publicación verificada -> tarjeta nativa
Tesorería -> importación privada -> lote validado -> consulta de saldo y fecha de corte
Desarrollo y demo -> Prometheus -> Grafana privado
GitHub Actions -> Selenium + servicios efímeros -> comprobación en MySQL
```

## Evidencia original y prioridades

| Hallazgo y referencia en el checkout inicial | Cambio y verificación |
|---|---|
| portal-api.service.ts:109,146,168 y contact-footer.component.ts:492,505 fabrican éxitos y correlativos. ReclamoApiController.java:33 usa count+1. | Aceptar solo recibos persistidos; claves de idempotencia, contador anual y verificación concurrente. |
| LeadApiController.java:62,130 presume consentimientos y ofrece Excel completo. ExcelLeadExportService.java:45 serializa acceso a disco. | Consentimiento explícito y versionado, exportación autorizada, escritura corta sin Excel. |
| HeroComponent:66,336 monta seis JPEG de 13.486.815 bytes; existen 12 fotos distintas por hash entre 19 banners. CTA:298 da contraste 7,38:1 activo y 1,48:1 deshabilitado. | Una foto LCP de ≤180 kB en móvil, AVIF/WebP responsive y CTA legible en ambos estados. |
| EventRepository.java:25 y events.component.ts:107,768 imprimen años inválidos. Widget:28 invade tarjetas. Modal:27,178,310 desenfoca y se abre en cada carga. | Años derivados/validados, widget en flujo, apertura manual, skeleton estable y carga por viewport. |
| application.yml:37,47 y docker-compose.yml:10,13 mezclan Hibernate update, SQL inicial y root publicado. backend/Dockerfile:42 limita heap, no RSS. | Hikari ≤5, migraciones controladas, base privada, cuentas separadas, límites de contenedor, copias externas restauradas. |
| app.config.ts:9 tiene router vacío; el panel de administración indicado es referencia externa. benchmark/load_test_2000.js:43 simula latencias. | Distinguir demo de producción; probar recorridos y cargar con HTTP real desde otra máquina. |

## Trabajo en paralelo y diseño

Claude Code local opusplan diseña y modifica frontend. Codex gpt-6.2-sol medium implementa módulos independientes con contratos acordados. El integrador custodia contratos, migraciones, CI, pruebas y decisiones. Figma debe contener componentes, estados y tres recorridos navegables a 360, 768 y 1280 px. Usar la insignia y fotografías autorizadas, historia desde 1957 en el Rímac y lema Estudio – Trabajo – Amistad. Dirección revisa con enlaces editables y capturas comparables de staging. Herramientas: Figma MCP y frontend-design, DevTools/Lighthouse, Selenium; Context7 opcional y acceso MySQL de inspección limitado a copias anonimizadas.

## Fases y criterios

### Herramientas seleccionadas por tarea

| Fase y herramienta | Qué comprueba | Decisión |
|---|---|---|
| A · Chrome DevTools MCP y Lighthouse | Solicitudes antes de hacer scroll, elemento LCP real, colores, tareas largas y saltos de diseño en una traza. | Lighthouse en una demo reproducible; DevTools MCP para investigar regresiones. [Repositorio oficial](https://github.com/ChromeDevTools/chrome-devtools-mcp) |
| A/E · Playwright MCP | Explorar la página con teclado, árbol de accesibilidad, anchos pequeños y estados del formulario. | Opcional para investigación. Selenium mantiene el conjunto de aceptación en CI que pidió el colegio. [Microsoft](https://github.com/microsoft/playwright-mcp) |
| A–D · Context7 | Consultar documentación concreta de Angular 18.2 y de las bibliotecas de Spring; contrastar ejemplos con la API de la versión instalada. | Útil si se revisan varias versiones; para fechas de soporte y migraciones prevalecen los proveedores oficiales. [Context7](https://github.com/upstash/context7) |
| B/D · MCP Toolbox for Databases | Consultas predefinidas de conteos, migraciones, índices y duplicados con un usuario SQL de lectura sobre demo. | Opcional. Las aserciones SQL de Selenium se ejecutan directamente en MySQL. Usar fixtures de webhook firmados en local para probar reintentos. [Google](https://github.com/googleapis/mcp-toolbox) |
| A/E · Plugin oficial Figma y skill figma-use | Variables de identidad, componentes nativos, estados de error/foco y vistas a tres anchos en el archivo institucional. | Configurado en Claude; OAuth y permisos de edición se verifican con el propietario. [Figma](https://developers.figma.com/docs/figma-mcp-server/write-to-canvas/) |
| B/D/E · Revisión de arquitectura | Pruebas de dominio puro para plazos, reglas de identidad y hechos; pruebas de adaptadores para REST, HMAC y SQL; revisión manual de límites transaccionales. | Mantener estas comprobaciones en el repositorio. Persisten entidades JPA en el paquete domain y servicios JDBC en portal: el aislamiento hexagonal del conjunto sigue siendo parcial. |

### Decisiones de infraestructura y proveedores

El Page Plugin se puede montar al acercarse al viewport o después de consentimiento. Evita gestionar un token de servidor, pero el navegador conecta con un tercero, se pierde control del contenido embebido y los bloqueadores pueden ocultarlo. La ruta elegida consulta Graph fuera de la petición de portada y utiliza caché/MySQL. El colegio debe custodiar el token y verificar permisos de página. Ante una caída, se mantiene la última publicación válida hasta siete días y después el sistema ofrece el comunicado editorial disponible. El usuario abre el medio cuando lo necesita. La aprobación de derechos de imagen y su retirada son independientes del token.

El coste de WhatsApp depende del mercado de destino, la categoría y las reglas aplicables a la ventana de atención; la agrupación limita turnos y llamadas de clasificación. Registrar plantillas, moneda y tarifa peruana vigentes en la cuenta antes de presupuestar una campaña. La demo responde dentro de la ventana y deriva lo que requiere intervención. [Precios de WhatsApp Business Platform](https://business.whatsapp.com/products/platform-pricing)

En MySQL se conserva performance_schema para poder localizar esperas y medir memoria; comparar su coste en staging antes de reducir instrumentación. El límite de 384 MiB del backend incluye heap, memoria nativa, buffers y pilas. El VPS único es un punto de fallo: el CDN sigue sirviendo HTML y la restauración externa permite recuperar API y BD. Alta disponibilidad del servicio transaccional ante pérdida del nodo requiere una réplica independiente y presupuesto adicional.

**A.** Resolver consentimientos y constancias, proteger exportación, corregir año, widget y CTA, prerenderizar raíz con contenido institucional; evitar datos privados en HTML público. Meta de cinco corridas móviles: Lighthouse ≥90, accesibilidad ≥95, LCP ≤2,5 s, CLS ≤0,10, TBT ≤200 ms, JS inicial gzip ≤250 kB. Confirmar en Android de 2–3 GB; INP p75 ≤200 ms con muestra de campo.

**B.** Pages + VPS de 4 GiB. Presupuestos iniciales de 384 MiB para Spring, 1024 MiB para MySQL (InnoDB 384 MiB), 96 MiB Caddy, 192 MiB backup y hasta 256 MiB para una conversión. Grafana/Prometheus exclusivos de demo. Prueba real de 2.000 usuarios con meseta de 15 minutos, cero OOM y ≥768 MiB disponibles. Medir latencias de caché y escritura después del commit. Ensayar restauración mensual y reversión, RPO ≤24 h y RTO ≤4 h. Rama de frameworks soportada antes del despliegue definitivo.

**C.** Elegir Graph API con Page ID verificado por encima de iframe Page Plugin, por control de diseño, caché e imágenes. Sincronización cada 15 min, última copia válida, tarjeta editorial si supera siete días, retirada inmediata de publicaciones revocadas. Solo medios autorizados mediante objetos/CDN y variantes ≤80 kB en móvil si preservan legibilidad. Analítica GA4 básica opt-in únicamente en portada, evitando parámetros y contenido personal. Pruebas con token vencido, revocación y red lenta.

**D.** Bandeja WEB_CHAT, MESSENGER y WHATSAPP. Firma sobre bytes originales, ACK tras persistencia, deduplicación y asincronía. Conocimiento vigente validado en Caffeine; LLM externo de bajo costo empleado para seleccionar intención, salida institucional determinista. Debounce 5 s con techo de 15 s. Alta compartida y continuidad por referencia opaca de un uso/30 min y verificación de identidad. BOT_ACTIVE, HUMAN_HANDOFF, CLOSED. Probar 50 eventos/s durante 10 min, ACK p95 ≤200 ms, reinicio y duplicados. Cero afirmaciones sin respaldo en 200 casos, ≥95 % aciertos conocidos. Validar tarifas de Meta por país/categoría antes de activar.

**E.** Invitaciones vinculadas a apoderado y estudiante; roles mínimos, MFA para personal y auditoría de accesos. Comunicados autorizados por destinatario. Importar CSV/XLSX privado de tesorería con preview y totales de control, confirmación atómica e idempotente, fecha de corte y reversión. Dos familias sintéticas, una con hermanos; ningún acceso cruzado ni saldos en analítica. Configuración por colegio con borrador, vista previa y reversión.

## Privacidad y aprobación institucional

Separar admisión, servicio educativo, cobranza, publicidad, imágenes y analítica. Registrar base de tratamiento, finalidad, versión, plazo, proveedor y derechos; evitar atribuir la IP del webhook al apoderado. Validar identidad legal, autorizaciones de imagen, inscripción de bancos de datos y transferencias internacionales. Canal ARCO secretaria@doramayerdezulen.edu.pe; plazos art. 69: información 8 días, acceso 20 y otros 10. Evaluar notificación de incidentes que cumplan art. 34 en 48 horas. Consentimiento opcional de campañas, retiro de fotos y medición. Libro con copia y 15 días hábiles improrrogables. Mantener acceso educativo con deuda. WCAG 2.2 AA como objetivo.

[Reglamento de la Ley 29733](https://www3.congreso.gob.pe/Docs/DGP/DIDP/files/ds_016-2024-jus.pdf) · [ANPD y colegios](https://www.gob.pe/institucion/minjus/noticias/961170-instituciones-educativas-tienen-la-obligacion-de-informar-adecuadamente-sobre-el-tratamiento-de-datos-personales-de-los-estudiantes) · [Libro de Reclamaciones](https://consumidor.gob.pe/libro-de-reclamaciones/) · [WCAG](https://www.w3.org/TR/WCAG22/) · [Meta](https://developers.facebook.com/docs/graph-api/webhooks/getting-started/) · [GA4](https://developers.google.com/tag-platform/security/concepts/consent-mode)

La demo usa tres perfiles ficticios. El corte de DNS, credenciales externas, costos, tratamientos reales, Figma y publicación definitiva se verifican con dirección. Rutas, identidad y fecha de corte deben quedar accesibles al evaluar cada entrega.
