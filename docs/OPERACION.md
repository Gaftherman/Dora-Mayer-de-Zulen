# Operación y despliegue

## Demo local

Requisitos: Docker con Compose v2, Git y espacio para MySQL, Maven y los navegadores. Para compilar la portada fuera del contenedor, usar Node 20 y npm. Copiar `.env.example` a `.env` y elegir contraseñas únicas para un volumen nuevo. En la demo establecer también PORTAL_DEMO_TREASURY_PASSWORD y GRAFANA_ADMIN_PASSWORD. Las credenciales de MySQL se aplican durante la primera inicialización del volumen. Para una actualización de una instalación anterior, hacer backup, rotar usuarios en MySQL y verificar primero en una copia.

```sh
docker compose -f docker-compose.yml -f docker-compose.demo.yml up --build -d --wait
```
Abrir la portada en http://localhost:4200, secretaría en /secretaria y familias en /familia. Grafana de demo está en http://127.0.0.1:3000 y Prometheus en http://127.0.0.1:9090. El workflow Selenium detalla el arranque y las comprobaciones reproducibles con datos ficticios. Apagar con el mismo par de archivos y `down`, preservando el volumen.

## Frontend, dominios y credenciales

Desde frontend ejecutar `npm ci` y `npm run build`. El script comprueba la portada prerenderizada y el presupuesto gzip y construye las entradas privadas. En Pages usar este directorio como raíz de proyecto y publicar dist/dora-mayer-portal/browser. El directorio functions debe estar disponible al proceso de despliegue de Pages para registrar /api y /media. Activar el dominio en Pages antes del cambio DNS y preservar MX, SPF, DKIM y DMARC. El nombre en Pages y la zona deben pertenecer al colegio.

Vincular API_ORIGIN al origen HTTPS de Caddy, ORIGIN_PROXY_TOKEN como secreto aleatorio idéntico a Caddy y PUBLIC_MEDIA al bucket R2 dedicado a fotos públicas aprobadas. En compilación se puede definir GA_MEASUREMENT_ID; configurar en GA4 la medición mejorada y los permisos para que no recopile formularios, enlaces ni URLs personales. Sin ID la etiqueta permanece desactivada. Secretos de Meta, BD, facturación y modelos se introducen solo en el VPS o el almacén del entorno.

En Nginx local el frontend y API comparten origen. En Pages solo las funciones intermedian el acceso al VPS. No activar un proxy público genérico ni compartir credenciales entre colegios. El artefacto Spring normal excluye el registro Prometheus.

## VPS

En ops preparar .env para API_HOST, ORIGIN_PROXY_TOKEN, BACKEND_IMAGE (digest del registro privado) y las credenciales MySQL. Crear .backend.env con CORS_ALLOWED_ORIGINS y los ajustes opcionales. Usar permisos de lectura restringidos al operador. Las cuentas de demo se aprovisionan exclusivamente en su perfil de pruebas. Revisar antes de tratar datos reales la provisión de cuentas/MFA, soporte del framework, migración y privacidad.

```sh
docker compose -f compose.vps.yml config --quiet
docker compose -f compose.vps.yml pull
docker compose -f compose.vps.yml up -d --wait
```

Probar DNS/TLS, archivos en Pages, denegación de acceso privado anónimo y escritura con datos ficticios. Revisar esquema y versión de Flyway antes y después. Registrar digest anterior para rollback; si existe migración incompatible, restaurar en una instancia paralela antes de conmutar. Un VPS único requiere restauración si se pierde el nodo.

## Backups

Inicializar un repositorio cifrado restic en una cuenta externa y custodiar la clave por separado. Programar ops/backup.sh diariamente desde el VPS con RESTIC_REPOSITORY, RESTIC_PASSWORD_FILE y las credenciales de acceso al destino. Ejecutar la política de retención de 7 diarias y 4 semanales tras validar copia. Alertar al operador a las 26 horas sin copia válida. Mensualmente restaurar doramayer.sql a una base vacía de prueba, comparar conteos y último correlativo, validar acceso familiar y reconciliar salidas en curso antes de cualquier reactivación. Respaldar los secretos y configuraciones por canal separado. La disponibilidad 24/7 y los objetivos RPO/RTO requieren un ensayo cronometrado.

### Programación diaria

La unidad y el temporizador en `ops/systemd` esperan el checkout en `/opt/doramayer` y la configuración de restic en `/etc/doramayer/backup.env`. Tras instalar ambos en `/etc/systemd/system`, usar `systemctl daemon-reload` y `systemctl enable --now doramayer-backup.timer`. Probar con `systemctl start doramayer-backup.service` y comprobar el snapshot y una restauración de ensayo. El comando exige una versión de restic con `--stdin-from-command`. Para recuperar un snapshot aprobado, restaurarlo en un directorio privado y cargar el SQL en MySQL vacío de recuperación, con el bot y las notificaciones desactivados durante la validación.

## Meta y fotos

Configurar SCHOOL_META_ENABLED, SCHOOL_META_APP_SECRET, SCHOOL_META_VERIFY_TOKEN, SCHOOL_META_NUMBER_ID, SCHOOL_META_PAGE_ID, SCHOOL_META_GRAPH_VERSION, SCHOOL_META_WA_TOKEN, SCHOOL_META_PAGE_TOKEN. Los webhooks usan /api/webhooks/meta en el host Caddy. Verificar cuenta, políticas y ventanas con la cuenta oficial de prueba. Para Facebook editorial, SCHOOL_FACEBOOK_ENABLED=true habilita el sincronizador. La aprobación de fotos pertenece al colegio: registrar post_id, approved_until y rights_reference en facebook_media_approval antes del trabajo de conversión.

Ejecutar ops/media/sync.py cada 15 minutos desde un entorno aislado que tenga ops/media/requirements.txt, acceso de red a Graph y MySQL privado, DB_HOST, DB_USER, DB_PASSWORD, PAGE_TOKEN, GRAPH_VERSION, R2_BUCKET, R2_ENDPOINT y credenciales S3 limitadas al bucket dedicado. Concurrencia del trabajo: uno. Al retirar permiso, borrar la aprobación y purgar de inmediato los objetos en el prefijo del post. El trabajo periódico elimina versiones obsoletas. Evitar incluir archivos privados en ese bucket. Sin derecho de republicación el portal muestra texto y enlace.

SCHOOL_BOT_ENABLED activa el trabajador de respuestas de conocimiento institucional. Mantener los mensajes y saldos fuera de analítica y log. Usar la tarifa por categoría y mercado vigente y alertas de gasto en las consolas de los proveedores.

## Publicación

La propiedad de recursos externos, Figma, GitHub Actions remoto, pruebas de Meta y cambios DNS requieren cuentas institucionales. Aprobar textos con responsable legal, evidencia de autorización, retención y medidas de recuperación antes de publicar. Registrar cada resultado en AUDIT_LOG.md.

## Plan gratuito de Render: arranque en frío
El backend se duerme tras unos 15 minutos sin tráfico y el primer acceso tarda alrededor de un minuto. El portal reintenta con espera y muestra «puede tardar hasta un minuto». Para una demo, abrir `/api/health` un par de minutos antes; para producción, un monitor externo que consulte `/api/health` cada 10 minutos o un plan de pago.
