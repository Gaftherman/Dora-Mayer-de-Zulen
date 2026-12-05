# Continuidad de la implementación · 4 de diciembre de 2026

Para retomar en Claude Code, abre la sesión «Dora Mayer - Implementacion» en tu cuenta y escribe **«Lee CONTINUIDAD.md y AUDIT_LOG.md, comprueba git status y continúa por el primer pendiente reproducible»**. Remote Control quedó activo en la conversación de trabajo con `--model opusplan`. Requiere el proceso local en ejecución y el equipo despierto. Si se cierra, desde este checkout ejecuta `claude --resume 460f8fac-1473-48cc-a252-11bd3f7cd340 --model opusplan --remote-control "Dora Mayer - Implementacion"`. La sesión remota y los secretos permanecen fuera del repositorio.

## Qué hay en el checkout

| Área | Implementación y punto de entrada |
|---|---|
| Portada y captación | La raíz de Angular se prerenderiza. La principal imagen institucional tiene variantes AVIF/WebP. Admisión, contacto y reclamos reciben constancias del backend; la admisión incluye una referencia de un uso para continuar por WhatsApp. `frontend/src/app`, `frontend/scripts/finalize-build.mjs`, `backend/.../service/LeadInterestService.java`. |
| Identidad y Figma | Configuración versionada por instalación y editor de secretaría en /editor; reconstruir Pages para publicar el HTML. Hay un plugin local con nueve frames (portada, familias y secretaría a tres anchos). El plugin oficial y el servidor MCP de Figma están configurados en Claude. Última consulta: «Needs authentication». El archivo compartido aún requiere autorización de la cuenta de su titular. |
| Familias y tesorería | /familia y /secretaria, invitación de un uso, MFA del personal, autorización por estudiante, publicación de avisos y revisión, confirmación y reversión de importaciones. La demo usa familias ficticias. |
| Atención | Chat de página, bandeja compartida, toma, liberación y cierre. Meta usa verificación criptográfica, persistencia de entradas y trabajador asíncrono. La respuesta del bot procede de fichas institucionales. La API de clasificación y los envíos oficiales necesitan configuración institucional. |
| Operación | `ops/compose.vps.yml`, Caddy, Pages Functions, restic y temporizador. Prometheus y Grafana están en el perfil de demo. Los workflows en .github preparan la demo y el paquete de entrega. |

## Trabajo en paralelo

Claude trabaja en tokens de color, enlaces de marca, carga de imágenes y accesibilidad de galerías. Codex integra las rutas y revisa el conjunto. Los módulos de formularios/migraciones, portal privado y Selenium/observabilidad se desarrollaron en archivos distintos. Para incorporarse al mismo checkout, revisar cambios locales y resultados de prueba antes de tomar un archivo que otro esté editando. Las migraciones ya aplicadas se amplían mediante una versión nueva.

## Verificación y relevo

1. **Compilación pública.** Desde frontend, `npm ci`, `node --test scripts/load-brand.test.mjs` y `npm run build`. Última compilación de integración con editor: 102.112 bytes gzip de JS referenciado y una ruta prerenderizada. Las cinco pruebas del cargador de marca pasaron. Repetir tras cambios posteriores de galería.
2. **Backend.** Desde backend, ejecutar `mvn test` con Java 21. Se completó una ejecución de 50 pruebas con cero fallos; la ampliación local del portal pasó 9/9. Probar el JAR final con MySQL 8.4 tanto en volumen vacío como en una copia inicializada desde schema.sql. La migración V21 incorpora tablas históricas para poder apagar el DDL automático de Hibernate en VPS.
3. **Selenium y observabilidad.** Seguir [demo y observabilidad](docs/demo-observabilidad.md). El primer recorrido de reclamos pasó con MySQL real. El navegador detectó una redirección de áreas privadas que perdía el puerto 4200; se corrigió Nginx. Comprobar de nuevo toda la suite con la referencia opaca de WhatsApp y la configuración de demo; incorporar resultados al registro de auditoría.
4. **Diseño.** Con la cuenta editorial autorizada en Claude Code (`/mcp → figma → Authenticate`), verificar acceso y crear los frames en el [archivo compartido](https://www.figma.com/design/NqoDazz1hMq2oBgN2qlK8S/). Si ya existen, conservar la edición del diseñador. La alternativa local está en [diseño](design/figma/README.md).
5. **Antes de publicar.** Medir el Android real, validar CWV y carga sobre infraestructura representativa, comprobar restauración externa, resolver avisos de seguridad de las dependencias, obtener revisión legal y credenciales institucionales. Validar las integraciones reales en cuentas de prueba, activar el dominio y registrar digest/versión desplegada después de la autorización institucional.

## Documentación para continuar

En el equipo de Claude, el nombre de Remote Control es «Dora Mayer - Implementacion». Para ver ejecución y próximas acciones consulta primero el bloque más reciente de AUDIT_LOG.md. Tras cada comprobación anota versión, entorno, resultado, incidencia y siguiente acción; mantén las claves fuera de estos documentos.

- [Plan maestro, alcance y criterios](PLAN_MAESTRO_AUDITORIA.md)
- [Pruebas y resultados](AUDIT_LOG.md)
- [Despliegue y recuperación](docs/OPERACION.md)
- [Portal de demo e importaciones](docs/portal-demo.md)
- [Administración de marca](docs/school-editor.md)
