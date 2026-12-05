#!/usr/bin/env bash
set -euo pipefail
# Run from ops with RESTIC_REPOSITORY and RESTIC_PASSWORD_FILE in the service environment.
cd "$(dirname "$0")"
restic backup --tag mysql --stdin-filename doramayer.sql --stdin-from-command -- docker compose -f compose.vps.yml exec -T db sh -ec '
  export MYSQL_PWD="$MYSQL_PASSWORD"
  exec mysqldump --user="$MYSQL_USER" --single-transaction --quick --no-tablespaces     --set-gtid-purged=OFF "$MYSQL_DATABASE"
'

# Retención: 7 diarias y 4 semanales; sin esto el repositorio crece sin límite.
restic forget --tag mysql --keep-daily 7 --keep-weekly 4 --prune
