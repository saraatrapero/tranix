-- Búsqueda automática de licitaciones: por dónde va la lectura de los datos abiertos de la Plataforma de Contratación.
-- Crea una tabla nueva; no modifica ni borra nada de lo que ya existe.
-- Ejecutar una vez en el SQL Editor de Supabase, después de scripts/77-licitaciones.sql.

CREATE TABLE IF NOT EXISTS licitaciones_busqueda (
  fuente TEXT PRIMARY KEY,          -- 'placsp' o 'autonomicas'
  hasta TIMESTAMPTZ NOT NULL,       -- todo lo publicado hasta aquí ya está revisado
  tope TIMESTAMPTZ,                 -- lo más reciente visto en la lectura en curso
  siguiente TEXT,                   -- fichero por el que continuar si se acabó el tiempo
  error TEXT,                       -- último fallo; vacío si fue bien
  updated_at TIMESTAMPTZ DEFAULT NOW()
);

-- Solo el servidor (service role) accede a esta tabla
ALTER TABLE licitaciones_busqueda ENABLE ROW LEVEL SECURITY;
