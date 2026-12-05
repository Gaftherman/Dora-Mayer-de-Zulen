# Portal de familias, secretaría y tesorería

El perfil `demo` en una base de datos aislada dispone de estas cuentas ficticias. Configura sus contraseñas antes de iniciar el backend. Cada contraseña admite entre 12 y 128 caracteres.

| Ruta | Usuario | Variable | Acceso |
| --- | --- | --- | --- |
| `/secretaria` | `secretaria.demo` | `PORTAL_DEMO_STAFF_PASSWORD` | Conversaciones y comunicados |
| `/secretaria` | `tesoreria.demo` | `PORTAL_DEMO_TREASURY_PASSWORD` | Revisión, importación e historial de saldos |
| `/familia` | `familia.demo` | `PORTAL_DEMO_FAMILY_PASSWORD` | Cuenta `FAM-DEMO-001`, estudiantes `ALU-DEMO-001` y `ALU-DEMO-002` |
| `/familia` | `familia.vecina` | `PORTAL_DEMO_SECOND_FAMILY_PASSWORD` | Cuenta `FAM-DEMO-002`, estudiante `ALU-DEMO-003` |

## Tesorería

Guarda el siguiente ejemplo como CSV UTF-8. Usa letras mayúsculas en los códigos, periodo `AAAA-MM`, punto decimal y un máximo de dos decimales. Se permiten hasta 1.000 filas y 120 KB por archivo.

```csv
cuenta,estudiante,periodo,saldo
FAM-DEMO-001,ALU-DEMO-001,2026-12,123.45
FAM-DEMO-001,ALU-DEMO-002,2026-12,55.00
FAM-DEMO-002,ALU-DEMO-003,2026-12,19.30
```

También puedes usar un XLSX de una sola hoja con las mismas cuatro columnas. Introduce los códigos y el periodo como texto y los saldos como números o texto decimal. El saldo debe contener un valor, sin fórmula.

1. Entra con la cuenta de tesorería y usa **Revisar archivo**. La revisión valida todas las filas, presenta hasta 20 y conserva un comprobante temporal ligado a la cuenta y al contenido.
2. Usa **Confirmar importación**. La confirmación vuelve a validar los vínculos, actualiza cada saldo por estudiante y periodo, y registra el lote en una transacción.
3. Entra como familia y cambia el campo **Estudiante** para revisar los dos saldos. La misma importación mantiene un solo asiento en el historial si se vuelve a confirmar.

En el historial, **Revertir lote** restaura los saldos anteriores y retira los registros que ese lote creó. Si otro lote cambió alguno de esos saldos, revierte primero el lote posterior. La auditoría conserva el archivo identificado por su hash, los valores previos y nuevos, el usuario y la hora de importación y de reversión.

## Comunicados y chat

En secretaría puedes publicar para todas las familias, para una familia o para un estudiante de esa familia. Los destinatarios se verifican en el servidor. Las familias consultan los avisos generales y los dirigidos a su cuenta o al estudiante seleccionado.

Para probar el chat sin salir de la demo, abre **Chat con secretaría** desde el inicio y envía una consulta ficticia. En secretaría actualiza la bandeja, abre la conversación y pulsa **Tomar conversación** antes de responder. El navegador del visitante consulta novedades mientras el panel está abierto. Secretaría puede cerrar, reabrir o devolver una conversación abierta a la atención automática. El último mensaje entrante se marca como atendido al reanudar la automatización. Las respuestas humanas en canales externos requieren una entrada del destinatario dentro de las últimas 24 horas y registran el estado de envío que devuelve el canal.

## Sesión y API

Con la bandeja abierta y visible, las conversaciones se actualizan cada 12 segundos. El contador señala solicitudes de atención humana pendientes. Cada mensaje nuevo distingue si responde una persona o el asistente. Un envío cuya confirmación se perdió queda señalado para revisión. Si el mensaje entrante de Meta supera la ventana de 24 horas, la interfaz conserva el historial.

Sirve el frontend y `/api/portal` desde el mismo origen. El inicio de sesión rota un identificador aleatorio y revoca el anterior. La sesión dura hasta dos horas y se revoca al cerrar sesión. El servidor verifica el rol en cada petición privada. La cookie es `HttpOnly`, `SameSite=Strict` y `Secure` por defecto. La demo HTTP local configura `PORTAL_COOKIE_SECURE=false`. La cookie de visitante es independiente de la sesión y permite consultar solo su conversación.

Los cambios requieren `X-Requested-With: DoraPortal` y, cuando hay sesión, `X-Portal-CSRF` con el valor que devuelve `GET /api/portal/session`. El API responde con `Cache-Control: no-store`. Las sesiones y revisiones de importación se guardan en memoria del proceso y se invalidan al reiniciarlo. Cambiar el rol, la contraseña o el segundo factor revoca la sesión anterior en la siguiente petición.

El área privada de producción está deshabilitada por defecto. Para activarla se requieren `PORTAL_PRIVATE_ENABLED=true`, cookies seguras servidas por HTTPS y `PORTAL_MFA_KEY` con 32 bytes aleatorios codificados en Base64. Genera esa clave en el gestor de secretos de la instalación, donde debe conservarse al reiniciar el proceso. Su pérdida requiere que cada cuenta interna vuelva a vincular su autenticador mediante una invitación. El chat desde la portada tiene un acceso público independiente.

## Activación de cuentas

1. Un operador de la base crea la cuenta deshabilitada en `portal_accounts` con el rol `SECRETARIA`, `TESORERIA` o `FAMILY` y `password_hash = 'pending-invitation'`. Para familias, registra su código único de cuenta y vincula sus estudiantes en `portal_students`.
2. Para una familia, secretaría usa **Invitar a una familia** en el panel. Para una cuenta interna, el operador genera un token de 32 bytes aleatorios en Base64URL sin padding. Inserta en `portal_invitations` solo el SHA-256 hexadecimal del token, junto con el usuario, la fecha de vencimiento y el operador en `issued_by`. Al reemplazar una invitación, se actualizan el digest y el vencimiento y se limpian `redeemed_at` y `pending_mfa_secret`.
3. Entrega el token por un canal privado. La persona lo introduce en **Activar cuenta con una invitación**, crea su contraseña y, si es personal, agrega a su aplicación autenticadora la clave que muestra el formulario. Introduce el código de seis dígitos para activar el acceso. Usa el próximo código para el primer inicio de sesión.

Las invitaciones generadas desde el panel vencen a las 12 horas y se usan una sola vez. La contraseña queda protegida con PBKDF2-HMAC-SHA256. La clave del autenticador se cifra con AES-GCM antes de guardarse. El código TOTP rota cada 30 segundos y cada código aceptado queda consumido. [RFC 6238](https://www.rfc-editor.org/rfc/rfc6238.html)

Cambia `enabled` a `FALSE` y revoca sus invitaciones sin redimir para retirar el acceso a una cuenta.
