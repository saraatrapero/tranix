# Script para iniciar el servidor de desarrollo
# Uso: .\dev.ps1

Write-Host "=== Tranix - Servidor de Desarrollo ===" -ForegroundColor Cyan
Write-Host ""

# Verificar que existe package.json
if (-not (Test-Path "package.json")) {
    Write-Host "Error: No se encuentra package.json" -ForegroundColor Red
    exit 1
}

# Limpiar caché de Next.js si existe
if (Test-Path ".next") {
    Write-Host "Limpiando caché de Next.js..." -ForegroundColor Yellow
    Remove-Item -Recurse -Force ".next" -ErrorAction SilentlyContinue
    Write-Host "✓ Caché eliminada" -ForegroundColor Green
    Write-Host ""
}

# Iniciar servidor de desarrollo
Write-Host "Iniciando servidor de desarrollo..." -ForegroundColor Green
Write-Host "Presiona Ctrl+C para detener" -ForegroundColor Gray
Write-Host ""

npm run dev
