-- Flota GPS: vehículos, posiciones de las balizas, alertas, ETA por servicio y configuración.
-- Ejecutar una vez en Supabase (SQL Editor).

CREATE TABLE IF NOT EXISTS vehiculos (
  id                 UUID DEFAULT gen_random_uuid() PRIMARY KEY,
  matricula          TEXT NOT NULL UNIQUE,
  alias              TEXT,                    -- p. ej. "Camión grande 1"
  tipo               TEXT,                    -- camión | furgoneta | turismo | remolque...
  marca              TEXT,
  modelo             TEXT,
  conductor_id       UUID,                    -- conductor habitual/actual (usuarios_sistema.id)
  gps_dispositivo_id TEXT UNIQUE,             -- IMEI o id único de la baliza
  activo             BOOLEAN NOT NULL DEFAULT TRUE,
  notas              TEXT,
  creado_en          TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS gps_posiciones (
  id           BIGSERIAL PRIMARY KEY,
  vehiculo_id  UUID NOT NULL REFERENCES vehiculos(id) ON DELETE CASCADE,
  ts           TIMESTAMPTZ NOT NULL,
  lat          DOUBLE PRECISION NOT NULL,
  lng          DOUBLE PRECISION NOT NULL,
  velocidad_kmh REAL,
  rumbo        REAL,
  altitud      REAL,
  precision_m  REAL,
  bateria      REAL,
  encendido    BOOLEAN,
  odometro_m   BIGINT,
  UNIQUE (vehiculo_id, ts)
);
CREATE INDEX IF NOT EXISTS idx_gps_pos_veh_ts ON gps_posiciones (vehiculo_id, ts DESC);

-- Última posición conocida de cada vehículo (para el mapa en vivo)
CREATE TABLE IF NOT EXISTS gps_ultima (
  vehiculo_id   UUID PRIMARY KEY REFERENCES vehiculos(id) ON DELETE CASCADE,
  ts            TIMESTAMPTZ NOT NULL,
  lat           DOUBLE PRECISION NOT NULL,
  lng           DOUBLE PRECISION NOT NULL,
  velocidad_kmh REAL,
  rumbo         REAL,
  encendido     BOOLEAN,
  bateria       REAL,
  actualizado_en TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS gps_alertas (
  id          UUID DEFAULT gen_random_uuid() PRIMARY KEY,
  creado_en   TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  vehiculo_id UUID REFERENCES vehiculos(id) ON DELETE CASCADE,
  albaran_id  UUID,
  tipo        TEXT NOT NULL,   -- retraso | parada_larga | sin_senal | exceso_velocidad | llegada | sin_destino | ia
  severidad   TEXT NOT NULL DEFAULT 'aviso',  -- info | aviso | critica
  mensaje     TEXT NOT NULL,
  datos       JSONB,
  atendida    BOOLEAN NOT NULL DEFAULT FALSE,
  atendida_en TIMESTAMPTZ
);
CREATE INDEX IF NOT EXISTS idx_gps_alertas_estado ON gps_alertas (atendida, creado_en DESC);
CREATE INDEX IF NOT EXISTS idx_gps_alertas_veh ON gps_alertas (vehiculo_id, tipo, creado_en DESC);

-- Seguimiento de cada servicio (albarán) con camión: destino, ETA y llegada
CREATE TABLE IF NOT EXISTS gps_eta (
  albaran_id    UUID PRIMARY KEY,
  vehiculo_id   UUID REFERENCES vehiculos(id) ON DELETE SET NULL,
  dest_lat      DOUBLE PRECISION,
  dest_lng      DOUBLE PRECISION,
  estado        TEXT NOT NULL DEFAULT 'pendiente',  -- pendiente | en_ruta | llegado | sin_destino
  eta           TIMESTAMPTZ,
  distancia_m   INTEGER,
  duracion_s    INTEGER,
  calculado_en  TIMESTAMPTZ,
  llegada_real  TIMESTAMPTZ,
  calc_lat      DOUBLE PRECISION,
  calc_lng      DOUBLE PRECISION
);

CREATE TABLE IF NOT EXISTS gps_resumen_diario (
  vehiculo_id   UUID REFERENCES vehiculos(id) ON DELETE CASCADE,
  dia           DATE NOT NULL,
  km            REAL,
  min_movimiento INTEGER,
  min_parado    INTEGER,
  vel_max_kmh   REAL,
  paradas       INTEGER,
  primera_posicion TIMESTAMPTZ,
  ultima_posicion  TIMESTAMPTZ,
  PRIMARY KEY (vehiculo_id, dia)
);

CREATE TABLE IF NOT EXISTS gps_config (
  clave TEXT PRIMARY KEY,
  valor TEXT NOT NULL
);

ALTER TABLE vehiculos           ENABLE ROW LEVEL SECURITY;
ALTER TABLE gps_posiciones      ENABLE ROW LEVEL SECURITY;
ALTER TABLE gps_ultima          ENABLE ROW LEVEL SECURITY;
ALTER TABLE gps_alertas         ENABLE ROW LEVEL SECURITY;
ALTER TABLE gps_eta             ENABLE ROW LEVEL SECURITY;
ALTER TABLE gps_resumen_diario  ENABLE ROW LEVEL SECURITY;
ALTER TABLE gps_config          ENABLE ROW LEVEL SECURITY;
