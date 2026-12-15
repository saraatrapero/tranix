-- Registro de actividad: accesos (login/logout) y ediciones (crear/editar/eliminar).
-- Ejecutar una vez en Supabase (SQL Editor). Sin esta tabla la app funciona igual, pero no registra nada.

CREATE TABLE IF NOT EXISTS registro_actividad (
  id            UUID DEFAULT gen_random_uuid() PRIMARY KEY,
  creado_en     TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  tipo          TEXT NOT NULL,            -- login | login_fallido | logout | crear | editar | eliminar
  usuario_id    UUID,                     -- NULL = sistema (tareas programadas) o intento fallido
  username      TEXT,
  usuario_nombre TEXT,
  roles         TEXT[],
  tabla         TEXT,                     -- tabla afectada (ediciones)
  registro_id   TEXT,                     -- id del registro afectado, si se conoce
  resumen       TEXT,
  cambios       JSONB,                    -- campos modificados (sin contraseñas ni secretos)
  ip            TEXT,
  user_agent    TEXT
);

CREATE INDEX IF NOT EXISTS idx_registro_actividad_fecha   ON registro_actividad (creado_en DESC);
CREATE INDEX IF NOT EXISTS idx_registro_actividad_usuario ON registro_actividad (usuario_id, creado_en DESC);
CREATE INDEX IF NOT EXISTS idx_registro_actividad_tipo    ON registro_actividad (tipo, creado_en DESC);
CREATE INDEX IF NOT EXISTS idx_registro_actividad_tabla   ON registro_actividad (tabla, registro_id);

-- Solo la clave de servicio (la app) puede leer/escribir: sin políticas para la clave pública.
ALTER TABLE registro_actividad ENABLE ROW LEVEL SECURITY;
