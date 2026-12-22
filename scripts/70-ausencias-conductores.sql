-- Vacaciones y ausencias de conductores: el agente de rutas no les reparte servicios esos días.
-- Es seguro ejecutarlo varias veces.
CREATE TABLE IF NOT EXISTS public.conductores_ausencias (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  conductor_id UUID NOT NULL,
  desde DATE NOT NULL,
  hasta DATE NOT NULL,
  motivo TEXT DEFAULT 'Vacaciones',
  created_at TIMESTAMPTZ DEFAULT NOW(),
  CHECK (hasta >= desde)
);

CREATE INDEX IF NOT EXISTS idx_conductores_ausencias_conductor ON public.conductores_ausencias (conductor_id);
CREATE INDEX IF NOT EXISTS idx_conductores_ausencias_fechas ON public.conductores_ausencias (desde, hasta);

-- Solo se accede desde el servidor con la clave de servicio
ALTER TABLE public.conductores_ausencias ENABLE ROW LEVEL SECURITY;
