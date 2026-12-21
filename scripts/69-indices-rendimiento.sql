-- Índices para acelerar las consultas más habituales. Es seguro ejecutarlo varias veces:
-- solo crea el índice si la tabla y la columna existen.
DO $$
DECLARE
  par TEXT[];
  pares TEXT[][] := ARRAY[
    ['albaranes', 'responsable_entrega'],
    ['albaranes', 'fecha_entrega'],
    ['albaranes', 'pedido_id'],
    ['albaranes', 'estado'],
    ['pedidos', 'cliente_id'],
    ['pedidos', 'estado'],
    ['facturas', 'cliente_id'],
    ['facturas', 'fecha_emision'],
    ['reservas', 'cliente_id'],
    ['reservas', 'fecha_inicio'],
    ['seguimientos', 'reserva_id']
  ];
BEGIN
  FOREACH par SLICE 1 IN ARRAY pares LOOP
    IF EXISTS (
      SELECT 1 FROM information_schema.columns
      WHERE table_schema = 'public' AND table_name = par[1] AND column_name = par[2]
    ) THEN
      EXECUTE format('CREATE INDEX IF NOT EXISTS idx_%s_%s ON public.%I (%I)', par[1], par[2], par[1], par[2]);
    END IF;
  END LOOP;
END $$;
