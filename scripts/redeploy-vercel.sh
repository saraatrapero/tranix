#!/usr/bin/env bash
set -euo pipefail

# Redeploy limpio a Vercel (POSIX shell)
# Requisitos:
# - Tener instalado Node.js/npm (o pnpm) y acceso a `npx` o `pnpm dlx`.
# - Definir la variable de entorno VERCEL_TOKEN con un token válido.
#
# Uso:
# export VERCEL_TOKEN="tu_token"
# ./scripts/redeploy-vercel.sh

if ! command -v npx >/dev/null 2>&1 && ! command -v pnpm >/dev/null 2>&1; then
  echo "ERROR: No se encontró 'npx' ni 'pnpm'. Instala Node.js/npm o pnpm." >&2
  exit 1
fi

if [ -z "${VERCEL_TOKEN-}" ]; then
  echo "ERROR: VERCEL_TOKEN no está definido. Exporta VERCEL_TOKEN antes de ejecutar." >&2
  echo "Ejemplo: export VERCEL_TOKEN='tu_token'" >&2
  exit 1
fi

echo "Iniciando redeploy limpio en Vercel (forzando build en producción)..."

if command -v pnpm >/dev/null 2>&1; then
  # pnpm dlx usa el token si está en env
  pnpm dlx vercel --prod --confirm --force --token "$VERCEL_TOKEN"
else
  npx vercel --prod --confirm --force --token "$VERCEL_TOKEN"
fi

echo "Deploy iniciado. Revisa el dashboard de Vercel o la salida del comando para status."
