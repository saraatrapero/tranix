#!/usr/bin/env bash
# Crea (o actualiza) las tareas programadas en Google Cloud Scheduler.
# Equivalente a los "crons" de vercel.json, para cuando la app corre en Cloud Run (Google AI Studio).
#
# Uso (en Cloud Shell):
#   export APP_URL="https://TU-SERVICIO-xxxx.run.app"   # sin barra final
#   export CRON_SECRET="el mismo valor que la variable CRON_SECRET de la app"
#   export REGION="europe-west1"                        # región del scheduler
#   bash scripts/cloud-scheduler.sh
set -euo pipefail
: "${APP_URL:?Define APP_URL}"
: "${CRON_SECRET:?Define CRON_SECRET}"
REGION="${REGION:-europe-west1}"
TZ_JOB="Europe/Madrid"

gcloud services enable cloudscheduler.googleapis.com >/dev/null

crear() {
  local nombre="$1" cron="$2" ruta="$3"
  local args=(--location="$REGION" --schedule="$cron" --time-zone="$TZ_JOB"
    --uri="${APP_URL}${ruta}" --http-method=GET
    --update-headers="Authorization=Bearer ${CRON_SECRET}"
    --attempt-deadline=120s)
  if gcloud scheduler jobs describe "$nombre" --location="$REGION" >/dev/null 2>&1; then
    gcloud scheduler jobs update http "$nombre" "${args[@]}"
  else
    gcloud scheduler jobs create http "$nombre" "${args[@]}"
  fi
}

crear trahis-backup                 "0 3 * * 0"  /api/backup                         # domingos 03:00
crear trahis-backup-verificar       "0 5 * * 0"  /api/backup/verificar               # domingos 05:00
crear trahis-facturas-recurrentes   "0 6 * * *"  /api/cron/facturas-recurrentes      # diario 06:00

echo "Listo. Compruébalo con: gcloud scheduler jobs list --location=$REGION"
echo "Prueba manual:        gcloud scheduler jobs run trahis-backup-verificar --location=$REGION"
