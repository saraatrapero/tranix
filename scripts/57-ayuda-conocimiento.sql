-- Memoria del bot de ayuda: notas que le enseña un admin ("Recuerda: ...") y valoraciones 👍/👎.
-- Ejecutar una vez en Supabase → SQL Editor. Es idempotente.
CREATE TABLE IF NOT EXISTS public.ayuda_conocimiento (
  id          uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tipo        text NOT NULL CHECK (tipo IN ('nota', 'feedback')),
  contenido   text,
  pregunta    text,
  respuesta   text,
  valoracion  text CHECK (valoracion IN ('util', 'no_util')),
  usuario     text,
  created_at  timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS ayuda_conocimiento_tipo_fecha_idx
  ON public.ayuda_conocimiento (tipo, created_at DESC);

-- Solo accede el servidor (service role). Sin políticas = ningún acceso con la clave anon.
ALTER TABLE public.ayuda_conocimiento ENABLE ROW LEVEL SECURITY;
