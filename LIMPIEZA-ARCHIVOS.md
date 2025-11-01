# 🧹 Limpieza de Archivos Obsoletos

Este documento lista los archivos que puedes eliminar de forma segura ya que están obsoletos, duplicados o ya han sido aplicados/consolidados.

## ✅ Archivos a ELIMINAR (raíz del proyecto)

Estos son documentos temporales de "fix" que ya están consolidados en los scripts numerados:

\`\`\`
FIX-TODOS-LOS-ERRORES.sql         → Consolidado en scripts/13-add-categoria-string-to-articulos.sql
URGENTE-FIX-TRIGGER.sql           → Consolidado en scripts/14-fix-duplicate-profiles-trigger.sql
FIX-ALBARANES-FK.md               → Consolidado en scripts/11-fix-albaranes-pedidos-fk.sql
FIX-ARTICULOS-COLUMNAS.md         → Información en SETUP.md
ALBARANES-SISTEMA.md              → Documentación interna, mover a docs/ si es necesario
\`\`\`

**Comando PowerShell para eliminar:**
\`\`\`powershell
Remove-Item "FIX-TODOS-LOS-ERRORES.sql"
Remove-Item "URGENTE-FIX-TRIGGER.sql"
Remove-Item "FIX-ALBARANES-FK.md"
Remove-Item "FIX-ARTICULOS-COLUMNAS.md"
\`\`\`

## ⚠️ Archivos DUPLICADOS en scripts/

Algunos scripts se solapan. Estos son seguros de eliminar porque están consolidados:

\`\`\`
scripts/002_seed_test_user.sql    → Reemplazado por create-admin-user.mjs
scripts/003_setup_admin_user.sql  → Reemplazado por app/api/setup-admin/route.ts
scripts/15-add-imagen-url-to-articulos.sql → Ya no necesario (tabla usa 'imagenes' array)
\`\`\`

**Comando PowerShell:**
\`\`\`powershell
cd scripts
Remove-Item "002_seed_test_user.sql"
Remove-Item "003_setup_admin_user.sql"
Remove-Item "15-add-imagen-url-to-articulos.sql"
\`\`\`

## 📁 Archivos a MANTENER

### Scripts de setup principales (en orden de ejecución):
\`\`\`
00-setup-database.sql              ← Base de datos inicial
01-create-tables.sql               ← Tablas principales
01-create-storage-bucket.sql       ← Bucket de imágenes
02-seed-data.sql                   ← Datos de ejemplo
02-setup-rls-policies.sql          ← Políticas de seguridad
03-extend-profiles-table.sql       ← Extensión de perfiles
05-update-schema-for-reservas.sql  ← Schema actualizado (el más completo)
06-auth-setup.sql                  ← Configuración de auth
13-add-categoria-string-to-articulos.sql ← Campos necesarios
14-fix-duplicate-profiles-trigger.sql    ← Trigger corregido
16-set-admin-role.sql              ← Asignar admin (útil)
\`\`\`

### Scripts de migración específicos (mantener por historial):
\`\`\`
04-create-facturacion-tables.sql
04-create-proveedores.sql
05-create-entidades-articulos.sql
07-update-albaranes-tipo.sql
08-fix-albaranes-policies.sql
09-backfill-albaranes.sql
10-create-facturas-albaranes-link.sql
11-fix-albaranes-pedidos-fk.sql
12-create-departamentos-table.sql
\`\`\`

### Utilidades:
\`\`\`
create-admin-user.mjs              ← Script Node.js para crear admin
\`\`\`

## 📄 Documentación a REORGANIZAR

Estos archivos están bien pero podrían estar mejor organizados:

\`\`\`
CREDENTIALS.md        → Mover a .gitignore o docs/
INSTRUCCIONES-VARIABLES.md → Mover a docs/
SETUP.md              → Mantener en raíz (buena documentación)
README.md             → Mantener en raíz
\`\`\`

## 🎯 Resultado Final

Después de la limpieza, tu proyecto tendrá:

**Raíz limpia:**
- README.md
- SETUP.md
- CREDENTIALS.md (si es necesario)
- package.json, tsconfig.json, etc. (configuración)
- Carpetas: app/, components/, lib/, scripts/, etc.

**Scripts organizados:**
- Solo los scripts numerados necesarios
- create-admin-user.mjs
- 16-set-admin-role.sql (útil para development)

## 💡 Opcional: Crear estructura de docs/

\`\`\`powershell
mkdir docs
Move-Item "INSTRUCCIONES-VARIABLES.md" "docs/"
Move-Item "ALBARANES-SISTEMA.md" "docs/"
\`\`\`

---

**IMPORTANTE:** Antes de eliminar, asegúrate de que:
1. ✅ Has ejecutado todos los scripts SQL necesarios en Supabase
2. ✅ La aplicación funciona correctamente
3. ✅ Tienes un backup o commit en git
