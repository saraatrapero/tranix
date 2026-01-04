-- ============================================
-- SISTEMA DE BACKUPS - Tranix
-- Ejecutar en Supabase SQL Editor
-- ============================================

-- Tabla para almacenar backups
CREATE TABLE IF NOT EXISTS system_backups (
  id TEXT PRIMARY KEY,
  created_at TIMESTAMPTZ DEFAULT NOW(),
  backup_data JSONB NOT NULL,
  tables_count INTEGER DEFAULT 0,
  total_rows INTEGER DEFAULT 0,
  status TEXT DEFAULT 'pending' CHECK (status IN ('pending', 'completed', 'failed')),
  notes TEXT
);

-- Índice para búsquedas por fecha
CREATE INDEX IF NOT EXISTS idx_system_backups_created_at ON system_backups(created_at DESC);

-- Tabla para log de eventos de seguridad
CREATE TABLE IF NOT EXISTS security_events (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  event_type TEXT NOT NULL,
  ip_address TEXT,
  user_id UUID,
  username TEXT,
  details TEXT,
  created_at TIMESTAMPTZ DEFAULT NOW()
);

-- Índice para búsquedas de seguridad
CREATE INDEX IF NOT EXISTS idx_security_events_type ON security_events(event_type);
CREATE INDEX IF NOT EXISTS idx_security_events_created_at ON security_events(created_at DESC);
CREATE INDEX IF NOT EXISTS idx_security_events_ip ON security_events(ip_address);

-- Tabla para rate limiting persistente (opcional, complementa el en memoria)
CREATE TABLE IF NOT EXISTS rate_limit_entries (
  identifier TEXT PRIMARY KEY,
  count INTEGER DEFAULT 1,
  first_attempt TIMESTAMPTZ DEFAULT NOW(),
  blocked_until TIMESTAMPTZ,
  updated_at TIMESTAMPTZ DEFAULT NOW()
);

-- Función para limpiar rate limits antiguos (ejecutar periódicamente)
CREATE OR REPLACE FUNCTION cleanup_rate_limits()
RETURNS void AS $$
BEGIN
  DELETE FROM rate_limit_entries 
  WHERE first_attempt < NOW() - INTERVAL '24 hours';
END;
$$ LANGUAGE plpgsql;

-- Función para limpiar eventos de seguridad antiguos (mantener 90 días)
CREATE OR REPLACE FUNCTION cleanup_security_events()
RETURNS void AS $$
BEGIN
  DELETE FROM security_events 
  WHERE created_at < NOW() - INTERVAL '90 days';
END;
$$ LANGUAGE plpgsql;

-- Función para limpiar backups antiguos (mantener últimos 8)
CREATE OR REPLACE FUNCTION cleanup_old_backups()
RETURNS void AS $$
BEGIN
  DELETE FROM system_backups 
  WHERE id NOT IN (
    SELECT id FROM system_backups 
    ORDER BY created_at DESC 
    LIMIT 8
  );
END;
$$ LANGUAGE plpgsql;

-- ============================================
-- POLÍTICAS RLS (Row Level Security)
-- ============================================

-- Habilitar RLS en tablas de seguridad
ALTER TABLE system_backups ENABLE ROW LEVEL SECURITY;
ALTER TABLE security_events ENABLE ROW LEVEL SECURITY;
ALTER TABLE rate_limit_entries ENABLE ROW LEVEL SECURITY;

-- Solo service_role puede acceder a backups
CREATE POLICY "Service role access backups" ON system_backups
  FOR ALL USING (auth.role() = 'service_role');

-- Solo service_role puede acceder a eventos de seguridad  
CREATE POLICY "Service role access security_events" ON security_events
  FOR ALL USING (auth.role() = 'service_role');

-- Solo service_role puede acceder a rate limits
CREATE POLICY "Service role access rate_limits" ON rate_limit_entries
  FOR ALL USING (auth.role() = 'service_role');

-- ============================================
-- CRON JOBS (Requiere extensión pg_cron en Supabase)
-- Nota: pg_cron debe estar habilitado en tu proyecto Supabase
-- ============================================

-- Descomentar si tienes pg_cron habilitado:

-- Backup semanal (domingos a las 3:00 AM UTC)
-- SELECT cron.schedule(
--   'weekly-backup',
--   '0 3 * * 0',
--   $$SELECT cleanup_old_backups()$$
-- );

-- Limpieza diaria de rate limits (4:00 AM UTC)
-- SELECT cron.schedule(
--   'cleanup-rate-limits',
--   '0 4 * * *',
--   $$SELECT cleanup_rate_limits()$$
-- );

-- Limpieza mensual de eventos de seguridad (primer día del mes, 5:00 AM UTC)
-- SELECT cron.schedule(
--   'cleanup-security-events',
--   '0 5 1 * *',
--   $$SELECT cleanup_security_events()$$
-- );

-- ============================================
-- VERIFICACIÓN
-- ============================================

SELECT 'Tablas de seguridad y backup creadas correctamente' as mensaje;
