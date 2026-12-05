#!/usr/bin/env bash
# Sale con código 1 si el último snapshot mysql tiene más de 26 h (alerta por cron/systemd OnFailure).
set -euo pipefail
last=$(restic snapshots --tag mysql --latest 1 --json | python3 -c 'import json,sys,datetime as d;s=json.load(sys.stdin);print(int(d.datetime.fromisoformat(s[-1]["time"][:19]).replace(tzinfo=d.timezone.utc).timestamp()) if s else 0)')
age=$(( $(date +%s) - last ))
if [ "$age" -gt $((26*3600)) ]; then echo "Último respaldo hace $((age/3600)) h" >&2; exit 1; fi
