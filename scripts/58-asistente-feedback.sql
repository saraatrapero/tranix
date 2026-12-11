-- Feedback del asistente (opcional). Ejecutar en el SQL Editor de Supabase.
create table if not exists asistente_feedback (
  id uuid primary key default gen_random_uuid(),
  created_at timestamptz not null default now(),
  usuario_id text,
  pregunta text,
  respuesta text,
  util boolean not null
);
alter table asistente_feedback enable row level security;
-- Sin políticas: solo accesible con la clave de servicio (el servidor de la app).
