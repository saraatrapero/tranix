# Script para hacer commit y push de cambios
# Uso: .\scripts\git-commit-push.ps1

Write-Host "=== Git Commit & Push ===" -ForegroundColor Cyan
Write-Host ""

# Verificar que estamos en un repositorio git
if (-not (Test-Path ".git")) {
    Write-Host "Error: No se encuentra un repositorio git en el directorio actual" -ForegroundColor Red
    exit 1
}

# Ver el estado actual
Write-Host "Estado actual:" -ForegroundColor Yellow
git status --short

Write-Host ""
Write-Host "Archivos a commitear:" -ForegroundColor Yellow

# Añadir todos los cambios
git add -A

# Mostrar lo que se va a commitear
git status --short

Write-Host ""
$continue = Read-Host "¿Continuar con el commit? (s/n)"
if ($continue -ne "s" -and $continue -ne "S") {
    Write-Host "Operación cancelada" -ForegroundColor Yellow
    exit 0
}

# Mensaje de commit predefinido
$commitMessage = @"
fix: resolver problemas de edición y visualización de dropdowns

- Fix: artículos se borraban al editar (useRef para carga única)
- Fix: dropdowns cortados por overflow-hidden en Cards
- Fix: reemplazar selects nativos por Radix UI Select
- Mejora: logs de debug en artículos
- Docs: actualizar copilot-instructions.md
"@

Write-Host ""
Write-Host "Mensaje de commit:" -ForegroundColor Yellow
Write-Host $commitMessage -ForegroundColor Gray
Write-Host ""

$useDefault = Read-Host "¿Usar este mensaje? (s/n, o escribe uno nuevo)"
if ($useDefault -eq "n" -or $useDefault -eq "N") {
    Write-Host "Escribe el mensaje de commit (termina con una línea vacía):"
    $customMessage = Read-Host
    $commitMessage = $customMessage
}

# Hacer commit
Write-Host ""
Write-Host "Haciendo commit..." -ForegroundColor Green
git commit -m $commitMessage

if ($LASTEXITCODE -ne 0) {
    Write-Host "Error al hacer commit" -ForegroundColor Red
    exit 1
}

# Push
Write-Host ""
Write-Host "Haciendo push a origin main..." -ForegroundColor Green
git push origin main

if ($LASTEXITCODE -eq 0) {
    Write-Host ""
    Write-Host "✓ Cambios enviados correctamente a GitHub" -ForegroundColor Green
} else {
    Write-Host ""
    Write-Host "✗ Error al hacer push" -ForegroundColor Red
    exit 1
}
