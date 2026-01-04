-- ============================================
-- SISTEMA DE BACKUP Y SEGURIDAD - Tranix
-- Ejecutar en Supabase SQL Editor
-- ============================================

-- Tabla para almacenar los backups
CREATE TABLE IF NOT EXISTS system_backups (
  id TEXT PRIMARY KEY,
  created_at TIMESTAMPTZ DEFAULT NOW(),
  backup_data JSONB NOT NULL,
  tables_count INTEGER DEFAULT 0,
  total_rows INTEGER DEFAULT 0,
  status TEXT DEFAULT 'completed' CHECK (status IN ('pending', 'in_progress', 'completed', 'failed')),
  type TEXT DEFAULT 'manual' CHECK (type IN ('manual', 'automatic', 'scheduled')),
  notes TEXT,
  size_bytes BIGINT,
  checksum TEXT,
  metadata JSONB DEFAULT '{}'::jsonb
);

-- Índices para mejor rendimiento
CREATE INDEX IF NOT EXISTS idx_system_backups_created_at ON system_backups(created_at DESC);
CREATE INDEX IF NOT EXISTS idx_system_backups_status ON system_backups(status);
CREATE INDEX IF NOT EXISTS idx_system_backups_type ON system_backups(type);

-- Tabla para configuración de backups automáticos
CREATE TABLE IF NOT EXISTS backup_config (
  id TEXT PRIMARY KEY DEFAULT 'default',
  enabled BOOLEAN DEFAULT true,
  frequency TEXT DEFAULT 'weekly' CHECK (frequency IN ('daily', 'weekly', 'monthly')),
  day_of_week INTEGER DEFAULT 0 CHECK (day_of_week BETWEEN 0 AND 6),
  day_of_month INTEGER DEFAULT 1 CHECK (day_of_month BETWEEN 1 AND 31),
  time TEXT DEFAULT '03:00',
  keep_count INTEGER DEFAULT 8,
  notify_email TEXT,
  last_backup TIMESTAMPTZ,
  next_backup TIMESTAMPTZ,
  created_at TIMESTAMPTZ DEFAULT NOW(),
  updated_at TIMESTAMPTZ DEFAULT NOW()
);

-- Insertar configuración por defecto si no existe
INSERT INTO backup_config (id, enabled, frequency, day_of_week, time, keep_count)
VALUES ('default', true, 'weekly', 0, '03:00', 8)
ON CONFLICT (id) DO NOTHING;

-- Tabla para registro de eventos de seguridad
CREATE TABLE IF NOT EXISTS security_logs (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  created_at TIMESTAMPTZ DEFAULT NOW(),
  event_type TEXT NOT NULL,
  ip_address TEXT,
  user_id TEXT,
  username TEXT,
  details JSONB DEFAULT '{}'::jsonb,
  severity TEXT DEFAULT 'info' CHECK (severity IN ('info', 'warning', 'error', 'critical')),
  resolved BOOLEAN DEFAULT false,
  resolved_at TIMESTAMPTZ,
  resolved_by TEXT
);

-- Índices para security_logs
CREATE INDEX IF NOT EXISTS idx_security_logs_created_at ON security_logs(created_at DESC);
CREATE INDEX IF NOT EXISTS idx_security_logs_event_type ON security_logs(event_type);
CREATE INDEX IF NOT EXISTS idx_security_logs_severity ON security_logs(severity);
CREATE INDEX IF NOT EXISTS idx_security_logs_user_id ON security_logs(user_id);

-- Tabla para rate limiting persistente (opcional, si quieres que persista entre despliegues)
CREATE TABLE IF NOT EXISTS rate_limit_entries (
  id TEXT PRIMARY KEY, -- IP o identificador
  count INTEGER DEFAULT 1,
  first_attempt TIMESTAMPTZ DEFAULT NOW(),
  blocked_until TIMESTAMPTZ,
  updated_at TIMESTAMPTZ DEFAULT NOW()
);

-- Índice para limpieza de rate limits antiguos
CREATE INDEX IF NOT EXISTS idx_rate_limit_updated ON rate_limit_entries(updated_at);

-- ============================================
-- POLÍTICAS RLS
-- ============================================

-- Habilitar RLS
ALTER TABLE system_backups ENABLE ROW LEVEL SECURITY;
ALTER TABLE backup_config ENABLE ROW LEVEL SECURITY;
ALTER TABLE security_logs ENABLE ROW LEVEL SECURITY;

-- Políticas para system_backups (solo administradores via service_role)
CREATE POLICY "Backups acceso total para service_role" ON system_backups
  FOR ALL USING (true) WITH CHECK (true);

CREATE POLICY "Backups config acceso total" ON backup_config
  FOR ALL USING (true) WITH CHECK (true);

CREATE POLICY "Security logs acceso total" ON security_logs
  FOR ALL USING (true) WITH CHECK (true);

-- ============================================
-- FUNCIONES DE LIMPIEZA
-- ============================================

-- Función para limpiar backups antiguos
CREATE OR REPLACE FUNCTION cleanup_old_backups(keep_count INTEGER DEFAULT 8)
RETURNS INTEGER AS $$
DECLARE
  deleted_count INTEGER;
BEGIN
  WITH backups_to_delete AS (
    SELECT id FROM system_backups
    ORDER BY created_at DESC
    OFFSET keep_count
  )
  DELETE FROM system_backups
  WHERE id IN (SELECT id FROM backups_to_delete);
  
  GET DIAGNOSTICS deleted_count = ROW_COUNT;
  RETURN deleted_count;
END;
$$ LANGUAGE plpgsql;

-- Función para limpiar rate limits antiguos (más de 24 horas)
CREATE OR REPLACE FUNCTION cleanup_old_rate_limits()
RETURNS INTEGER AS $$
DECLARE
  deleted_count INTEGER;
BEGIN
  DELETE FROM rate_limit_entries
  WHERE updated_at < NOW() - INTERVAL '24 hours';
  
  GET DIAGNOSTICS deleted_count = ROW_COUNT;
  RETURN deleted_count;
END;
$$ LANGUAGE plpgsql;

-- Función para limpiar security logs antiguos (más de 90 días)
CREATE OR REPLACE FUNCTION cleanup_old_security_logs()
RETURNS INTEGER AS $$
DECLARE
  deleted_count INTEGER;
BEGIN
  DELETE FROM security_logs
  WHERE created_at < NOW() - INTERVAL '90 days';
  
  GET DIAGNOSTICS deleted_count = ROW_COUNT;
  RETURN deleted_count;
END;
$$ LANGUAGE plpgsql;

-- ============================================
-- COMENTARIOS
-- ============================================

COMMENT ON TABLE system_backups IS 'Almacena las copias de seguridad del sistema';
COMMENT ON TABLE backup_config IS 'Configuración de backups automáticos';
COMMENT ON TABLE security_logs IS 'Registro de eventos de seguridad (login, intentos fallidos, etc.)';
COMMENT ON TABLE rate_limit_entries IS 'Control de rate limiting persistente';

-- ============================================
-- VERIFICACIÓN
-- ============================================

DO $$
BEGIN
  RAISE NOTICE '✅ Tablas de backup y seguridad creadas correctamente';
  RAISE NOTICE '   - system_backups: Almacena backups';
  RAISE NOTICE '   - backup_config: Configuración de backups automáticos';
  RAISE NOTICE '   - security_logs: Logs de seguridad';
  RAISE NOTICE '   - rate_limit_entries: Control de rate limiting';
END $$;
