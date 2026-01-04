# Sistema de Seguridad y Backups - Tranix

## 🔒 Medidas de Seguridad Implementadas

### 1. Rate Limiting (Limitación de Intentos)

Protección contra ataques de fuerza bruta:

| Tipo | Límite | Ventana | Bloqueo |
|------|--------|---------|---------|
| Login | 5 intentos | 15 min | 30 min |
| API General | 100 req | 1 min | 5 min |
| Reset Password | 3 intentos | 1 hora | 1 hora |

Cuando se excede el límite, el usuario/IP es bloqueado temporalmente.

### 2. Headers de Seguridad HTTP

Todos los requests incluyen headers de seguridad:

- **X-Frame-Options: DENY** - Previene clickjacking
- **X-Content-Type-Options: nosniff** - Previene MIME sniffing
- **X-XSS-Protection: 1; mode=block** - Protección XSS (browsers legacy)
- **Referrer-Policy: strict-origin-when-cross-origin** - Control de referrer
- **Permissions-Policy** - Restringe APIs del browser

### 3. Sanitización de Inputs

- Usernames: Solo letras, números, guiones (3-30 caracteres)
- Emails: Validación estricta de formato
- Strings: Escape de caracteres HTML para prevenir XSS

### 4. Autenticación Segura

- Contraseñas hasheadas con bcrypt (costo 10)
- Sesiones con expiración (7 días)
- Validación de sesión en cada request
- Logging de eventos de seguridad

### 5. Logging de Seguridad

Se registran eventos como:
- Intentos de login (exitosos y fallidos)
- Bloqueos por rate limiting
- Cambios de contraseña
- Actividad sospechosa

---

## 💾 Sistema de Backups Automáticos

### Configuración

Los backups se ejecutan **automáticamente cada domingo a las 3:00 AM UTC**.

### Tablas Respaldadas

- clientes, articulos, reservas, pedidos
- albaranes, facturas, proveedores
- usuarios_sistema, roles, permisos
- configuracion_empresa
- Y más...

### Retención

Se mantienen los **últimos 8 backups** (~2 meses de histórico semanal).

### Crear Backup Manual

**Opción 1: API (requiere admin)**
\`\`\`bash
curl -X GET https://tu-dominio.com/api/backup \
  -H "Cookie: user_session=..."
\`\`\`

**Opción 2: Desde Supabase SQL Editor**
\`\`\`sql
-- Ver backups existentes
SELECT id, created_at, tables_count, total_rows 
FROM system_backups 
ORDER BY created_at DESC;
\`\`\`

### Restaurar Backup

⚠️ **PRECAUCIÓN**: Restaurar sobrescribe datos existentes.

\`\`\`typescript
import { restoreBackup } from '@/lib/backup'

// Restaurar backup específico
await restoreBackup('backup_2026-01-03T03-00-00-000Z')
\`\`\`

---

## 🛠️ Configuración Inicial

### 1. Ejecutar Script de Seguridad

En Supabase SQL Editor, ejecutar:

\`\`\`sql
-- Archivo: scripts/40-security-backup-tables.sql
\`\`\`

Este script crea:
- Tabla `system_backups` para almacenar backups
- Tabla `security_events` para logs de seguridad
- Tabla `rate_limit_entries` para rate limiting persistente

### 2. Variables de Entorno (Opcional)

\`\`\`env
# Secret para cron jobs (generar string aleatorio)
CRON_SECRET=tu-secret-aleatorio-aqui
\`\`\`

### 3. Verificar Cron en Vercel

Los backups automáticos están configurados en `vercel.json`:
\`\`\`json
{
  "crons": [
    {
      "path": "/api/backup",
      "schedule": "0 3 * * 0"
    }
  ]
}
\`\`\`

Nota: Los cron jobs solo funcionan en Vercel Pro/Enterprise.

---

## 📊 Monitoreo

### Ver Eventos de Seguridad

\`\`\`sql
-- Últimos intentos de login fallidos
SELECT * FROM security_events 
WHERE event_type = 'login_failure' 
ORDER BY created_at DESC 
LIMIT 50;

-- IPs bloqueadas por rate limiting
SELECT * FROM security_events 
WHERE event_type = 'rate_limit' 
ORDER BY created_at DESC;
\`\`\`

### Ver Estado de Backups

\`\`\`sql
-- Últimos backups
SELECT 
  id,
  created_at,
  tables_count,
  total_rows,
  status
FROM system_backups 
ORDER BY created_at DESC 
LIMIT 10;
\`\`\`

---

## 🚨 Qué Hacer en Caso de...

### Ataque de Fuerza Bruta Detectado

1. El sistema bloquea automáticamente después de 5 intentos
2. Revisar logs: `SELECT * FROM security_events WHERE event_type = 'rate_limit'`
3. Si persiste, considerar bloquear IP en el firewall de Vercel

### Pérdida de Datos

1. Identificar backup a restaurar: `SELECT * FROM system_backups ORDER BY created_at DESC`
2. Restaurar: `await restoreBackup('backup_id')`
3. Verificar integridad de datos

### Compromiso de Cuenta

1. Cambiar contraseña del usuario afectado
2. Revocar sesiones (eliminar cookies)
3. Revisar logs de actividad
4. Considerar habilitar 2FA (futuro)

---

## 📝 Mejoras Futuras Recomendadas

- [ ] Autenticación de dos factores (2FA)
- [ ] Backup a almacenamiento externo (S3, GCS)
- [ ] WAF (Web Application Firewall)
- [ ] Auditoría completa de cambios en datos
- [ ] Alertas por email ante actividad sospechosa
- [ ] Cifrado de datos sensibles en reposo
