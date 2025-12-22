-- ============================================
-- Script 50: Sistema de Contabilidad y Verifactu
-- Cumplimiento normativa española 2026/2027
-- ============================================

-- ============================================
-- 1. CONFIGURACIÓN FISCAL DE LA EMPRESA
-- ============================================

CREATE TABLE IF NOT EXISTS configuracion_fiscal (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  -- Datos de la empresa
  nif_empresa VARCHAR(20) NOT NULL,
  razon_social VARCHAR(255) NOT NULL,
  nombre_comercial VARCHAR(255),
  direccion_fiscal TEXT NOT NULL,
  codigo_postal VARCHAR(10) NOT NULL,
  ciudad VARCHAR(100) NOT NULL,
  provincia VARCHAR(100) NOT NULL,
  pais VARCHAR(2) DEFAULT 'ES',
  
  -- Datos de contacto
  email_fiscal VARCHAR(255),
  telefono VARCHAR(20),
  
  -- Configuración Verifactu
  verifactu_activo BOOLEAN DEFAULT false,
  verifactu_modo VARCHAR(20) DEFAULT 'test', -- 'test' o 'produccion'
  verifactu_certificado_path TEXT, -- Ruta al certificado digital
  verifactu_certificado_password TEXT, -- Password encriptado del certificado
  
  -- Códigos oficiales
  actividad_cnae VARCHAR(10),
  epígrafe_iae VARCHAR(20),
  
  -- Series de facturación
  serie_facturas_defecto VARCHAR(10) DEFAULT 'F',
  serie_rectificativas_defecto VARCHAR(10) DEFAULT 'R',
  serie_simplificadas_defecto VARCHAR(10) DEFAULT 'S',
  
  -- Configuración IVA
  tipo_iva_general DECIMAL(5,2) DEFAULT 21.00,
  tipo_iva_reducido DECIMAL(5,2) DEFAULT 10.00,
  tipo_iva_superreducido DECIMAL(5,2) DEFAULT 4.00,
  
  -- Retenciones
  retencion_irpf_defecto DECIMAL(5,2) DEFAULT 15.00,
  
  -- Metadatos
  created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP
);

-- ============================================
-- 2. REGISTRO DE FACTURAS VERIFACTU
-- ============================================

CREATE TABLE IF NOT EXISTS registro_verifactu (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  factura_id UUID REFERENCES facturas(id) ON DELETE CASCADE,
  
  -- Identificación única del registro
  id_registro VARCHAR(100) UNIQUE NOT NULL, -- ID único para la AEAT
  
  -- Datos de la factura
  nif_emisor VARCHAR(20) NOT NULL,
  numero_factura VARCHAR(50) NOT NULL,
  serie_factura VARCHAR(10) NOT NULL,
  fecha_expedicion DATE NOT NULL,
  
  -- Tipo de factura (según AEAT)
  tipo_factura VARCHAR(2) NOT NULL DEFAULT 'F1', 
  -- F1: Factura, F2: Simplificada, R1-R5: Rectificativas
  
  -- Descripción de la operación
  descripcion_operacion TEXT,
  
  -- Datos del destinatario
  nif_destinatario VARCHAR(20),
  nombre_destinatario VARCHAR(255),
  
  -- Importes
  base_imponible DECIMAL(12,2) NOT NULL,
  cuota_iva DECIMAL(12,2) NOT NULL,
  tipo_iva DECIMAL(5,2) NOT NULL,
  total_factura DECIMAL(12,2) NOT NULL,
  
  -- Retenciones (si aplica)
  base_retencion DECIMAL(12,2) DEFAULT 0,
  tipo_retencion DECIMAL(5,2) DEFAULT 0,
  cuota_retencion DECIMAL(12,2) DEFAULT 0,
  
  -- HASH y encadenamiento (OBLIGATORIO Verifactu)
  hash_factura VARCHAR(64) NOT NULL, -- SHA-256
  hash_anterior VARCHAR(64), -- Hash de la factura anterior (encadenamiento)
  huella_completa TEXT NOT NULL, -- Datos completos que generan el hash
  
  -- Código QR (OBLIGATORIO Verifactu)
  codigo_qr TEXT NOT NULL, -- URL con parámetros para verificación
  qr_generado_at TIMESTAMP WITH TIME ZONE,
  
  -- Estado de envío a AEAT
  estado_envio VARCHAR(20) DEFAULT 'pendiente',
  -- pendiente, enviado, aceptado, rechazado, error
  
  fecha_envio TIMESTAMP WITH TIME ZONE,
  fecha_respuesta TIMESTAMP WITH TIME ZONE,
  codigo_respuesta_aeat VARCHAR(20),
  mensaje_respuesta_aeat TEXT,
  
  -- CSV (Código Seguro de Verificación) de la AEAT
  csv_aeat VARCHAR(50),
  
  -- Auditoría
  ip_generacion VARCHAR(45),
  usuario_generacion UUID,
  
  -- Metadatos
  created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP
);

-- ============================================
-- 3. LIBRO REGISTRO DE IVA
-- ============================================

-- Libro registro de facturas emitidas
CREATE TABLE IF NOT EXISTS libro_iva_emitidas (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  factura_id UUID REFERENCES facturas(id) ON DELETE CASCADE,
  registro_verifactu_id UUID REFERENCES registro_verifactu(id),
  
  -- Período fiscal
  ejercicio INTEGER NOT NULL,
  periodo VARCHAR(2) NOT NULL, -- '01' a '12' o '1T' a '4T'
  
  -- Datos de la factura
  fecha_expedicion DATE NOT NULL,
  fecha_operacion DATE,
  numero_factura VARCHAR(50) NOT NULL,
  serie VARCHAR(10),
  
  -- Contraparte
  nif_destinatario VARCHAR(20),
  nombre_destinatario VARCHAR(255),
  pais_destinatario VARCHAR(2) DEFAULT 'ES',
  
  -- Tipo de operación
  clave_regimen_iva VARCHAR(2) DEFAULT '01', -- Régimen general
  tipo_operacion VARCHAR(50) DEFAULT 'nacional',
  
  -- Desglose IVA
  base_imponible_21 DECIMAL(12,2) DEFAULT 0,
  cuota_iva_21 DECIMAL(12,2) DEFAULT 0,
  base_imponible_10 DECIMAL(12,2) DEFAULT 0,
  cuota_iva_10 DECIMAL(12,2) DEFAULT 0,
  base_imponible_4 DECIMAL(12,2) DEFAULT 0,
  cuota_iva_4 DECIMAL(12,2) DEFAULT 0,
  base_exenta DECIMAL(12,2) DEFAULT 0,
  
  -- Totales
  total_base DECIMAL(12,2) NOT NULL,
  total_cuota DECIMAL(12,2) NOT NULL,
  total_factura DECIMAL(12,2) NOT NULL,
  
  -- Rectificaciones
  es_rectificativa BOOLEAN DEFAULT false,
  factura_rectificada_id UUID,
  motivo_rectificacion TEXT,
  
  -- Estado
  estado VARCHAR(20) DEFAULT 'registrada',
  
  created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP
);

-- Libro registro de facturas recibidas (gastos/proveedores)
CREATE TABLE IF NOT EXISTS libro_iva_recibidas (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  
  -- Período fiscal
  ejercicio INTEGER NOT NULL,
  periodo VARCHAR(2) NOT NULL,
  
  -- Datos de la factura del proveedor
  fecha_expedicion DATE NOT NULL,
  fecha_recepcion DATE NOT NULL,
  fecha_contabilizacion DATE,
  numero_factura VARCHAR(50) NOT NULL,
  
  -- Proveedor
  nif_proveedor VARCHAR(20) NOT NULL,
  nombre_proveedor VARCHAR(255) NOT NULL,
  pais_proveedor VARCHAR(2) DEFAULT 'ES',
  
  -- Tipo de operación
  clave_regimen_iva VARCHAR(2) DEFAULT '01',
  tipo_operacion VARCHAR(50) DEFAULT 'nacional',
  
  -- Desglose IVA soportado
  base_imponible DECIMAL(12,2) NOT NULL,
  tipo_iva DECIMAL(5,2) NOT NULL,
  cuota_iva_soportado DECIMAL(12,2) NOT NULL,
  
  -- IVA deducible
  cuota_deducible DECIMAL(12,2) NOT NULL,
  porcentaje_deduccion DECIMAL(5,2) DEFAULT 100.00,
  
  -- Retenciones practicadas
  retencion_irpf DECIMAL(12,2) DEFAULT 0,
  
  -- Total
  total_factura DECIMAL(12,2) NOT NULL,
  
  -- Archivo adjunto
  documento_url TEXT,
  
  -- Estado
  estado VARCHAR(20) DEFAULT 'registrada',
  
  created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP
);

-- ============================================
-- 4. ASIENTOS CONTABLES
-- ============================================

CREATE TABLE IF NOT EXISTS plan_cuentas (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  codigo VARCHAR(20) UNIQUE NOT NULL,
  nombre VARCHAR(255) NOT NULL,
  tipo VARCHAR(50) NOT NULL, -- activo, pasivo, patrimonio, ingreso, gasto
  naturaleza VARCHAR(10) NOT NULL, -- deudora, acreedora
  nivel INTEGER NOT NULL, -- 1=grupo, 2=subgrupo, 3=cuenta, 4=subcuenta
  cuenta_padre_id UUID REFERENCES plan_cuentas(id),
  descripcion TEXT,
  activa BOOLEAN DEFAULT true,
  created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS asientos_contables (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  numero_asiento INTEGER NOT NULL,
  fecha DATE NOT NULL,
  
  -- Período
  ejercicio INTEGER NOT NULL,
  periodo VARCHAR(2) NOT NULL,
  
  -- Concepto
  concepto TEXT NOT NULL,
  
  -- Documento origen
  tipo_documento VARCHAR(50), -- factura_emitida, factura_recibida, banco, nomina, etc.
  documento_id UUID,
  numero_documento VARCHAR(50),
  
  -- Totales (control)
  total_debe DECIMAL(12,2) NOT NULL,
  total_haber DECIMAL(12,2) NOT NULL,
  
  -- Estado
  estado VARCHAR(20) DEFAULT 'borrador', -- borrador, validado, contabilizado
  
  -- Auditoría
  usuario_id UUID,
  validado_por UUID,
  fecha_validacion TIMESTAMP WITH TIME ZONE,
  
  created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP,
  
  -- Constraint: debe = haber
  CONSTRAINT asiento_cuadrado CHECK (total_debe = total_haber)
);

CREATE TABLE IF NOT EXISTS lineas_asiento (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  asiento_id UUID REFERENCES asientos_contables(id) ON DELETE CASCADE,
  
  -- Cuenta
  cuenta_id UUID REFERENCES plan_cuentas(id),
  codigo_cuenta VARCHAR(20) NOT NULL,
  
  -- Importes
  debe DECIMAL(12,2) DEFAULT 0,
  haber DECIMAL(12,2) DEFAULT 0,
  
  -- Detalle
  concepto TEXT,
  
  -- Tercero (cliente/proveedor)
  tercero_tipo VARCHAR(20), -- cliente, proveedor
  tercero_id UUID,
  tercero_nombre VARCHAR(255),
  
  -- Orden
  orden INTEGER DEFAULT 0,
  
  created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP
);

-- ============================================
-- 5. MOVIMIENTOS BANCARIOS
-- ============================================

CREATE TABLE IF NOT EXISTS cuentas_bancarias (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  nombre VARCHAR(100) NOT NULL,
  banco VARCHAR(100),
  iban VARCHAR(34) NOT NULL,
  bic_swift VARCHAR(11),
  cuenta_contable_id UUID REFERENCES plan_cuentas(id),
  saldo_inicial DECIMAL(12,2) DEFAULT 0,
  saldo_actual DECIMAL(12,2) DEFAULT 0,
  activa BOOLEAN DEFAULT true,
  created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS movimientos_bancarios (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  cuenta_bancaria_id UUID REFERENCES cuentas_bancarias(id),
  
  -- Datos del movimiento
  fecha_operacion DATE NOT NULL,
  fecha_valor DATE,
  concepto TEXT NOT NULL,
  
  -- Importes
  importe DECIMAL(12,2) NOT NULL,
  tipo VARCHAR(10) NOT NULL, -- ingreso, gasto
  saldo_posterior DECIMAL(12,2),
  
  -- Conciliación
  conciliado BOOLEAN DEFAULT false,
  factura_id UUID REFERENCES facturas(id),
  asiento_id UUID REFERENCES asientos_contables(id),
  
  -- Categorización
  categoria VARCHAR(100),
  
  created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP
);

-- ============================================
-- 6. IMPUESTOS Y DECLARACIONES
-- ============================================

CREATE TABLE IF NOT EXISTS declaraciones_fiscales (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  
  -- Tipo de declaración
  modelo VARCHAR(10) NOT NULL, -- 303, 111, 115, 130, 200, etc.
  ejercicio INTEGER NOT NULL,
  periodo VARCHAR(10) NOT NULL, -- 1T, 2T, 3T, 4T, 01-12, anual
  
  -- Estado
  estado VARCHAR(20) DEFAULT 'borrador',
  -- borrador, calculada, presentada, pagada
  
  -- Importes calculados
  base_imponible DECIMAL(12,2) DEFAULT 0,
  cuota_devengada DECIMAL(12,2) DEFAULT 0,
  cuota_deducible DECIMAL(12,2) DEFAULT 0,
  resultado DECIMAL(12,2) DEFAULT 0, -- a pagar (+) o a devolver (-)
  
  -- Compensaciones
  compensacion_periodos_anteriores DECIMAL(12,2) DEFAULT 0,
  resultado_final DECIMAL(12,2) DEFAULT 0,
  
  -- Presentación
  fecha_limite DATE,
  fecha_presentacion TIMESTAMP WITH TIME ZONE,
  numero_justificante VARCHAR(50),
  
  -- Pago
  fecha_pago DATE,
  forma_pago VARCHAR(50),
  cuenta_bancaria_id UUID REFERENCES cuentas_bancarias(id),
  
  -- Documento
  documento_url TEXT,
  
  created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP
);

-- ============================================
-- 7. ÍNDICES
-- ============================================

CREATE INDEX IF NOT EXISTS idx_registro_verifactu_factura ON registro_verifactu(factura_id);
CREATE INDEX IF NOT EXISTS idx_registro_verifactu_estado ON registro_verifactu(estado_envio);
CREATE INDEX IF NOT EXISTS idx_registro_verifactu_fecha ON registro_verifactu(fecha_expedicion);
CREATE INDEX IF NOT EXISTS idx_registro_verifactu_hash ON registro_verifactu(hash_factura);

CREATE INDEX IF NOT EXISTS idx_libro_emitidas_ejercicio ON libro_iva_emitidas(ejercicio, periodo);
CREATE INDEX IF NOT EXISTS idx_libro_emitidas_fecha ON libro_iva_emitidas(fecha_expedicion);
CREATE INDEX IF NOT EXISTS idx_libro_recibidas_ejercicio ON libro_iva_recibidas(ejercicio, periodo);
CREATE INDEX IF NOT EXISTS idx_libro_recibidas_fecha ON libro_iva_recibidas(fecha_expedicion);

CREATE INDEX IF NOT EXISTS idx_asientos_fecha ON asientos_contables(fecha);
CREATE INDEX IF NOT EXISTS idx_asientos_ejercicio ON asientos_contables(ejercicio, periodo);
CREATE INDEX IF NOT EXISTS idx_lineas_asiento_cuenta ON lineas_asiento(cuenta_id);

CREATE INDEX IF NOT EXISTS idx_movimientos_fecha ON movimientos_bancarios(fecha_operacion);
CREATE INDEX IF NOT EXISTS idx_movimientos_conciliado ON movimientos_bancarios(conciliado);

-- ============================================
-- 8. FUNCIONES AUXILIARES
-- ============================================

-- Función para generar hash SHA-256 de factura (Verifactu)
CREATE OR REPLACE FUNCTION generar_hash_factura(
  p_nif_emisor VARCHAR,
  p_numero_factura VARCHAR,
  p_fecha_expedicion DATE,
  p_total DECIMAL,
  p_hash_anterior VARCHAR DEFAULT NULL
) RETURNS VARCHAR AS $$
DECLARE
  v_cadena TEXT;
  v_hash VARCHAR(64);
BEGIN
  -- Construir cadena para hash según especificación Verifactu
  v_cadena := COALESCE(p_nif_emisor, '') || '|' ||
              COALESCE(p_numero_factura, '') || '|' ||
              TO_CHAR(p_fecha_expedicion, 'YYYY-MM-DD') || '|' ||
              TO_CHAR(p_total, 'FM999999999.00') || '|' ||
              COALESCE(p_hash_anterior, 'INICIO');
  
  -- Generar SHA-256
  v_hash := encode(sha256(v_cadena::bytea), 'hex');
  
  RETURN v_hash;
END;
$$ LANGUAGE plpgsql;

-- Función para generar URL de código QR Verifactu
CREATE OR REPLACE FUNCTION generar_url_qr_verifactu(
  p_nif_emisor VARCHAR,
  p_numero_factura VARCHAR,
  p_fecha DATE,
  p_total DECIMAL,
  p_hash VARCHAR
) RETURNS TEXT AS $$
BEGIN
  -- URL de verificación de la AEAT (formato oficial)
  RETURN 'https://www2.agenciatributaria.gob.es/wlpl/TIKE-CONT/ValidarQR?' ||
         'nif=' || p_nif_emisor ||
         '&numserie=' || urlencode(p_numero_factura) ||
         '&fecha=' || TO_CHAR(p_fecha, 'DD-MM-YYYY') ||
         '&importe=' || TO_CHAR(p_total, 'FM999999999.00') ||
         '&huella=' || LEFT(p_hash, 8);
END;
$$ LANGUAGE plpgsql;

-- Función auxiliar para urlencode
CREATE OR REPLACE FUNCTION urlencode(p_text TEXT) RETURNS TEXT AS $$
BEGIN
  RETURN replace(replace(replace(p_text, ' ', '%20'), '/', '%2F'), '-', '%2D');
END;
$$ LANGUAGE plpgsql;

-- Función para obtener el último hash (encadenamiento)
CREATE OR REPLACE FUNCTION obtener_ultimo_hash_verifactu(p_nif_emisor VARCHAR)
RETURNS VARCHAR AS $$
DECLARE
  v_hash VARCHAR(64);
BEGIN
  SELECT hash_factura INTO v_hash
  FROM registro_verifactu
  WHERE nif_emisor = p_nif_emisor
  ORDER BY created_at DESC
  LIMIT 1;
  
  RETURN v_hash;
END;
$$ LANGUAGE plpgsql;

-- Función para calcular IVA del período
CREATE OR REPLACE FUNCTION calcular_iva_periodo(
  p_ejercicio INTEGER,
  p_periodo VARCHAR
) RETURNS TABLE(
  iva_repercutido DECIMAL,
  iva_soportado DECIMAL,
  resultado DECIMAL
) AS $$
BEGIN
  RETURN QUERY
  SELECT 
    COALESCE(SUM(total_cuota), 0) as iva_repercutido,
    COALESCE((SELECT SUM(cuota_deducible) FROM libro_iva_recibidas 
              WHERE ejercicio = p_ejercicio AND periodo = p_periodo), 0) as iva_soportado,
    COALESCE(SUM(total_cuota), 0) - 
    COALESCE((SELECT SUM(cuota_deducible) FROM libro_iva_recibidas 
              WHERE ejercicio = p_ejercicio AND periodo = p_periodo), 0) as resultado
  FROM libro_iva_emitidas
  WHERE ejercicio = p_ejercicio AND periodo = p_periodo;
END;
$$ LANGUAGE plpgsql;

-- ============================================
-- 9. TRIGGERS
-- ============================================

-- Trigger para actualizar hash encadenado automáticamente
CREATE OR REPLACE FUNCTION trigger_actualizar_hash_verifactu()
RETURNS TRIGGER AS $$
BEGIN
  IF NEW.hash_anterior IS NULL THEN
    NEW.hash_anterior := obtener_ultimo_hash_verifactu(NEW.nif_emisor);
  END IF;
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

DROP TRIGGER IF EXISTS trg_hash_verifactu ON registro_verifactu;
CREATE TRIGGER trg_hash_verifactu
  BEFORE INSERT ON registro_verifactu
  FOR EACH ROW
  EXECUTE FUNCTION trigger_actualizar_hash_verifactu();

-- ============================================
-- 10. DATOS INICIALES - PLAN DE CUENTAS (PGC)
-- ============================================

INSERT INTO plan_cuentas (codigo, nombre, tipo, naturaleza, nivel) VALUES
-- Grupo 1: Financiación básica
('1', 'FINANCIACIÓN BÁSICA', 'pasivo', 'acreedora', 1),
('10', 'Capital', 'patrimonio', 'acreedora', 2),
('100', 'Capital social', 'patrimonio', 'acreedora', 3),
('11', 'Reservas', 'patrimonio', 'acreedora', 2),
('113', 'Reservas voluntarias', 'patrimonio', 'acreedora', 3),
('12', 'Resultados pendientes de aplicación', 'patrimonio', 'acreedora', 2),
('129', 'Resultado del ejercicio', 'patrimonio', 'acreedora', 3),

-- Grupo 2: Activo no corriente
('2', 'ACTIVO NO CORRIENTE', 'activo', 'deudora', 1),
('21', 'Inmovilizaciones intangibles', 'activo', 'deudora', 2),
('22', 'Inmovilizaciones materiales', 'activo', 'deudora', 2),
('220', 'Terrenos y bienes naturales', 'activo', 'deudora', 3),
('221', 'Construcciones', 'activo', 'deudora', 3),
('226', 'Mobiliario', 'activo', 'deudora', 3),
('227', 'Equipos proceso información', 'activo', 'deudora', 3),
('228', 'Elementos de transporte', 'activo', 'deudora', 3),

-- Grupo 3: Existencias
('3', 'EXISTENCIAS', 'activo', 'deudora', 1),
('30', 'Comerciales', 'activo', 'deudora', 2),
('300', 'Mercaderías', 'activo', 'deudora', 3),

-- Grupo 4: Acreedores y deudores
('4', 'ACREEDORES Y DEUDORES', 'activo', 'deudora', 1),
('40', 'Proveedores', 'pasivo', 'acreedora', 2),
('400', 'Proveedores', 'pasivo', 'acreedora', 3),
('41', 'Acreedores varios', 'pasivo', 'acreedora', 2),
('410', 'Acreedores por prestación de servicios', 'pasivo', 'acreedora', 3),
('43', 'Clientes', 'activo', 'deudora', 2),
('430', 'Clientes', 'activo', 'deudora', 3),
('44', 'Deudores varios', 'activo', 'deudora', 2),
('47', 'Administraciones públicas', 'activo', 'deudora', 2),
('470', 'HP deudora por IVA', 'activo', 'deudora', 3),
('471', 'Organismos SS deudores', 'activo', 'deudora', 3),
('472', 'HP IVA soportado', 'activo', 'deudora', 3),
('473', 'HP retenciones y pagos a cuenta', 'activo', 'deudora', 3),
('475', 'HP acreedora por conceptos fiscales', 'pasivo', 'acreedora', 3),
('476', 'Organismos SS acreedores', 'pasivo', 'acreedora', 3),
('477', 'HP IVA repercutido', 'pasivo', 'acreedora', 3),

-- Grupo 5: Cuentas financieras
('5', 'CUENTAS FINANCIERAS', 'activo', 'deudora', 1),
('52', 'Deudas a corto plazo', 'pasivo', 'acreedora', 2),
('520', 'Deudas a c/p entidades crédito', 'pasivo', 'acreedora', 3),
('57', 'Tesorería', 'activo', 'deudora', 2),
('570', 'Caja', 'activo', 'deudora', 3),
('572', 'Bancos c/c', 'activo', 'deudora', 3),

-- Grupo 6: Compras y gastos
('6', 'COMPRAS Y GASTOS', 'gasto', 'deudora', 1),
('60', 'Compras', 'gasto', 'deudora', 2),
('600', 'Compras de mercaderías', 'gasto', 'deudora', 3),
('62', 'Servicios exteriores', 'gasto', 'deudora', 2),
('621', 'Arrendamientos y cánones', 'gasto', 'deudora', 3),
('622', 'Reparaciones y conservación', 'gasto', 'deudora', 3),
('623', 'Servicios profesionales independientes', 'gasto', 'deudora', 3),
('624', 'Transportes', 'gasto', 'deudora', 3),
('625', 'Primas de seguros', 'gasto', 'deudora', 3),
('626', 'Servicios bancarios', 'gasto', 'deudora', 3),
('627', 'Publicidad y propaganda', 'gasto', 'deudora', 3),
('628', 'Suministros', 'gasto', 'deudora', 3),
('629', 'Otros servicios', 'gasto', 'deudora', 3),
('63', 'Tributos', 'gasto', 'deudora', 2),
('64', 'Gastos de personal', 'gasto', 'deudora', 2),
('640', 'Sueldos y salarios', 'gasto', 'deudora', 3),
('642', 'Seguridad Social cargo empresa', 'gasto', 'deudora', 3),
('68', 'Amortizaciones', 'gasto', 'deudora', 2),

-- Grupo 7: Ventas e ingresos
('7', 'VENTAS E INGRESOS', 'ingreso', 'acreedora', 1),
('70', 'Ventas de mercaderías', 'ingreso', 'acreedora', 2),
('700', 'Ventas de mercaderías', 'ingreso', 'acreedora', 3),
('705', 'Prestación de servicios', 'ingreso', 'acreedora', 3),
('75', 'Otros ingresos de gestión', 'ingreso', 'acreedora', 2),
('759', 'Ingresos por servicios diversos', 'ingreso', 'acreedora', 3),
('76', 'Ingresos financieros', 'ingreso', 'acreedora', 2),
('769', 'Otros ingresos financieros', 'ingreso', 'acreedora', 3)

ON CONFLICT (codigo) DO NOTHING;

-- ============================================
-- 11. RLS POLICIES
-- ============================================

ALTER TABLE configuracion_fiscal ENABLE ROW LEVEL SECURITY;
ALTER TABLE registro_verifactu ENABLE ROW LEVEL SECURITY;
ALTER TABLE libro_iva_emitidas ENABLE ROW LEVEL SECURITY;
ALTER TABLE libro_iva_recibidas ENABLE ROW LEVEL SECURITY;
ALTER TABLE asientos_contables ENABLE ROW LEVEL SECURITY;
ALTER TABLE lineas_asiento ENABLE ROW LEVEL SECURITY;
ALTER TABLE movimientos_bancarios ENABLE ROW LEVEL SECURITY;
ALTER TABLE declaraciones_fiscales ENABLE ROW LEVEL SECURITY;

-- Eliminar políticas existentes antes de crear nuevas
DROP POLICY IF EXISTS "Acceso total autenticados" ON configuracion_fiscal;
DROP POLICY IF EXISTS "Acceso total autenticados" ON registro_verifactu;
DROP POLICY IF EXISTS "Acceso total autenticados" ON libro_iva_emitidas;
DROP POLICY IF EXISTS "Acceso total autenticados" ON libro_iva_recibidas;
DROP POLICY IF EXISTS "Acceso total autenticados" ON asientos_contables;
DROP POLICY IF EXISTS "Acceso total autenticados" ON lineas_asiento;
DROP POLICY IF EXISTS "Acceso total autenticados" ON movimientos_bancarios;
DROP POLICY IF EXISTS "Acceso total autenticados" ON declaraciones_fiscales;

-- Políticas permisivas para usuarios autenticados
CREATE POLICY "Acceso total autenticados" ON configuracion_fiscal FOR ALL USING (true);
CREATE POLICY "Acceso total autenticados" ON registro_verifactu FOR ALL USING (true);
CREATE POLICY "Acceso total autenticados" ON libro_iva_emitidas FOR ALL USING (true);
CREATE POLICY "Acceso total autenticados" ON libro_iva_recibidas FOR ALL USING (true);
CREATE POLICY "Acceso total autenticados" ON asientos_contables FOR ALL USING (true);
CREATE POLICY "Acceso total autenticados" ON lineas_asiento FOR ALL USING (true);
CREATE POLICY "Acceso total autenticados" ON movimientos_bancarios FOR ALL USING (true);
CREATE POLICY "Acceso total autenticados" ON declaraciones_fiscales FOR ALL USING (true);

-- Mensaje de confirmación
DO $$ 
BEGIN
  RAISE NOTICE '✅ Tablas de contabilidad y Verifactu creadas correctamente';
  RAISE NOTICE '📋 Plan de cuentas PGC inicializado';
  RAISE NOTICE '🔐 Funciones de hash y QR Verifactu configuradas';
END $$;
