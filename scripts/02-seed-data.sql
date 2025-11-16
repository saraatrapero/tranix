-- Datos iniciales para la plataforma de alquiler

-- Insertar categorías de ejemplo (solo si no existen)
INSERT INTO categorias (nombre, descripcion)
SELECT nombre, descripcion
FROM (
  VALUES
    ('Mobiliario', 'Mesas, sillas, sofás y otros muebles para eventos'),
    ('Iluminación', 'Equipos de iluminación profesional y decorativa'),
    ('Sonido', 'Equipos de audio y sonido profesional'),
    ('Decoración', 'Elementos decorativos y ornamentales'),
    ('Catering', 'Equipos y utensilios para servicio de comida'),
    ('Tecnología', 'Equipos audiovisuales y tecnológicos')
) AS v(nombre, descripcion)
WHERE NOT EXISTS (
  SELECT 1 FROM categorias c WHERE c.nombre = v.nombre
);

-- Insertar horarios de operación por defecto (Lunes a Viernes 9:00-18:00)
INSERT INTO horarios_operacion (dia_semana, abierto, hora_inicio, hora_fin)
SELECT dia_semana, abierto, hora_inicio::time, hora_fin::time
FROM (
  VALUES
    (1, true, '09:00', '18:00'), -- Lunes
    (2, true, '09:00', '18:00'), -- Martes
    (3, true, '09:00', '18:00'), -- Miércoles
    (4, true, '09:00', '18:00'), -- Jueves
    (5, true, '09:00', '18:00'), -- Viernes
    (6, true, '09:00', '14:00'), -- Sábado (medio día)
    (0, false, null, null)       -- Domingo cerrado
) AS v(dia_semana, abierto, hora_inicio, hora_fin)
WHERE NOT EXISTS (
  SELECT 1 FROM horarios_operacion h WHERE h.dia_semana = v.dia_semana
);

-- Insertar algunos artículos de ejemplo (solo si no existen)
INSERT INTO articulos (codigo, nombre, descripcion, subtitulo, categoria_id, cantidad_total, precio_dia, tipo_precio)
SELECT
  'MESA-001',
  'Mesa Redonda 150cm',
  'Mesa redonda de madera para 8 personas',
  'Perfecta para eventos y celebraciones',
  c.id,
  10,
  25.00,
  'dia'
FROM categorias c
WHERE c.nombre = 'Mobiliario'
  AND NOT EXISTS (SELECT 1 FROM articulos WHERE codigo = 'MESA-001')
UNION ALL
SELECT
  'SILLA-001',
  'Silla Chiavari Dorada',
  'Silla elegante estilo Chiavari en color dorado',
  'Ideal para bodas y eventos formales',
  c.id,
  50,
  8.00,
  'dia'
FROM categorias c
WHERE c.nombre = 'Mobiliario'
  AND NOT EXISTS (SELECT 1 FROM articulos WHERE codigo = 'SILLA-001')
UNION ALL
SELECT
  'FOCO-001',
  'Foco LED 200W',
  'Foco LED profesional de alta potencia',
  'Iluminación profesional para eventos',
  c.id,
  15,
  35.00,
  'dia'
FROM categorias c
WHERE c.nombre = 'Iluminación'
  AND NOT EXISTS (SELECT 1 FROM articulos WHERE codigo = 'FOCO-001');

-- Crear entidades individuales para los artículos (solo si no existen)
INSERT INTO entidades_articulos (articulo_id, codigo_unico, estado, ubicacion)
SELECT
  a.id,
  'MESA-' || LPAD(gs::text, 3, '0'),
  'disponible',
  'Almacén Principal'
FROM articulos a
CROSS JOIN generate_series(1, 10) AS gs
WHERE a.nombre = 'Mesa Redonda 150cm'
  AND NOT EXISTS (
    SELECT 1 FROM entidades_articulos ea
    WHERE ea.articulo_id = a.id
    AND ea.codigo_unico = 'MESA-' || LPAD(gs::text, 3, '0')
  )
UNION ALL
SELECT
  a.id,
  'SILLA-' || LPAD(gs::text, 3, '0'),
  'disponible',
  'Almacén Principal'
FROM articulos a
CROSS JOIN generate_series(1, 50) AS gs
WHERE a.nombre = 'Silla Chiavari Dorada'
  AND NOT EXISTS (
    SELECT 1 FROM entidades_articulos ea
    WHERE ea.articulo_id = a.id
    AND ea.codigo_unico = 'SILLA-' || LPAD(gs::text, 3, '0')
  )
UNION ALL
SELECT
  a.id,
  'FOCO-' || LPAD(gs::text, 3, '0'),
  'disponible',
  'Almacén Técnico'
FROM articulos a
CROSS JOIN generate_series(1, 15) AS gs
WHERE a.nombre = 'Foco LED 200W'
  AND NOT EXISTS (
    SELECT 1 FROM entidades_articulos ea
    WHERE ea.articulo_id = a.id
    AND ea.codigo_unico = 'FOCO-' || LPAD(gs::text, 3, '0')
  );

-- Insertar un cupón de ejemplo (solo si no existe)
INSERT INTO cupones (codigo, titulo, tipo_descuento, valor_descuento, activo)
SELECT 'BIENVENIDO10', 'Descuento de Bienvenida', 'porcentaje', 10.00, true
WHERE NOT EXISTS (SELECT 1 FROM cupones WHERE codigo = 'BIENVENIDO10');
