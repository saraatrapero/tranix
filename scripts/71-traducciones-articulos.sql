-- Traducciones de artículos (el español sigue siendo el nombre/descripcion del propio artículo)
CREATE TABLE IF NOT EXISTS public.articulos_traducciones (
  articulo_codigo text NOT NULL,
  idioma text NOT NULL,
  nombre text,
  descripcion text,
  updated_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (articulo_codigo, idioma)
);
CREATE INDEX IF NOT EXISTS idx_art_trad_idioma ON public.articulos_traducciones (idioma);
ALTER TABLE public.articulos_traducciones ENABLE ROW LEVEL SECURITY;
