# Demo local, métricas y pruebas

En la raíz del repositorio, define `MYSQL_ROOT_PASSWORD`, `MYSQL_PASSWORD`, `GRAFANA_ADMIN_PASSWORD`, `PORTAL_DEMO_STAFF_PASSWORD`, `PORTAL_DEMO_TREASURY_PASSWORD`, `PORTAL_DEMO_FAMILY_PASSWORD` y `PORTAL_DEMO_SECOND_FAMILY_PASSWORD` en tu entorno local. Las contraseñas de las cuentas de demo tienen de 12 a 128 caracteres. El perfil `demo` habilita las cuentas ficticias `secretaria.demo`, `tesoreria.demo`, `familia.demo` y `familia.vecina`.

```sh
docker compose -p dora-mayer-demo -f docker-compose.yml -f docker-compose.demo.yml up --build --wait
```

| Servicio | Dirección local |
| --- | --- |
| Portal, secretaría y familias | `http://localhost:4200` |
| Grafana | `http://127.0.0.1:3000/d/dora-mayer-demo` |
| Prometheus | `http://127.0.0.1:9090/targets` |

Grafana usa el usuario `admin` y la contraseña `GRAFANA_ADMIN_PASSWORD`. El dashboard provisionado muestra disponibilidad del backend, solicitudes API por estado HTTP, latencia p95 y ocupación del pool MySQL. La retención de Prometheus es de 24 horas. El puerto de Actuator `9091` queda dentro de Docker y Prometheus lo consulta cada 5 segundos. Para ver la latencia, genera solicitudes navegando por el portal.

Para ejecutar Selenium, usa Python, Chrome y acceso al motor de Docker. Arranca la demo con `DEMO_RATE_LIMIT_CAPACITY=20` para los envíos de prueba que comparten la IP local. La demo usa cinco envíos por minuto de forma predeterminada.

```sh
export COMPOSE_PROJECT_NAME=dora-mayer-demo
python -m pip install -r e2e/requirements.txt
python -m unittest discover -s e2e -v
```

En PowerShell, define el nombre de proyecto con `$env:COMPOSE_PROJECT_NAME = 'dora-mayer-demo'`. El navegador envía formularios con datos ficticios de `example.test` y la prueba consulta MySQL con el usuario de la aplicación. Selenium prueba que un fallo de red muestra un error sin registrar una solicitud. Tras el envío real, compara la referencia del enlace de WhatsApp con la almacenada en MySQL y verifica los consentimientos. El flujo de reclamaciones comprueba el código de la constancia, el plazo y los datos de auditoría. Las pruebas del portal verifican la importación de saldos, la visibilidad del comunicado para su familia y la asignación y respuesta de una conversación web. El workflow «Demo y persistencia» arranca los servicios de demo, verifica Prometheus y Grafana y guarda capturas y logs si falla.

Este comando detiene la demo y conserva los datos de MySQL.

```sh
docker compose -p dora-mayer-demo -f docker-compose.yml -f docker-compose.demo.yml down
```

La compilación por defecto de `backend/Dockerfile` usa `ENABLE_DEMO_METRICS=false`. La superposición `docker-compose.demo.yml` activa el perfil Maven `demo-metrics`, que incorpora el registro de Prometheus. El despliegue de producción usa `docker-compose.yml` o su proceso habitual de Maven. CI inspecciona el JAR y la configuración Compose base para verificar la exclusión de Prometheus y Grafana.
