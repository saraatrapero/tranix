-- Setup Row Level Security (RLS) policies for all tables
-- This allows authenticated users to perform CRUD operations

-- Enable RLS on all tables
ALTER TABLE public.albaranes ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.articulos ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.cupones ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.entidades_articulos ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.excepciones_horarios ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.facturas ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.historial_articulos ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.horarios_operacion ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.items_pedido ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.lineas_factura ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.pagos ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.pedidos ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.proveedores ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.usuarios ENABLE ROW LEVEL SECURITY;

-- Drop existing policies if they exist (to avoid conflicts)
DROP POLICY IF EXISTS "Allow authenticated users full access" ON public.albaranes;
DROP POLICY IF EXISTS "Allow authenticated users full access" ON public.articulos;
DROP POLICY IF EXISTS "Allow authenticated users full access" ON public.cupones;
DROP POLICY IF EXISTS "Allow authenticated users full access" ON public.entidades_articulos;
DROP POLICY IF EXISTS "Allow authenticated users full access" ON public.excepciones_horarios;
DROP POLICY IF EXISTS "Allow authenticated users full access" ON public.facturas;
DROP POLICY IF EXISTS "Allow authenticated users full access" ON public.historial_articulos;
DROP POLICY IF EXISTS "Allow authenticated users full access" ON public.horarios_operacion;
DROP POLICY IF EXISTS "Allow authenticated users full access" ON public.items_pedido;
DROP POLICY IF EXISTS "Allow authenticated users full access" ON public.lineas_factura;
DROP POLICY IF EXISTS "Allow authenticated users full access" ON public.pagos;
DROP POLICY IF EXISTS "Allow authenticated users full access" ON public.pedidos;
DROP POLICY IF EXISTS "Allow authenticated users full access" ON public.proveedores;
DROP POLICY IF EXISTS "Allow authenticated users full access" ON public.usuarios;

-- Create policies for authenticated users to have full access
-- For production, you should create more granular policies based on user roles

-- Albaranes
CREATE POLICY "Allow authenticated users full access" ON public.albaranes
  FOR ALL USING (auth.role() = 'authenticated');

-- Articulos
CREATE POLICY "Allow authenticated users full access" ON public.articulos
  FOR ALL USING (auth.role() = 'authenticated');

-- Cupones
CREATE POLICY "Allow authenticated users full access" ON public.cupones
  FOR ALL USING (auth.role() = 'authenticated');

-- Entidades Articulos
CREATE POLICY "Allow authenticated users full access" ON public.entidades_articulos
  FOR ALL USING (auth.role() = 'authenticated');

-- Excepciones Horarios
CREATE POLICY "Allow authenticated users full access" ON public.excepciones_horarios
  FOR ALL USING (auth.role() = 'authenticated');

-- Facturas
CREATE POLICY "Allow authenticated users full access" ON public.facturas
  FOR ALL USING (auth.role() = 'authenticated');

-- Historial Articulos
CREATE POLICY "Allow authenticated users full access" ON public.historial_articulos
  FOR ALL USING (auth.role() = 'authenticated');

-- Horarios Operacion
CREATE POLICY "Allow authenticated users full access" ON public.horarios_operacion
  FOR ALL USING (auth.role() = 'authenticated');

-- Items Pedido
CREATE POLICY "Allow authenticated users full access" ON public.items_pedido
  FOR ALL USING (auth.role() = 'authenticated');

-- Lineas Factura
CREATE POLICY "Allow authenticated users full access" ON public.lineas_factura
  FOR ALL USING (auth.role() = 'authenticated');

-- Pagos
CREATE POLICY "Allow authenticated users full access" ON public.pagos
  FOR ALL USING (auth.role() = 'authenticated');

-- Pedidos
CREATE POLICY "Allow authenticated users full access" ON public.pedidos
  FOR ALL USING (auth.role() = 'authenticated');

-- Proveedores
CREATE POLICY "Allow authenticated users full access" ON public.proveedores
  FOR ALL USING (auth.role() = 'authenticated');

-- Usuarios
CREATE POLICY "Allow authenticated users full access" ON public.usuarios
  FOR ALL USING (auth.role() = 'authenticated');
