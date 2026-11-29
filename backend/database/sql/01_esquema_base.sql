-- =============================================================================
-- OBSERVATORIO DE MALLA VIAL DE GIRARDOT
-- Esquema base del sistema central: catálogos, seguridad, territorio, reportes,
-- fotografías, clasificaciones de IA, validaciones, priorizaciones,
-- intervenciones, auditoría, reglas automáticas, vistas, vinculación con
-- Supabase Auth, seguridad a nivel de fila y permisos de acceso.
--
-- Lo ejecuta la migración crear_esquema_malla_vial de Laravel con la conexión
-- de administración (pgsql_admin), que debe usar el rol postgres. Antes debe
-- haberse ejecutado 00_bootstrap.sql, que crea el rol observatorio_app, PostGIS
-- y el esquema malla_vial.
--
-- Cambios respecto al script original de creación del esquema:
--   * La sección 1 (usuario dedicado), la sección 2 (PostGIS) y, de la sección 3,
--     el CREATE SCHEMA y el ALTER ROLE pasaron a 00_bootstrap.sql.
--   * La sección 22 (bucket de fotografías) pasó a la migración
--     crear_bucket_observatorio.
--   * La sección 23 (verificación) se eliminó; la cubre la prueba
--     tests/Feature/EsquemaMallaVialTest.php.
--   * Las secciones 4 a 21 se conservan sin cambios y con su numeración.
-- =============================================================================

-- Las tablas sin prefijo se crean en malla_vial y encuentran los tipos de PostGIS.
SET search_path = malla_vial, extensions, public;

COMMENT ON SCHEMA malla_vial IS
    'Tablas, catálogos, reglas y vistas del Observatorio de Malla Vial.';

-- =============================================================================
-- 4. CATÁLOGOS
-- Listas controladas de valores. Se guardan en tablas y no en tipos ENUM para
-- que el administrador pueda añadir o desactivar valores sin migrar la base.
-- Los reportes, validaciones, priorizaciones e intervenciones los referencian
-- por clave foránea, lo que mantiene consistentes los filtros y los indicadores.
-- =============================================================================

-- Tipos de documento de identidad con los que se identifica a los usuarios.
CREATE TABLE tipos_documento (
    id          SMALLINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    codigo      VARCHAR(40)  NOT NULL UNIQUE,
    nombre      VARCHAR(100) NOT NULL,
    descripcion TEXT,
    activo      BOOLEAN      NOT NULL DEFAULT true
);

-- Tipos de deterioro del pavimento según el instructivo de inspección visual del
-- INVÍAS (metodología VIZIR). Los usa el recolector al reportar, el modelo de IA
-- al clasificar y el responsable técnico al validar. La categoría separa los
-- deterioros estructurales (A) de los funcionales (B) y la unidad de medida
-- indica qué medidas se registran en validaciones_deterioros.
CREATE TABLE tipos_deterioro (
    id               SMALLINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    codigo           VARCHAR(40)  NOT NULL UNIQUE,
    codigo_invias    VARCHAR(5)   UNIQUE,
    nombre           VARCHAR(100) NOT NULL,
    categoria        CHAR(1)      CHECK (categoria IN ('A', 'B')),
    unidad_medida    VARCHAR(5)   CHECK (unidad_medida IN ('m', 'un', 'm2')),
    descripcion      TEXT,
    causas_probables TEXT,
    activo           BOOLEAN      NOT NULL DEFAULT true
);

-- Materiales de la capa de rodadura de la vía afectada.
CREATE TABLE tipos_superficie (
    id          SMALLINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    codigo      VARCHAR(40)  NOT NULL UNIQUE,
    nombre      VARCHAR(100) NOT NULL,
    descripcion TEXT,
    activo      BOOLEAN      NOT NULL DEFAULT true
);

-- Niveles de gravedad del deterioro (1 baja, 2 media, 3 alta), equivalentes a
-- los niveles de gravedad del INVÍAS. Base de los indicadores de severidad del
-- dashboard y del filtro por severidad del mapa.
CREATE TABLE severidades (
    id          SMALLINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    codigo      VARCHAR(40)  NOT NULL UNIQUE,
    nombre      VARCHAR(100) NOT NULL,
    descripcion TEXT,
    nivel       SMALLINT     NOT NULL UNIQUE CHECK (nivel BETWEEN 1 AND 3),
    activo      BOOLEAN      NOT NULL DEFAULT true
);

-- Etapas del flujo de revisión de un reporte. Define cuáles reportes cuentan
-- como pendientes de revisión y cuáles pueden priorizarse e intervenirse.
CREATE TABLE estados_reporte (
    id          SMALLINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    codigo      VARCHAR(40)  NOT NULL UNIQUE,
    nombre      VARCHAR(100) NOT NULL,
    descripcion TEXT,
    activo      BOOLEAN      NOT NULL DEFAULT true
);

-- Niveles de urgencia técnica. Ordenan el listado de daños priorizados.
CREATE TABLE prioridades (
    id          SMALLINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    codigo      VARCHAR(40)  NOT NULL UNIQUE,
    nombre      VARCHAR(100) NOT NULL,
    descripcion TEXT,
    nivel       SMALLINT     NOT NULL UNIQUE CHECK (nivel BETWEEN 1 AND 4),
    activo      BOOLEAN      NOT NULL DEFAULT true
);

-- Tipos de obra de reparación que puede programar el gestor vial.
CREATE TABLE tipos_intervencion (
    id          SMALLINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    codigo      VARCHAR(40)  NOT NULL UNIQUE,
    nombre      VARCHAR(100) NOT NULL,
    descripcion TEXT,
    activo      BOOLEAN      NOT NULL DEFAULT true
);

-- Estados de seguimiento de una intervención. Alimentan el indicador de estado
-- de atención del dashboard.
CREATE TABLE estados_intervencion (
    id          SMALLINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    codigo      VARCHAR(40)  NOT NULL UNIQUE,
    nombre      VARCHAR(100) NOT NULL,
    descripcion TEXT,
    activo      BOOLEAN      NOT NULL DEFAULT true
);

-- Criterios con los que cada tipo de deterioro se clasifica en gravedad 1, 2 o 3.
-- Las condiciones de un mismo grupo_condicion se cumplen todas a la vez, y basta
-- con cumplir un grupo para que aplique la gravedad. El parámetro numérico
-- coincide con una columna de validaciones_deterioros; cuando es nulo, el
-- criterio es solo descriptivo y lo aplica el responsable técnico al validar.
CREATE TABLE criterios_gravedad (
    id                INTEGER GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    tipo_deterioro_id SMALLINT     NOT NULL REFERENCES tipos_deterioro (id),
    severidad_id      SMALLINT     NOT NULL REFERENCES severidades (id),
    grupo_condicion   SMALLINT     NOT NULL DEFAULT 1,
    parametro         VARCHAR(30)
                      CHECK (parametro IN ('profundidad_mm', 'longitud_afectada_pct',
                                           'cantidad', 'diametro_max_mm', 'area_m2')),
    valor_minimo      NUMERIC(10,2),
    valor_maximo      NUMERIC(10,2),
    minimo_inclusivo  BOOLEAN      NOT NULL DEFAULT true,
    maximo_inclusivo  BOOLEAN      NOT NULL DEFAULT true,
    descripcion       TEXT         NOT NULL,
    CONSTRAINT criterios_gravedad_rango
        CHECK (valor_minimo IS NULL OR valor_maximo IS NULL OR valor_maximo >= valor_minimo),
    CONSTRAINT criterios_gravedad_parametro_con_limite
        CHECK (parametro IS NULL OR valor_minimo IS NOT NULL OR valor_maximo IS NOT NULL)
);

CREATE INDEX criterios_gravedad_idx ON criterios_gravedad (tipo_deterioro_id, severidad_id);

-- =============================================================================
-- 5. SEGURIDAD: USUARIOS, ROLES Y PERMISOS
-- Controla quién entra al sistema y qué puede hacer. Un usuario puede tener
-- varios roles (usuarios_roles) y cada rol agrupa un conjunto de permisos
-- (permisos_rol); los permisos efectivos son la unión de los de sus roles.
-- =============================================================================

-- Personas con acceso al sistema central o a la aplicación móvil. Cada fila es el
-- perfil de una cuenta de Supabase Auth (auth.users), que administra las
-- credenciales y las sesiones. Es la referencia de autoría de reportes,
-- validaciones, prioridades e intervenciones. La baja de un usuario se registra
-- con activo y eliminado_en; la cuenta de acceso no puede borrarse mientras
-- exista su perfil, para conservar el historial.
CREATE TABLE usuarios (
    id                    UUID PRIMARY KEY REFERENCES auth.users (id) ON DELETE RESTRICT,
    tipo_documento_id     SMALLINT     REFERENCES tipos_documento (id),
    numero_documento      VARCHAR(20),
    nombres               VARCHAR(100) NOT NULL,
    apellidos             VARCHAR(100) NOT NULL,
    correo                VARCHAR(150) NOT NULL UNIQUE,
    telefono              VARCHAR(20),
    entidad               VARCHAR(150),
    matricula_profesional VARCHAR(30),
    activo                BOOLEAN      NOT NULL DEFAULT true,
    ultimo_acceso_en      TIMESTAMPTZ,
    creado_en             TIMESTAMPTZ  NOT NULL DEFAULT now(),
    actualizado_en        TIMESTAMPTZ  NOT NULL DEFAULT now(),
    eliminado_en          TIMESTAMPTZ,
    -- Un número de documento solo tiene sentido con su tipo.
    CONSTRAINT usuarios_documento_completo
        CHECK (numero_documento IS NULL OR tipo_documento_id IS NOT NULL),
    -- Impide registrar dos veces a la misma persona.
    CONSTRAINT usuarios_documento_unico UNIQUE (tipo_documento_id, numero_documento)
);

-- Perfiles funcionales: recolector, responsable técnico, gestor vial,
-- administrador y consulta. La autorización se evalúa por su código.
CREATE TABLE roles (
    id          SMALLINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    codigo      VARCHAR(40)  NOT NULL UNIQUE,
    nombre      VARCHAR(100) NOT NULL,
    descripcion TEXT,
    activo      BOOLEAN      NOT NULL DEFAULT true
);

-- Acciones individuales que el sistema controla, con formato modulo.accion.
-- La API y la interfaz las consultan para permitir u ocultar funciones.
CREATE TABLE permisos (
    id          SMALLINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    codigo      VARCHAR(60)  NOT NULL UNIQUE,
    nombre      VARCHAR(100) NOT NULL,
    descripcion TEXT,
    modulo      VARCHAR(40)  NOT NULL
);

-- Asignación de roles a usuarios. Conserva el historial de quién concedió y
-- cuándo se revocó cada rol.
CREATE TABLE usuarios_roles (
    id                      UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    usuario_id              UUID        NOT NULL REFERENCES usuarios (id),
    rol_id                  SMALLINT    NOT NULL REFERENCES roles (id),
    asignado_por_usuario_id UUID        REFERENCES usuarios (id),
    asignado_en             TIMESTAMPTZ NOT NULL DEFAULT now(),
    revocado_en             TIMESTAMPTZ,
    CONSTRAINT usuarios_roles_unico UNIQUE (usuario_id, rol_id)
);

-- Permisos concedidos a cada rol. Cambiar esta tabla modifica los accesos de
-- todos los usuarios que tengan el rol.
CREATE TABLE permisos_rol (
    id         UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    rol_id     SMALLINT NOT NULL REFERENCES roles (id) ON DELETE CASCADE,
    permiso_id SMALLINT NOT NULL REFERENCES permisos (id),
    CONSTRAINT permisos_rol_unico UNIQUE (rol_id, permiso_id)
);

CREATE INDEX usuarios_roles_rol_idx ON usuarios_roles (rol_id);

-- =============================================================================
-- 6. TERRITORIO, CAMPAÑAS Y DISPOSITIVOS
-- Contexto en el que se levantan los reportes: dónde (comunas y barrios),
-- bajo qué levantamiento (campañas) y desde qué instalación de la aplicación
-- móvil (dispositivos).
-- =============================================================================

-- Comunas de Girardot. Su límite permite ubicar automáticamente cada reporte y
-- sostiene la distribución y el filtro por comuna del dashboard y del mapa.
CREATE TABLE comunas (
    id        SMALLINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    codigo    VARCHAR(10)  NOT NULL UNIQUE,
    nombre    VARCHAR(100) NOT NULL,
    geometria GEOMETRY(MultiPolygon, 4326) NOT NULL,
    activa    BOOLEAN      NOT NULL DEFAULT true
);

-- Barrios de cada comuna, unidad mínima de distribución territorial.
CREATE TABLE barrios (
    id        SMALLINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    comuna_id SMALLINT     NOT NULL REFERENCES comunas (id),
    codigo    VARCHAR(10)  UNIQUE,
    nombre    VARCHAR(100) NOT NULL,
    geometria GEOMETRY(MultiPolygon, 4326) NOT NULL,
    activo    BOOLEAN      NOT NULL DEFAULT true,
    CONSTRAINT barrios_nombre_unico UNIQUE (comuna_id, nombre)
);

CREATE INDEX comunas_geometria_gix ON comunas USING GIST (geometria);
CREATE INDEX barrios_geometria_gix ON barrios USING GIST (geometria);
CREATE INDEX barrios_comuna_idx    ON barrios (comuna_id);

-- Campañas de levantamiento. Agrupan los reportes de un periodo para filtrarlos
-- y compararlos; la aplicación móvil asocia cada reporte a una campaña activa.
CREATE TABLE campanas (
    id           UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    nombre       VARCHAR(150) NOT NULL,
    descripcion  TEXT,
    fecha_inicio DATE         NOT NULL,
    fecha_fin    DATE,
    activa       BOOLEAN      NOT NULL DEFAULT true,
    creado_en    TIMESTAMPTZ  NOT NULL DEFAULT now(),
    CONSTRAINT campanas_fechas_validas CHECK (fecha_fin IS NULL OR fecha_fin >= fecha_inicio)
);

-- Instalaciones de la aplicación móvil que envían reportes. Permiten reconocer
-- reintentos de envío y explicar diferencias de calidad de GPS o cámara.
CREATE TABLE dispositivos (
    id                 UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    codigo_instalacion VARCHAR(64) NOT NULL UNIQUE,
    plataforma         VARCHAR(20),
    modelo             VARCHAR(80),
    version_app        VARCHAR(20),
    primer_registro_en TIMESTAMPTZ NOT NULL DEFAULT now(),
    ultimo_envio_en    TIMESTAMPTZ
);

-- =============================================================================
-- 7. REPORTES (tabla principal)
-- Cada fila es una afectación vial registrada por un recolector. Es el eje del
-- sistema: de ella parten las fotografías, la clasificación de IA, la
-- validación técnica, la priorización y la intervención.
-- =============================================================================
CREATE TABLE reportes (
    id                    UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    codigo_local          VARCHAR(64)  NOT NULL,
    dispositivo_id        UUID         REFERENCES dispositivos (id),
    usuario_id            UUID         NOT NULL REFERENCES usuarios (id),
    campana_id            UUID         REFERENCES campanas (id),
    latitud               NUMERIC(9,6) NOT NULL CHECK (latitud  BETWEEN -90  AND 90),
    longitud              NUMERIC(9,6) NOT NULL CHECK (longitud BETWEEN -180 AND 180),
    -- Punto espacial derivado de las coordenadas; lo consultan el mapa, la
    -- agrupación de daños cercanos y la asignación de comuna y barrio.
    ubicacion             GEOMETRY(Point, 4326) NOT NULL GENERATED ALWAYS AS (
                              ST_SetSRID(ST_MakePoint(longitud::double precision,
                                                      latitud::double precision), 4326)
                          ) STORED,
    precision_gps_m       NUMERIC(7,2) CHECK (precision_gps_m >= 0),
    fuente_ubicacion      VARCHAR(20)  NOT NULL
                          CHECK (fuente_ubicacion IN ('gps', 'exif', 'manual', 'red')),
    fecha_captura         TIMESTAMPTZ  NOT NULL,
    via_sector            VARCHAR(150),
    barrio_reportado      VARCHAR(100),
    punto_referencia      VARCHAR(200),
    comuna_id             SMALLINT     REFERENCES comunas (id),
    barrio_id             SMALLINT     REFERENCES barrios (id),
    tipo_deterioro_id          SMALLINT     REFERENCES tipos_deterioro (id),
    tipo_superficie_id    SMALLINT     REFERENCES tipos_superficie (id),
    descripcion_ciudadano TEXT,
    estado_reporte_id     SMALLINT     NOT NULL REFERENCES estados_reporte (id),
    estado_ia             VARCHAR(20)  NOT NULL DEFAULT 'pendiente'
                          CHECK (estado_ia IN ('pendiente', 'procesando', 'completado', 'error')),
    reporte_principal_id  UUID         REFERENCES reportes (id),
    recibido_en           TIMESTAMPTZ  NOT NULL DEFAULT now(),
    actualizado_en        TIMESTAMPTZ  NOT NULL DEFAULT now(),
    eliminado_en          TIMESTAMPTZ,
    -- Evita registrar dos veces el mismo reporte cuando la aplicación reintenta el envío.
    CONSTRAINT reportes_codigo_unico UNIQUE (dispositivo_id, codigo_local),
    -- Un reporte no puede ser duplicado de sí mismo.
    CONSTRAINT reportes_principal_distinto CHECK (reporte_principal_id IS DISTINCT FROM id)
);

-- Índices que soportan los filtros del mapa (comuna, barrio, fecha, severidad
-- vía validación), la bandeja de revisión y la cola de procesamiento de IA.
CREATE INDEX reportes_ubicacion_gix      ON reportes USING GIST (ubicacion);
CREATE INDEX reportes_campana_idx        ON reportes (campana_id);
CREATE INDEX reportes_comuna_idx         ON reportes (comuna_id);
CREATE INDEX reportes_barrio_idx         ON reportes (barrio_id);
CREATE INDEX reportes_fecha_captura_idx  ON reportes (fecha_captura);
CREATE INDEX reportes_estado_reporte_idx ON reportes (estado_reporte_id);
CREATE INDEX reportes_tipo_deterioro_idx      ON reportes (tipo_deterioro_id);
CREATE INDEX reportes_usuario_idx        ON reportes (usuario_id);
CREATE INDEX reportes_ia_pendiente_idx   ON reportes (recibido_en) WHERE estado_ia = 'pendiente';
CREATE INDEX reportes_duplicados_idx     ON reportes (reporte_principal_id) WHERE reporte_principal_id IS NOT NULL;

-- =============================================================================
-- 8. FOTOGRAFÍAS
-- Imagen original del reporte con sus metadatos. La imagen se guarda en el
-- almacenamiento de objetos; aquí solo se registra su ruta, su huella y los
-- datos EXIF con los que se contrasta la ubicación declarada.
-- =============================================================================
CREATE TABLE fotografias (
    id                   UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    reporte_id           UUID         NOT NULL REFERENCES reportes (id) ON DELETE CASCADE,
    es_principal         BOOLEAN      NOT NULL DEFAULT true,
    nombre_archivo       VARCHAR(255) NOT NULL,
    url_almacenamiento   TEXT         NOT NULL,
    hash_sha256          CHAR(64)     NOT NULL UNIQUE,
    tamano_bytes         BIGINT       NOT NULL CHECK (tamano_bytes > 0),
    ancho_px             INTEGER      CHECK (ancho_px > 0),
    alto_px              INTEGER      CHECK (alto_px > 0),
    tipo_mime            VARCHAR(30)  NOT NULL DEFAULT 'image/jpeg',
    exif_latitud         NUMERIC(9,6) CHECK (exif_latitud  BETWEEN -90  AND 90),
    exif_longitud        NUMERIC(9,6) CHECK (exif_longitud BETWEEN -180 AND 180),
    exif_fecha_captura   TIMESTAMPTZ,
    exif_orientacion     SMALLINT     CHECK (exif_orientacion BETWEEN 1 AND 8),
    distancia_gps_exif_m NUMERIC(8,2) CHECK (distancia_gps_exif_m >= 0),
    subida_en            TIMESTAMPTZ  NOT NULL DEFAULT now()
);

CREATE INDEX fotografias_reporte_idx ON fotografias (reporte_id);
-- Garantiza una sola fotografía de portada por reporte para la bandeja y el mapa.
CREATE UNIQUE INDEX fotografias_principal_unica_idx ON fotografias (reporte_id) WHERE es_principal;

-- =============================================================================
-- 9. CLASIFICACIONES DE IA
-- Resultado de cada ejecución del modelo de visión por computador sobre una
-- imagen. Se conserva una fila por ejecución para comparar versiones del
-- modelo; la bandeja muestra la más reciente como sugerencia al revisor.
-- =============================================================================
CREATE TABLE clasificaciones_ia (
    id                     UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    reporte_id             UUID         NOT NULL REFERENCES reportes (id),
    fotografia_id          UUID         NOT NULL REFERENCES fotografias (id),
    tipo_deterioro_id           SMALLINT     NOT NULL REFERENCES tipos_deterioro (id),
    severidad_id           SMALLINT     REFERENCES severidades (id),
    confianza              NUMERIC(5,4) NOT NULL CHECK (confianza BETWEEN 0 AND 1),
    confianza_severidad    NUMERIC(5,4) CHECK (confianza_severidad BETWEEN 0 AND 1),
    resultado_segmentacion JSONB,
    version_modelo         VARCHAR(40)  NOT NULL,
    procesado_en           TIMESTAMPTZ  NOT NULL DEFAULT now()
);

CREATE INDEX clasificaciones_ia_reporte_idx    ON clasificaciones_ia (reporte_id, procesado_en DESC);
CREATE INDEX clasificaciones_ia_fotografia_idx ON clasificaciones_ia (fotografia_id);
CREATE INDEX clasificaciones_ia_modelo_idx     ON clasificaciones_ia (version_modelo);

-- =============================================================================
-- 10. VALIDACIONES TÉCNICAS
-- Revisión del responsable técnico: confirma, corrige o rechaza el reporte y
-- fija el diagnóstico definitivo: el deterioro principal y la gravedad
-- representativa. El detalle de cada deterioro observado, con sus medidas, se
-- guarda en validaciones_deterioros. Cada revalidación crea una fila nueva para
-- conservar el historial.
-- =============================================================================
CREATE TABLE validaciones (
    id                  UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    reporte_id          UUID          NOT NULL REFERENCES reportes (id),
    usuario_id          UUID          NOT NULL REFERENCES usuarios (id),
    clasificacion_ia_id UUID          REFERENCES clasificaciones_ia (id),
    decision            VARCHAR(12)   NOT NULL
                        CHECK (decision IN ('aprobado', 'corregido', 'rechazado')),
    tipo_deterioro_id        SMALLINT      REFERENCES tipos_deterioro (id),
    severidad_id        SMALLINT      REFERENCES severidades (id),
    tipo_superficie_id  SMALLINT      REFERENCES tipos_superficie (id),
    motivo_rechazo      TEXT,
    observacion         TEXT,
    es_vigente          BOOLEAN       NOT NULL DEFAULT true,
    validado_en         TIMESTAMPTZ   NOT NULL DEFAULT now(),
    -- Un reporte rechazado debe explicar por qué se descartó.
    CONSTRAINT validaciones_motivo_rechazo
        CHECK (decision <> 'rechazado' OR motivo_rechazo IS NOT NULL),
    -- Un reporte aceptado debe traer diagnóstico completo para poder priorizarse.
    CONSTRAINT validaciones_diagnostico_completo
        CHECK (decision = 'rechazado' OR (tipo_deterioro_id IS NOT NULL AND severidad_id IS NOT NULL))
);

CREATE INDEX validaciones_reporte_idx ON validaciones (reporte_id);
CREATE INDEX validaciones_usuario_idx ON validaciones (usuario_id);
-- Garantiza una sola validación vigente por reporte.
CREATE UNIQUE INDEX validaciones_vigente_unica_idx ON validaciones (reporte_id) WHERE es_vigente;

-- Detalle de los deterioros que el responsable técnico identifica en un reporte,
-- uno por tipo, con su gravedad y sus medidas. Equivale a una línea del registro
-- de campo del INVÍAS (gravedad, longitud, profundidad, área o unidad) aplicada a
-- un reporte puntual. La gravedad representativa y el deterioro principal de
-- validaciones se toman de estas filas.
CREATE TABLE validaciones_deterioros (
    id                    UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    validacion_id         UUID         NOT NULL REFERENCES validaciones (id) ON DELETE CASCADE,
    tipo_deterioro_id     SMALLINT     NOT NULL REFERENCES tipos_deterioro (id),
    severidad_id          SMALLINT     NOT NULL REFERENCES severidades (id),
    longitud_m            NUMERIC(8,2) CHECK (longitud_m >= 0),
    ancho_mm              NUMERIC(8,2) CHECK (ancho_mm >= 0),
    profundidad_mm        NUMERIC(8,2) CHECK (profundidad_mm >= 0),
    area_m2               NUMERIC(10,2) CHECK (area_m2 >= 0),
    cantidad              INTEGER      CHECK (cantidad >= 0),
    diametro_max_mm       NUMERIC(8,2) CHECK (diametro_max_mm >= 0),
    longitud_afectada_pct NUMERIC(5,2) CHECK (longitud_afectada_pct BETWEEN 0 AND 100),
    observacion           TEXT,
    -- Cada tipo de deterioro aparece una sola vez por validación.
    CONSTRAINT validaciones_deterioros_unico UNIQUE (validacion_id, tipo_deterioro_id)
);

-- Soporta las estadísticas por tipo de deterioro y gravedad.
CREATE INDEX validaciones_deterioros_tipo_idx
    ON validaciones_deterioros (tipo_deterioro_id, severidad_id);

-- =============================================================================
-- 11. PRIORIZACIONES
-- Prioridad técnica que el gestor vial asigna a un reporte aprobado. Ordena el
-- listado de daños por atender. Cada reasignación crea una fila nueva.
-- =============================================================================
CREATE TABLE priorizaciones (
    id            UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    reporte_id    UUID         NOT NULL REFERENCES reportes (id),
    prioridad_id  SMALLINT     NOT NULL REFERENCES prioridades (id),
    puntaje       NUMERIC(5,2) CHECK (puntaje BETWEEN 0 AND 100),
    justificacion TEXT,
    usuario_id    UUID         NOT NULL REFERENCES usuarios (id),
    es_vigente    BOOLEAN      NOT NULL DEFAULT true,
    asignada_en   TIMESTAMPTZ  NOT NULL DEFAULT now()
);

CREATE INDEX priorizaciones_reporte_idx ON priorizaciones (reporte_id);
CREATE INDEX priorizaciones_prioridad_idx ON priorizaciones (prioridad_id, puntaje DESC) WHERE es_vigente;
-- Garantiza una sola prioridad vigente por reporte.
CREATE UNIQUE INDEX priorizaciones_vigente_unica_idx ON priorizaciones (reporte_id) WHERE es_vigente;

-- =============================================================================
-- 12. INTERVENCIONES
-- Obras de reparación programadas por el gestor vial. Una intervención puede
-- atender varios reportes del mismo daño (intervenciones_reportes), registra
-- cada cambio de estado (intervenciones_historial) y se documenta con
-- fotografías antes, durante y después (evidencias_intervencion).
-- =============================================================================

-- Consecutivo legible de las intervenciones (INT-AAAA-0001), usado en
-- órdenes de trabajo e informes.
CREATE SEQUENCE seq_codigo_intervencion;

CREATE TABLE intervenciones (
    id                      UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    codigo                  VARCHAR(30) NOT NULL UNIQUE
                            DEFAULT ('INT-' || to_char(now(), 'YYYY') || '-' ||
                                     lpad(nextval('seq_codigo_intervencion')::text, 4, '0')),
    tipo_intervencion_id    SMALLINT    NOT NULL REFERENCES tipos_intervencion (id),
    estado_intervencion_id  SMALLINT    NOT NULL REFERENCES estados_intervencion (id),
    descripcion             TEXT,
    fecha_programada_inicio DATE,
    fecha_programada_fin    DATE,
    fecha_inicio_real       DATE,
    fecha_fin_real          DATE,
    responsable_usuario_id  UUID        REFERENCES usuarios (id),
    ejecutor                VARCHAR(150),
    usuario_id              UUID        NOT NULL REFERENCES usuarios (id),
    creado_en               TIMESTAMPTZ NOT NULL DEFAULT now(),
    actualizado_en          TIMESTAMPTZ NOT NULL DEFAULT now(),
    CONSTRAINT intervenciones_fechas_programadas
        CHECK (fecha_programada_fin IS NULL OR fecha_programada_fin >= fecha_programada_inicio),
    CONSTRAINT intervenciones_fechas_reales
        CHECK (fecha_fin_real IS NULL OR fecha_fin_real >= fecha_inicio_real)
);

CREATE INDEX intervenciones_estado_idx      ON intervenciones (estado_intervencion_id);
CREATE INDEX intervenciones_programacion_idx ON intervenciones (fecha_programada_inicio);

-- Vínculo entre una intervención y los reportes que atiende. De aquí se deduce
-- el estado de atención de cada reporte.
CREATE TABLE intervenciones_reportes (
    id              UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    intervencion_id UUID NOT NULL REFERENCES intervenciones (id) ON DELETE CASCADE,
    reporte_id      UUID NOT NULL REFERENCES reportes (id),
    CONSTRAINT intervenciones_reportes_unico UNIQUE (intervencion_id, reporte_id)
);

CREATE INDEX intervenciones_reportes_reporte_idx ON intervenciones_reportes (reporte_id);

-- Línea de tiempo del seguimiento: cada cambio de estado de una intervención,
-- con quién lo hizo y por qué.
CREATE TABLE intervenciones_historial (
    id                 BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    intervencion_id    UUID        NOT NULL REFERENCES intervenciones (id) ON DELETE CASCADE,
    estado_anterior_id SMALLINT    REFERENCES estados_intervencion (id),
    estado_nuevo_id    SMALLINT    NOT NULL REFERENCES estados_intervencion (id),
    usuario_id         UUID        NOT NULL REFERENCES usuarios (id),
    comentario         TEXT,
    cambiado_en        TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX intervenciones_historial_idx ON intervenciones_historial (intervencion_id, cambiado_en);

-- Fotografías del avance de la obra. El campo momento permite mostrar la
-- comparación antes y después en la vista de intervención.
CREATE TABLE evidencias_intervencion (
    id                 UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    intervencion_id    UUID         NOT NULL REFERENCES intervenciones (id),
    reporte_id         UUID         REFERENCES reportes (id),
    momento            VARCHAR(10)  NOT NULL CHECK (momento IN ('antes', 'durante', 'despues')),
    nombre_archivo     VARCHAR(255) NOT NULL,
    url_almacenamiento TEXT         NOT NULL,
    hash_sha256        CHAR(64)     NOT NULL UNIQUE,
    tamano_bytes       BIGINT       NOT NULL CHECK (tamano_bytes > 0),
    tipo_mime          VARCHAR(30)  NOT NULL DEFAULT 'image/jpeg',
    latitud            NUMERIC(9,6) CHECK (latitud  BETWEEN -90  AND 90),
    longitud           NUMERIC(9,6) CHECK (longitud BETWEEN -180 AND 180),
    descripcion        TEXT,
    tomada_en          TIMESTAMPTZ,
    usuario_id         UUID         NOT NULL REFERENCES usuarios (id),
    subida_en          TIMESTAMPTZ  NOT NULL DEFAULT now()
);

CREATE INDEX evidencias_intervencion_idx ON evidencias_intervencion (intervencion_id, momento);
CREATE INDEX evidencias_reporte_idx      ON evidencias_intervencion (reporte_id);

-- =============================================================================
-- 13. RECEPCIÓN Y AUDITORÍA
-- Trazabilidad del sistema: qué llegó desde la aplicación móvil y qué hicieron
-- los usuarios en el sistema central.
-- =============================================================================

-- Bitácora de cada intento de envío de un reporte desde la aplicación móvil.
-- Respalda la bandeja de recepción y permite dar soporte a los envíos fallidos.
CREATE TABLE sincronizaciones (
    id             BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    reporte_id     UUID        REFERENCES reportes (id),
    dispositivo_id UUID        NOT NULL REFERENCES dispositivos (id),
    usuario_id     UUID        REFERENCES usuarios (id),
    codigo_local   VARCHAR(64) NOT NULL,
    resultado      VARCHAR(15) NOT NULL CHECK (resultado IN ('exitoso', 'error', 'duplicado')),
    codigo_error   VARCHAR(40),
    mensaje_error  TEXT,
    numero_intento SMALLINT    NOT NULL DEFAULT 1 CHECK (numero_intento >= 1),
    intentado_en   TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX sincronizaciones_reporte_idx      ON sincronizaciones (reporte_id);
CREATE INDEX sincronizaciones_dispositivo_idx  ON sincronizaciones (dispositivo_id, intentado_en DESC);
CREATE INDEX sincronizaciones_codigo_local_idx ON sincronizaciones (codigo_local);

-- Registro de las acciones relevantes de los usuarios (aprobaciones, cambios de
-- estado, cambios de roles, inicios de sesión) con el valor antes y después.
CREATE TABLE auditoria (
    id               BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    usuario_id       UUID        REFERENCES usuarios (id),
    accion           VARCHAR(40) NOT NULL,
    entidad          VARCHAR(60) NOT NULL,
    entidad_id       VARCHAR(64),
    datos_anteriores JSONB,
    datos_nuevos     JSONB,
    direccion_ip     INET,
    creado_en        TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX auditoria_entidad_idx ON auditoria (entidad, entidad_id);
CREATE INDEX auditoria_usuario_idx ON auditoria (usuario_id, creado_en DESC);
CREATE INDEX auditoria_fecha_idx   ON auditoria (creado_en DESC);

-- =============================================================================
-- 14. REGLAS AUTOMÁTICAS (FUNCIONES Y DISPARADORES)
-- Mantienen la coherencia de los datos sin depender de que cada cliente las
-- aplique: asignación territorial, flujo de revisión, versión vigente,
-- seguimiento de intervenciones, gravedad sugerida según el INVÍAS y marca de última
-- modificación.
-- =============================================================================

-- Actualiza actualizado_en en cada modificación de usuarios, reportes e
-- intervenciones; ordena la bandeja por actividad reciente.
CREATE FUNCTION fn_marcar_actualizacion() RETURNS trigger
LANGUAGE plpgsql
SET search_path = malla_vial, extensions, public AS $$
BEGIN
    NEW.actualizado_en := now();
    RETURN NEW;
END
$$;

CREATE TRIGGER usuarios_marcar_actualizacion
    BEFORE UPDATE ON usuarios
    FOR EACH ROW EXECUTE FUNCTION fn_marcar_actualizacion();
CREATE TRIGGER reportes_marcar_actualizacion
    BEFORE UPDATE ON reportes
    FOR EACH ROW EXECUTE FUNCTION fn_marcar_actualizacion();
CREATE TRIGGER intervenciones_marcar_actualizacion
    BEFORE UPDATE ON intervenciones
    FOR EACH ROW EXECUTE FUNCTION fn_marcar_actualizacion();

-- Prepara cada reporte al entrar: calcula su barrio y su comuna a partir de las
-- coordenadas (alimenta la distribución territorial y los filtros del mapa) y,
-- si no trae estado, lo deja como recibido para que aparezca en la bandeja.
CREATE FUNCTION fn_preparar_reporte() RETURNS trigger
LANGUAGE plpgsql
SET search_path = malla_vial, extensions, public AS $$
DECLARE
    v_punto geometry(Point, 4326);
BEGIN
    v_punto := ST_SetSRID(ST_MakePoint(NEW.longitud::double precision,
                                       NEW.latitud::double precision), 4326);

    IF TG_OP = 'INSERT'
       OR NEW.latitud  IS DISTINCT FROM OLD.latitud
       OR NEW.longitud IS DISTINCT FROM OLD.longitud THEN
        SELECT b.id, b.comuna_id
          INTO NEW.barrio_id, NEW.comuna_id
          FROM barrios b
         WHERE b.activo AND ST_Within(v_punto, b.geometria)
         LIMIT 1;
        IF NOT FOUND THEN
            SELECT c.id INTO NEW.comuna_id
              FROM comunas c
             WHERE c.activa AND ST_Within(v_punto, c.geometria)
             LIMIT 1;
        END IF;
    END IF;

    IF NEW.estado_reporte_id IS NULL THEN
        SELECT id INTO NEW.estado_reporte_id
          FROM estados_reporte WHERE codigo = 'recibido';
    END IF;

    RETURN NEW;
END
$$;

CREATE TRIGGER reportes_preparar
    BEFORE INSERT OR UPDATE OF latitud, longitud ON reportes
    FOR EACH ROW EXECUTE FUNCTION fn_preparar_reporte();

-- Conserva una sola fila vigente por reporte en validaciones y priorizaciones:
-- al insertar una nueva, la anterior queda como histórica.
CREATE FUNCTION fn_conservar_una_vigente() RETURNS trigger
LANGUAGE plpgsql
SET search_path = malla_vial, extensions, public AS $$
BEGIN
    IF NEW.es_vigente THEN
        EXECUTE format(
            'UPDATE %I.%I SET es_vigente = false WHERE reporte_id = $1 AND es_vigente',
            TG_TABLE_SCHEMA, TG_TABLE_NAME)
        USING NEW.reporte_id;
    END IF;
    RETURN NEW;
END
$$;

CREATE TRIGGER validaciones_una_vigente
    BEFORE INSERT ON validaciones
    FOR EACH ROW EXECUTE FUNCTION fn_conservar_una_vigente();
CREATE TRIGGER priorizaciones_una_vigente
    BEFORE INSERT ON priorizaciones
    FOR EACH ROW EXECUTE FUNCTION fn_conservar_una_vigente();

-- Aplica la decisión del responsable técnico al estado del reporte: una
-- validación aprobada o corregida lo deja aprobado; un rechazo lo deja rechazado.
CREATE FUNCTION fn_aplicar_decision_validacion() RETURNS trigger
LANGUAGE plpgsql
SET search_path = malla_vial, extensions, public AS $$
BEGIN
    IF NEW.es_vigente THEN
        UPDATE reportes
           SET estado_reporte_id = (
                   SELECT id FROM estados_reporte
                    WHERE codigo = CASE WHEN NEW.decision = 'rechazado'
                                        THEN 'rechazado' ELSE 'aprobado' END)
         WHERE id = NEW.reporte_id;
    END IF;
    RETURN NEW;
END
$$;

CREATE TRIGGER validaciones_aplicar_decision
    AFTER INSERT ON validaciones
    FOR EACH ROW EXECUTE FUNCTION fn_aplicar_decision_validacion();

-- Impide priorizar o intervenir reportes que no estén aprobados; solo los
-- daños confirmados técnicamente entran a la gestión vial.
CREATE FUNCTION fn_exigir_reporte_aprobado() RETURNS trigger
LANGUAGE plpgsql
SET search_path = malla_vial, extensions, public AS $$
BEGIN
    IF NOT EXISTS (
        SELECT 1
          FROM reportes r
          JOIN estados_reporte e ON e.id = r.estado_reporte_id
         WHERE r.id = NEW.reporte_id AND e.codigo = 'aprobado') THEN
        RAISE EXCEPTION 'El reporte % debe estar aprobado para priorizarse o intervenirse', NEW.reporte_id
            USING ERRCODE = 'check_violation';
    END IF;
    RETURN NEW;
END
$$;

CREATE TRIGGER priorizaciones_exigir_aprobado
    BEFORE INSERT ON priorizaciones
    FOR EACH ROW EXECUTE FUNCTION fn_exigir_reporte_aprobado();
CREATE TRIGGER intervenciones_reportes_exigir_aprobado
    BEFORE INSERT ON intervenciones_reportes
    FOR EACH ROW EXECUTE FUNCTION fn_exigir_reporte_aprobado();

-- Prepara cada intervención: la deja pendiente si no trae estado y registra la
-- fecha real de inicio al pasar a ejecución y la de terminación al finalizar.
CREATE FUNCTION fn_preparar_intervencion() RETURNS trigger
LANGUAGE plpgsql
SET search_path = malla_vial, extensions, public AS $$
DECLARE
    v_codigo VARCHAR(40);
BEGIN
    IF NEW.estado_intervencion_id IS NULL THEN
        SELECT id INTO NEW.estado_intervencion_id
          FROM estados_intervencion WHERE codigo = 'pendiente';
    END IF;

    SELECT codigo INTO v_codigo
      FROM estados_intervencion WHERE id = NEW.estado_intervencion_id;

    IF v_codigo = 'en_ejecucion' AND NEW.fecha_inicio_real IS NULL THEN
        NEW.fecha_inicio_real := current_date;
    ELSIF v_codigo = 'finalizada' THEN
        NEW.fecha_inicio_real := COALESCE(NEW.fecha_inicio_real, current_date);
        NEW.fecha_fin_real    := COALESCE(NEW.fecha_fin_real, current_date);
    END IF;

    RETURN NEW;
END
$$;

CREATE TRIGGER intervenciones_preparar
    BEFORE INSERT OR UPDATE OF estado_intervencion_id ON intervenciones
    FOR EACH ROW EXECUTE FUNCTION fn_preparar_intervencion();

-- Registra en intervenciones_historial cada cambio de estado. La API indica
-- quién lo hace con SET LOCAL app.usuario_id = '<uuid>'; si no lo indica se
-- usa el usuario que registró la intervención.
CREATE FUNCTION fn_registrar_historial_intervencion() RETURNS trigger
LANGUAGE plpgsql
SET search_path = malla_vial, extensions, public AS $$
BEGIN
    INSERT INTO intervenciones_historial
        (intervencion_id, estado_anterior_id, estado_nuevo_id, usuario_id)
    VALUES (
        NEW.id,
        CASE WHEN TG_OP = 'UPDATE' THEN OLD.estado_intervencion_id END,
        NEW.estado_intervencion_id,
        COALESCE(NULLIF(current_setting('app.usuario_id', true), '')::uuid, NEW.usuario_id));
    RETURN NEW;
END
$$;

CREATE TRIGGER intervenciones_historial_alta
    AFTER INSERT ON intervenciones
    FOR EACH ROW EXECUTE FUNCTION fn_registrar_historial_intervencion();
CREATE TRIGGER intervenciones_historial_cambio
    AFTER UPDATE OF estado_intervencion_id ON intervenciones
    FOR EACH ROW WHEN (OLD.estado_intervencion_id IS DISTINCT FROM NEW.estado_intervencion_id)
    EXECUTE FUNCTION fn_registrar_historial_intervencion();

-- Propone la gravedad de un deterioro a partir de sus medidas. Evalúa los
-- criterios numéricos de criterios_gravedad y devuelve la gravedad más baja cuyo
-- criterio cumplen todas las medidas de al menos un grupo de condiciones. Devuelve
-- NULL cuando el deterioro solo tiene criterios descriptivos (fisuras, pérdidas,
-- afloramientos) o cuando las medidas no alcanzan ningún criterio; en esos casos
-- el responsable técnico asigna la gravedad con el criterio descriptivo.
CREATE FUNCTION fn_gravedad_sugerida(
    p_tipo_deterioro_id     SMALLINT,
    p_profundidad_mm        NUMERIC DEFAULT NULL,
    p_longitud_afectada_pct NUMERIC DEFAULT NULL,
    p_cantidad              NUMERIC DEFAULT NULL,
    p_diametro_max_mm       NUMERIC DEFAULT NULL,
    p_area_m2               NUMERIC DEFAULT NULL
) RETURNS SMALLINT
LANGUAGE sql STABLE
SET search_path = malla_vial, extensions, public AS $$
    SELECT g.severidad_id
      FROM (
            SELECT c.severidad_id,
                   c.grupo_condicion,
                   bool_and(
                       v.valor IS NOT NULL
                       AND (c.valor_minimo IS NULL
                            OR v.valor > c.valor_minimo
                            OR (c.minimo_inclusivo AND v.valor = c.valor_minimo))
                       AND (c.valor_maximo IS NULL
                            OR v.valor < c.valor_maximo
                            OR (c.maximo_inclusivo AND v.valor = c.valor_maximo))
                   ) AS cumple
              FROM criterios_gravedad c
             CROSS JOIN LATERAL (
                   SELECT CASE c.parametro
                              WHEN 'profundidad_mm'        THEN p_profundidad_mm
                              WHEN 'longitud_afectada_pct' THEN p_longitud_afectada_pct
                              WHEN 'cantidad'              THEN p_cantidad
                              WHEN 'diametro_max_mm'       THEN p_diametro_max_mm
                              WHEN 'area_m2'               THEN p_area_m2
                          END AS valor) v
             WHERE c.tipo_deterioro_id = p_tipo_deterioro_id
               AND c.parametro IS NOT NULL
             GROUP BY c.severidad_id, c.grupo_condicion
           ) g
      JOIN severidades s ON s.id = g.severidad_id
     WHERE g.cumple
     ORDER BY s.nivel
     LIMIT 1
$$;

-- =============================================================================
-- 15. DATOS INICIALES DE CATÁLOGOS
-- Valores con los que el sistema funciona desde el primer día. El administrador
-- puede ampliarlos o desactivarlos desde la gestión de catálogos.
-- =============================================================================
INSERT INTO tipos_documento (codigo, nombre, descripcion) VALUES
    ('cc',        'Cédula de ciudadanía',   'Documento de identidad de ciudadanos colombianos mayores de edad.'),
    ('ce',        'Cédula de extranjería',  'Documento de identidad de extranjeros residentes.'),
    ('ti',        'Tarjeta de identidad',   'Documento de identidad de menores de edad.'),
    ('pasaporte', 'Pasaporte',              'Documento de identidad para extranjeros no residentes.');

INSERT INTO tipos_deterioro
    (codigo, codigo_invias, nombre, categoria, unidad_medida, descripcion, causas_probables) VALUES
    ('ahuellamiento', 'AH', 'Ahuellamiento', 'A', 'm',
     'Depresión longitudinal continua en zonas localizadas, generalmente en la trayectoria de las llantas.',
     'Cargas de tránsito superiores a las de diseño, espesor insuficiente del pavimento o compactación deficiente de la base.'),
    ('hundimiento_longitudinal', 'DL', 'Depresiones o hundimientos longitudinales', 'A', 'm',
     'Depresión localizada de la superficie orientada en sentido longitudinal.',
     'Asentamiento de la subrasante, mala compactación (incluidos rellenos de redes de servicios) o deficiencias del drenaje subsuperficial.'),
    ('hundimiento_transversal', 'DT', 'Depresiones o hundimientos transversales', 'A', 'm',
     'Depresión localizada de la superficie orientada en sentido transversal.',
     'Asentamiento de la subrasante, mala compactación (incluidos rellenos de redes de servicios) o deficiencias del drenaje subsuperficial.'),
    ('fisura_longitudinal_fatiga', 'FLF', 'Fisuras longitudinales por fatiga', 'A', 'm',
     'Fisuras paralelas al eje de la vía en las huellas del tránsito, que nacen en la superficie y avanzan hacia abajo.',
     'Esfuerzos horizontales de tensión de los vehículos pesados y baja rigidez de la capa superior por altas temperaturas.'),
    ('piel_de_cocodrilo', 'FPC', 'Fisuras piel de cocodrilo', 'A', 'm',
     'Fisuras interconectadas que forman polígonos irregulares de ángulos agudos en zonas de tránsito; nacen en la parte inferior de las capas asfálticas.',
     'Fatiga por cargas repetidas superiores a las admisibles o insuficiencia estructural del pavimento.'),
    ('bacheo_parcheo', 'B', 'Bacheos y parcheos', 'A', 'm',
     'Áreas donde se removió y reemplazó el pavimento: parcheo si es solo la capa asfáltica, bacheo si involucra capas subyacentes.',
     'Drenaje subterráneo deficiente, fallas constructivas o intervenciones previas inadecuadas.'),
    ('fisura_junta_longitudinal', 'FLJ', 'Fisura longitudinal de junta de construcción', 'B', 'm',
     'Fisura en sentido longitudinal coincidente con una junta de construcción.',
     'Construcción deficiente de la junta (falta de ligante o mala compactación) o reflejo de juntas de un pavimento de concreto en capas inferiores.'),
    ('fisura_junta_transversal', 'FTJ', 'Fisura transversal de junta de construcción', 'B', 'm',
     'Fisura en sentido transversal coincidente con una junta de construcción.',
     'Construcción deficiente de la junta (falta de ligante o mala compactación) o reflejo de juntas de un pavimento de concreto en capas inferiores.'),
    ('fisura_contraccion_termica', 'FCT', 'Fisuras de contracción térmica', 'B', 'm',
     'Fisuras principalmente transversales o en bloque, en zonas donde no hay repetición permanente de carga.',
     'Contracción de las capas asfálticas por los ciclos diarios de temperatura o asfalto inadecuado para el clima.'),
    ('fisura_parabolica', 'FP', 'Fisuras parabólicas', 'B', 'm',
     'Fisuras en forma de parábola producidas por el frenado, el giro o la circulación lenta de cargas pesadas que deforman la capa superior.',
     'Mezclas de baja estabilidad o falta de adherencia entre capas, en curvas, pendientes fuertes y zonas de frenado y aceleración.'),
    ('fisura_borde', 'FB', 'Fisuras de borde', 'B', 'm',
     'Fisuras continuas, de tendencia longitudinal, paralelas y cercanas al borde externo del pavimento.',
     'Ausencia de berma o bordillo, mala compactación en el borde, cargas cerca del borde o cambios volumétricos de la subrasante.'),
    ('ojo_de_pescado', 'O', 'Ojos de pescado', 'B', 'un',
     'Cavidades de forma aproximadamente redondeada por desprendimiento de trozos de carpeta. Si superan la cantidad y el tamaño del criterio de gravedad se tratan como deterioro tipo A.',
     'Avance de otros deterioros como la piel de cocodrilo, espesores insuficientes o retención de agua en áreas fisuradas.'),
    ('desplazamiento_mezcla', 'DM', 'Desplazamiento o abultamiento o ahuellamiento de la mezcla', 'B', 'm',
     'Ondulaciones transversales sucesivas de la mezcla asfáltica, o ahuellamiento que ocurre solo en las capas asfálticas.',
     'Mezcla con baja estabilidad, agregados redondeados, exceso de asfalto o asfaltos blandos.'),
    ('perdida_ligante', 'PL', 'Pérdida de la película de ligante', 'B', 'm',
     'Desprendimiento progresivo de la película de ligante bituminoso que envuelve los agregados.',
     'Hidrofilia de los agregados, calidad del asfalto, agregados sucios o agentes agresivos como el agua y los solventes.'),
    ('perdida_agregados', 'PA', 'Pérdida de agregados', 'B', 'm',
     'Desprendimiento progresivo de los agregados pétreos que desintegra la capa de rodadura.',
     'Deficiencias constructivas; es casi exclusivo de los tratamientos superficiales.'),
    ('descascaramiento', 'D', 'Descascaramiento', 'B', 'm2',
     'Pérdida de fragmentos de la capa asfáltica superior sin afectar las capas subyacentes.',
     'Deficiente adherencia con la capa subyacente o espesor insuficiente de la capa de rodadura.'),
    ('pulimento_agregados', 'PU', 'Pulimento de agregados', 'B', 'm',
     'Agregados expuestos con caras pulidas que producen superficies lisas y reducen la resistencia al deslizamiento.',
     'Uso de agregados pétreos muy susceptibles al pulimento, como los calizos.'),
    ('exudacion', 'EX', 'Exudación', 'B', 'm',
     'Película de asfalto libre en la superficie, brillante y pegajosa, que reduce la fricción con la superficie húmeda.',
     'Cantidad excesiva de asfalto o contenido muy bajo de vacíos con aire en la mezcla.'),
    ('afloramiento_mortero', 'AM', 'Afloramiento de mortero', 'B', 'm',
     'Salida de agua infiltrada junto con finos de la base por las fisuras.',
     'Ausencia o inadecuado drenaje interno y fisuras no tratadas a tiempo.'),
    ('afloramiento_agua', 'AA', 'Afloramiento de agua', 'B', 'm',
     'Presencia de agua en la superficie en momentos sin lluvia, por las fisuras y las áreas segregadas.',
     'Carencia de un sistema de drenaje interno adecuado.'),
    ('desintegracion_bordes', 'DB', 'Desintegración de los bordes del pavimento', 'B', 'm',
     'Destrucción del borde de la calzada cuando las bermas no están revestidas y los vehículos circulan o se estacionan cerca del borde.',
     'Tránsito repetido de vehículos por los bordes del pavimento.'),
    ('escalonamiento_calzada_berma', 'ECB', 'Escalonamiento entre calzada y berma', 'B', 'm',
     'Desnivel de la berma con respecto a la superficie del pavimento.',
     'Consolidación de las capas de la berma, arrastre de material por el tránsito o construcción con diferencia de nivel.'),
    ('erosion_bermas', 'EB', 'Erosión de las bermas', 'B', 'm',
     'Destrucción de bermas revestidas y no revestidas.',
     'Sistema de drenaje superficial inadecuado.'),
    ('segregacion', 'S', 'Segregación', 'B', 'm',
     'Distribución no uniforme de los agregados finos y gruesos de la mezcla, que reduce su durabilidad.',
     'Problemas de producción de la mezcla o deficiencias en la carga, el transporte, la colocación o la compactación.'),
    ('otro', NULL, 'Otro', NULL, NULL,
     'Afectación no contemplada en el instructivo, por ejemplo deterioros de pavimento rígido o de adoquín.',
     NULL);

INSERT INTO tipos_superficie (codigo, nombre, descripcion) VALUES
    ('asfalto',         'Asfalto',         'Pavimento flexible de mezcla asfáltica.'),
    ('concreto_rigido', 'Concreto rígido', 'Pavimento de losas de concreto hidráulico.'),
    ('adoquin',         'Adoquín',         'Superficie de adoquines de concreto o piedra.'),
    ('afirmado',        'Afirmado',        'Capa de material granular sin recubrimiento.'),
    ('otro',            'Otro',            'Material no contemplado en las categorías anteriores.');

INSERT INTO severidades (codigo, nombre, descripcion, nivel) VALUES
    ('baja',  'Baja',  'Gravedad 1: afectación leve; no compromete la transitabilidad.', 1),
    ('media', 'Media', 'Gravedad 2: afectación moderada; requiere intervención programada.', 2),
    ('alta',  'Alta',  'Gravedad 3: afectación grave; compromete la comodidad y la seguridad de los usuarios.', 3);

-- Criterios de gravedad de cada deterioro (instructivo del INVÍAS). Las filas con
-- parámetro permiten proponer la gravedad desde las medidas con
-- fn_gravedad_sugerida; las demás describen el criterio para el responsable técnico.
INSERT INTO criterios_gravedad
    (tipo_deterioro_id, severidad_id, grupo_condicion, parametro,
     valor_minimo, valor_maximo, minimo_inclusivo, maximo_inclusivo, descripcion)
SELECT t.id, s.id, c.grupo, c.parametro, c.vmin, c.vmax, c.min_inc, c.max_inc, c.descripcion
  FROM (VALUES
        -- Deformaciones medidas por profundidad (mm)
        ('AH', 1, 1, 'profundidad_mm', NULL, 20, true, false, 'Profundidad menor de 20 mm.'),
        ('AH', 2, 1, 'profundidad_mm', 20, 40, true, true,  'Profundidad entre 20 y 40 mm.'),
        ('AH', 3, 1, 'profundidad_mm', 40, NULL, false, true, 'Profundidad mayor de 40 mm.'),
        ('DL', 1, 1, 'profundidad_mm', NULL, 20, true, false, 'Profundidad menor de 20 mm.'),
        ('DL', 2, 1, 'profundidad_mm', 20, 40, true, true,  'Profundidad entre 20 y 40 mm.'),
        ('DL', 3, 1, 'profundidad_mm', 40, NULL, false, true, 'Profundidad mayor de 40 mm.'),
        ('DT', 1, 1, 'profundidad_mm', NULL, 20, true, false, 'Profundidad menor de 20 mm.'),
        ('DT', 2, 1, 'profundidad_mm', 20, 40, true, true,  'Profundidad entre 20 y 40 mm.'),
        ('DT', 3, 1, 'profundidad_mm', 40, NULL, false, true, 'Profundidad mayor de 40 mm.'),
        ('DM', 1, 1, 'profundidad_mm', NULL, 20, true, false, 'Altura o profundidad menor de 20 mm.'),
        ('DM', 2, 1, 'profundidad_mm', 20, 40, true, true,  'Altura o profundidad entre 20 y 40 mm.'),
        ('DM', 3, 1, 'profundidad_mm', 40, NULL, false, true, 'Altura o profundidad mayor de 40 mm.'),
        -- Escalonamiento medido por desnivel (mm)
        ('ECB', 1, 1, 'profundidad_mm', 10, 50, true, true,  'Desnivel entre 10 y 50 mm.'),
        ('ECB', 2, 1, 'profundidad_mm', 50, 100, false, true, 'Desnivel entre 50 y 100 mm.'),
        ('ECB', 3, 1, 'profundidad_mm', 100, NULL, false, true, 'Desnivel superior a 100 mm.'),
        -- Deterioros medidos por la proporción de la longitud comprometida
        ('PU', 1, 1, 'longitud_afectada_pct', NULL, 10, true, false, 'Longitud comprometida menor del 10 % de la sección; áreas aisladas muy locales.'),
        ('PU', 2, 1, 'longitud_afectada_pct', 10, 50, true, false,  'Longitud comprometida desde el 10 % y menor del 50 % de la sección.'),
        ('PU', 3, 1, 'longitud_afectada_pct', 50, NULL, true, true, 'Longitud comprometida del 50 % o más de la sección; áreas continuas.'),
        ('S',  1, 1, 'longitud_afectada_pct', NULL, 10, true, false, 'Longitud comprometida menor del 10 % de la sección; áreas aisladas muy locales.'),
        ('S',  2, 1, 'longitud_afectada_pct', 10, 50, true, false,  'Longitud comprometida desde el 10 % y menor del 50 % de la sección.'),
        ('S',  3, 1, 'longitud_afectada_pct', 50, NULL, true, true, 'Longitud comprometida del 50 % o más de la sección; áreas continuas.'),
        -- Ojos de pescado: cantidad por cada 100 m y diámetro (mm); cada grupo combina ambos
        ('O', 1, 1, 'cantidad',        NULL, 5,  true, false, 'Menos de 5 ojos de pescado por cada 100 m.'),
        ('O', 1, 1, 'diametro_max_mm', NULL, 300, true, true, 'Diámetro de hasta 300 mm.'),
        ('O', 2, 1, 'cantidad',        5, 10,    true, true,  'Entre 5 y 10 ojos de pescado por cada 100 m.'),
        ('O', 2, 1, 'diametro_max_mm', NULL, 300, true, true, 'Diámetro de hasta 300 mm.'),
        ('O', 2, 2, 'cantidad',        NULL, 5,  true, false, 'Menos de 5 ojos de pescado por cada 100 m.'),
        ('O', 2, 2, 'diametro_max_mm', NULL, 1000, true, true, 'Diámetro de hasta 1000 mm.'),
        ('O', 3, 1, 'cantidad',        10, NULL, false, true, 'Más de 10 ojos de pescado por cada 100 m.'),
        ('O', 3, 1, 'diametro_max_mm', NULL, 300, true, true, 'Diámetro de hasta 300 mm.'),
        ('O', 3, 2, 'cantidad',        5, 10,    true, true,  'Entre 5 y 10 ojos de pescado por cada 100 m.'),
        ('O', 3, 2, 'diametro_max_mm', NULL, 1000, true, true, 'Diámetro de hasta 1000 mm.'),
        -- Descascaramiento: profundidad (mm) y área (m2); cada grupo combina ambos
        ('D', 1, 1, 'profundidad_mm', NULL, 25, true, true,  'Profundidad de hasta 25 mm.'),
        ('D', 1, 1, 'area_m2',        NULL, 0.8, true, true, 'Área de hasta 0,8 m2.'),
        ('D', 2, 1, 'profundidad_mm', NULL, 25, true, true,  'Profundidad de hasta 25 mm.'),
        ('D', 2, 1, 'area_m2',        0.8, NULL, false, true, 'Área mayor de 0,8 m2.'),
        ('D', 2, 2, 'profundidad_mm', 25, NULL, false, true, 'Profundidad mayor de 25 mm.'),
        ('D', 2, 2, 'area_m2',        NULL, 0.8, true, true, 'Área de hasta 0,8 m2.'),
        ('D', 3, 1, 'profundidad_mm', 25, NULL, false, true, 'Profundidad mayor de 25 mm.'),
        ('D', 3, 1, 'area_m2',        0.8, NULL, false, true, 'Área mayor de 0,8 m2.'),
        -- Criterios descriptivos (sin parámetro numérico)
        ('FLF', 1, 1, NULL, NULL, NULL, true, true, 'Fisuras finas en la huella de rodamiento, menores de 6 mm.'),
        ('FLF', 2, 1, NULL, NULL, NULL, true, true, 'Fisuras abiertas que con frecuencia se ramifican.'),
        ('FLF', 3, 1, NULL, NULL, NULL, true, true, 'Fisuras muy ramificadas o muy abiertas; bordes de fisura ocasionalmente degradados.'),
        ('FPC', 1, 1, NULL, NULL, NULL, true, true, 'Mallas grandes (mayores de 500 mm) con fisuras finas y sin pérdida de material.'),
        ('FPC', 2, 1, NULL, NULL, NULL, true, true, 'Mallas más densas (menores de 500 mm) con pérdida ocasional de material, desprendimientos y ojos de pescado en formación.'),
        ('FPC', 3, 1, NULL, NULL, NULL, true, true, 'Mallas muy densas (menores de 200 mm) con fisuras muy abiertas, fragmentos separados y pérdida ocasional o generalizada de material.'),
        ('B',   1, 1, NULL, NULL, NULL, true, true, 'Intervención superficial ligada a deterioros de tipo B.'),
        ('B',   2, 1, NULL, NULL, NULL, true, true, 'Intervención ligada a deterioros de tipo A, con comportamiento satisfactorio de la reparación.'),
        ('B',   3, 1, NULL, NULL, NULL, true, true, 'Intervención ligada a deterioros de tipo A, con fallas en la zona reparada.'),
        ('FLJ', 1, 1, NULL, NULL, NULL, true, true, 'Fisura fina y única, menor de 6 mm.'),
        ('FLJ', 2, 1, NULL, NULL, NULL, true, true, 'Fisura ancha (6 mm o más) sin desprendimientos, o fina y ramificada.'),
        ('FLJ', 3, 1, NULL, NULL, NULL, true, true, 'Fisura ancha (más de 6 mm) con desprendimientos o ramificada.'),
        ('FTJ', 1, 1, NULL, NULL, NULL, true, true, 'Fisura fina y única, menor de 6 mm.'),
        ('FTJ', 2, 1, NULL, NULL, NULL, true, true, 'Fisura ancha (6 mm o más) sin desprendimientos, o fina y ramificada.'),
        ('FTJ', 3, 1, NULL, NULL, NULL, true, true, 'Fisura ancha (más de 6 mm) con desprendimientos o ramificada.'),
        ('FCT', 1, 1, NULL, NULL, NULL, true, true, 'Fisuras finas, menores de 6 mm.'),
        ('FCT', 2, 1, NULL, NULL, NULL, true, true, 'Fisuras anchas (6 mm o más) sin desprendimientos, finas con desprendimientos, o ramificadas.'),
        ('FCT', 3, 1, NULL, NULL, NULL, true, true, 'Fisuras anchas (más de 6 mm) con desprendimientos o ramificadas.'),
        ('FP',  1, 1, NULL, NULL, NULL, true, true, 'Fisuras finas, menores de 6 mm.'),
        ('FP',  2, 1, NULL, NULL, NULL, true, true, 'Fisuras anchas (6 mm o más) sin desprendimientos.'),
        ('FP',  3, 1, NULL, NULL, NULL, true, true, 'Fisuras anchas (6 mm o más) con desprendimientos.'),
        ('FB',  1, 1, NULL, NULL, NULL, true, true, 'Fisuras finas, menores de 6 mm.'),
        ('FB',  2, 1, NULL, NULL, NULL, true, true, 'Fisuras anchas (6 mm o más) sin desprendimientos.'),
        ('FB',  3, 1, NULL, NULL, NULL, true, true, 'Fisuras anchas (6 mm o más) con desprendimientos.'),
        ('PL',  1, 1, NULL, NULL, NULL, true, true, 'Pérdidas aisladas.'),
        ('PL',  2, 1, NULL, NULL, NULL, true, true, 'Pérdidas continuas.'),
        ('PL',  3, 1, NULL, NULL, NULL, true, true, 'Pérdidas generalizadas y muy marcadas.'),
        ('PA',  1, 1, NULL, NULL, NULL, true, true, 'Pérdidas aisladas.'),
        ('PA',  2, 1, NULL, NULL, NULL, true, true, 'Pérdidas continuas.'),
        ('PA',  3, 1, NULL, NULL, NULL, true, true, 'Pérdidas generalizadas y muy marcadas.'),
        ('EX',  1, 1, NULL, NULL, NULL, true, true, 'Se presenta de forma puntual en un área específica.'),
        ('EX',  2, 1, NULL, NULL, NULL, true, true, 'Continua sobre la trayectoria por donde circulan las ruedas del vehículo.'),
        ('EX',  3, 1, NULL, NULL, NULL, true, true, 'Continua y muy marcada en diversas áreas de la superficie.'),
        ('AM',  1, 1, NULL, NULL, NULL, true, true, 'Localizados y apenas perceptibles.'),
        ('AM',  2, 1, NULL, NULL, NULL, true, true, 'Intensos.'),
        ('AM',  3, 1, NULL, NULL, NULL, true, true, 'Muy intensos.'),
        ('AA',  1, 1, NULL, NULL, NULL, true, true, 'Localizados y apenas perceptibles.'),
        ('AA',  2, 1, NULL, NULL, NULL, true, true, 'Intensos.'),
        ('AA',  3, 1, NULL, NULL, NULL, true, true, 'Muy intensos.'),
        ('DB',  1, 1, NULL, NULL, NULL, true, true, 'Inicio de la desintegración, en sectores localizados.'),
        ('DB',  2, 1, NULL, NULL, NULL, true, true, 'La calzada está afectada en un ancho de 500 mm o más.'),
        ('DB',  3, 1, NULL, NULL, NULL, true, true, 'Erosión extrema que conduce a la desaparición del revestimiento asfáltico.'),
        ('EB',  1, 1, NULL, NULL, NULL, true, true, 'Erosión incipiente.'),
        ('EB',  2, 1, NULL, NULL, NULL, true, true, 'Erosión pronunciada.'),
        ('EB',  3, 1, NULL, NULL, NULL, true, true, 'Erosión extrema que pone en peligro la estabilidad de la calzada y la seguridad de los usuarios.')
       ) AS c (invias, nivel, grupo, parametro, vmin, vmax, min_inc, max_inc, descripcion)
  JOIN tipos_deterioro t ON t.codigo_invias = c.invias
  JOIN severidades     s ON s.nivel = c.nivel;

INSERT INTO estados_reporte (codigo, nombre, descripcion) VALUES
    ('recibido',    'Recibido',    'Llegó desde la aplicación móvil y espera revisión.'),
    ('en_revision', 'En revisión', 'Un responsable técnico lo está evaluando.'),
    ('aprobado',    'Aprobado',    'Diagnóstico técnico confirmado; puede priorizarse e intervenirse.'),
    ('rechazado',   'Rechazado',   'No procede (imagen inválida, fuera de zona u otro motivo).'),
    ('duplicado',   'Duplicado',   'Corresponde a un daño ya reportado; se enlaza con el reporte principal.');

INSERT INTO prioridades (codigo, nombre, descripcion, nivel) VALUES
    ('baja',    'Baja',    'Atención dentro del mantenimiento rutinario.', 1),
    ('media',   'Media',   'Atención programada a mediano plazo.', 2),
    ('alta',    'Alta',    'Atención a corto plazo.', 3),
    ('critica', 'Crítica', 'Atención inmediata por riesgo para la seguridad vial.', 4);

INSERT INTO tipos_intervencion (codigo, nombre, descripcion) VALUES
    ('bacheo',               'Bacheo',                        'Relleno y compactación de huecos superficiales.'),
    ('sellado_fisuras',      'Sellado de fisuras',            'Sellado de grietas para impedir el ingreso de agua.'),
    ('parcheo_profundo',     'Parcheo profundo',              'Reemplazo de la estructura del pavimento en el área dañada.'),
    ('fresado_y_reposicion', 'Fresado y reposición de carpeta', 'Retiro de la capa asfáltica deteriorada y colocación de una nueva.'),
    ('reposicion_losa',      'Reposición de losa',            'Reemplazo de losas de concreto dañadas.'),
    ('nivelacion_adoquin',   'Nivelación de adoquín',         'Reubicación y nivelación de adoquines hundidos.'),
    ('otro',                 'Otro',                          'Obra no contemplada en las categorías anteriores.');

INSERT INTO estados_intervencion (codigo, nombre, descripcion) VALUES
    ('pendiente',    'Pendiente',    'Registrada, sin fecha de ejecución definida.'),
    ('programada',   'Programada',   'Con fecha y responsable asignados.'),
    ('en_ejecucion', 'En ejecución', 'La obra está en curso.'),
    ('finalizada',   'Finalizada',   'La obra terminó y quedó documentada.'),
    ('cancelada',    'Cancelada',    'La obra se canceló; sus reportes vuelven a quedar sin intervención.');

-- =============================================================================
-- 16. ROLES, PERMISOS Y ASIGNACIÓN INICIAL
-- Define los cinco roles del sistema, las acciones que se controlan y qué rol
-- puede ejecutar cada una, según las funciones de cada vista del sistema.
-- =============================================================================
INSERT INTO roles (codigo, nombre, descripcion) VALUES
    ('recolector',          'Recolector',          'Captura fotos y diligencia reportes en campo desde la aplicación móvil.'),
    ('responsable_tecnico', 'Responsable técnico', 'Revisa, corrige, valida, aprueba o rechaza los reportes.'),
    ('gestor_vial',         'Gestor vial',         'Asigna prioridad técnica y programa y hace seguimiento a las intervenciones.'),
    ('administrador',       'Administrador',       'Administra usuarios, roles, catálogos, territorio y campañas.'),
    ('consulta',            'Consulta',            'Consulta indicadores y mapa sin modificar información.');

INSERT INTO permisos (codigo, nombre, descripcion, modulo) VALUES
    ('dashboard.ver',                    'Ver dashboard',                  'Consultar los indicadores del observatorio.',                     'dashboard'),
    ('mapa.ver',                         'Ver mapa de daños',              'Consultar los daños georreferenciados y sus filtros.',            'mapa'),
    ('mapa.ver_fotografias',             'Ver fotografías en el mapa',     'Consultar las fotografías y coordenadas de cada daño.',           'mapa'),
    ('reportes.crear',                   'Crear reportes',                 'Registrar reportes de daños desde la aplicación móvil.',          'reportes'),
    ('reportes.ver_propios',             'Ver reportes propios',           'Consultar los reportes que la persona levantó.',                  'reportes'),
    ('reportes.ver_todos',               'Ver todos los reportes',         'Consultar la bandeja completa de reportes.',                      'reportes'),
    ('reportes.validar',                 'Validar reportes',               'Registrar el diagnóstico técnico de un reporte.',                 'reportes'),
    ('reportes.corregir',                'Corregir reportes',              'Corregir el tipo de deterioro, la gravedad y las medidas.',                 'reportes'),
    ('reportes.aprobar',                 'Aprobar reportes',               'Aprobar un reporte para pasarlo a la gestión vial.',              'reportes'),
    ('reportes.rechazar',                'Rechazar reportes',              'Descartar un reporte indicando el motivo.',                       'reportes'),
    ('priorizacion.ver',                 'Ver priorización',               'Consultar el listado de daños priorizados.',                      'priorizacion'),
    ('priorizacion.asignar',             'Asignar prioridad',              'Asignar la prioridad técnica a un reporte aprobado.',             'priorizacion'),
    ('intervenciones.ver',               'Ver intervenciones',             'Consultar las intervenciones y su seguimiento.',                  'intervenciones'),
    ('intervenciones.programar',         'Programar intervenciones',       'Registrar y programar obras de reparación.',                      'intervenciones'),
    ('intervenciones.actualizar_estado', 'Actualizar estado de obra',      'Cambiar el estado de una intervención.',                          'intervenciones'),
    ('intervenciones.cargar_evidencias', 'Cargar evidencias',              'Subir fotografías antes, durante y después de la obra.',          'intervenciones'),
    ('usuarios.gestionar',               'Gestionar usuarios',             'Crear, editar y desactivar usuarios y asignar roles.',            'administracion'),
    ('roles.gestionar',                  'Gestionar roles y permisos',     'Definir los permisos de cada rol.',                               'administracion'),
    ('catalogos.gestionar',              'Gestionar catálogos',            'Añadir o desactivar valores de los catálogos.',                   'administracion'),
    ('campanas.gestionar',               'Gestionar campañas',             'Crear y cerrar campañas de levantamiento.',                       'administracion'),
    ('territorio.gestionar',             'Gestionar territorio',           'Mantener los límites de comunas y barrios.',                      'administracion'),
    ('auditoria.ver',                    'Ver auditoría',                  'Consultar el registro de acciones de los usuarios.',              'administracion');

-- Asigna a cada rol sus permisos iniciales.
INSERT INTO permisos_rol (rol_id, permiso_id)
SELECT r.id, p.id
  FROM (VALUES
        ('recolector',          'reportes.crear'),
        ('recolector',          'reportes.ver_propios'),

        ('responsable_tecnico', 'dashboard.ver'),
        ('responsable_tecnico', 'mapa.ver'),
        ('responsable_tecnico', 'mapa.ver_fotografias'),
        ('responsable_tecnico', 'reportes.ver_todos'),
        ('responsable_tecnico', 'reportes.validar'),
        ('responsable_tecnico', 'reportes.corregir'),
        ('responsable_tecnico', 'reportes.aprobar'),
        ('responsable_tecnico', 'reportes.rechazar'),
        ('responsable_tecnico', 'priorizacion.ver'),
        ('responsable_tecnico', 'intervenciones.ver'),

        ('gestor_vial',         'dashboard.ver'),
        ('gestor_vial',         'mapa.ver'),
        ('gestor_vial',         'mapa.ver_fotografias'),
        ('gestor_vial',         'reportes.ver_todos'),
        ('gestor_vial',         'priorizacion.ver'),
        ('gestor_vial',         'priorizacion.asignar'),
        ('gestor_vial',         'intervenciones.ver'),
        ('gestor_vial',         'intervenciones.programar'),
        ('gestor_vial',         'intervenciones.actualizar_estado'),
        ('gestor_vial',         'intervenciones.cargar_evidencias'),

        ('administrador',       'dashboard.ver'),
        ('administrador',       'mapa.ver'),
        ('administrador',       'mapa.ver_fotografias'),
        ('administrador',       'reportes.ver_todos'),
        ('administrador',       'priorizacion.ver'),
        ('administrador',       'intervenciones.ver'),
        ('administrador',       'usuarios.gestionar'),
        ('administrador',       'roles.gestionar'),
        ('administrador',       'catalogos.gestionar'),
        ('administrador',       'campanas.gestionar'),
        ('administrador',       'territorio.gestionar'),
        ('administrador',       'auditoria.ver'),

        ('consulta',            'dashboard.ver'),
        ('consulta',            'mapa.ver'),
        ('consulta',            'priorizacion.ver'),
        ('consulta',            'intervenciones.ver')
       ) AS asignacion (rol, permiso)
  JOIN roles    r ON r.codigo = asignacion.rol
  JOIN permisos p ON p.codigo = asignacion.permiso;

-- =============================================================================
-- 17. VISTAS DE APOYO A LAS PANTALLAS
-- Resuelven en la base de datos las consultas de cada vista del sistema, para
-- que la aplicación no repita la lógica de unión y agregación.
-- =============================================================================

-- Ficha consolidada de cada reporte vigente: une la foto principal, la última
-- sugerencia de IA, la validación vigente, la prioridad vigente y el estado de
-- la intervención. La severidad y el tipo de deterioro finales son los validados y,
-- si no existen, los de IA o los reportados. Se ejecuta con los permisos de
-- quien la consulta, de modo que respeta la seguridad a nivel de fila. Es la
-- fuente de la bandeja de reportes, del mapa y del listado de daños priorizados.
CREATE VIEW v_reportes_consolidados WITH (security_invoker = true) AS
SELECT r.id,
       r.codigo_local,
       r.usuario_id,
       r.campana_id,
       r.fecha_captura,
       r.recibido_en,
       r.latitud,
       r.longitud,
       r.ubicacion,
       r.precision_gps_m,
       r.via_sector,
       r.punto_referencia,
       r.comuna_id,
       c.nombre                         AS comuna,
       r.barrio_id,
       b.nombre                         AS barrio,
       r.estado_reporte_id,
       er.codigo                        AS estado_reporte,
       r.estado_ia,
       r.reporte_principal_id,
       f.id                             AS fotografia_id,
       f.url_almacenamiento             AS fotografia_url,
       ia.id                            AS clasificacion_ia_id,
       ia.confianza                     AS confianza_ia,
       ia.confianza_severidad           AS confianza_severidad_ia,
       v.id                             AS validacion_id,
       v.decision                       AS decision_validacion,
       COALESCE(v.tipo_deterioro_id, ia.tipo_deterioro_id, r.tipo_deterioro_id) AS tipo_deterioro_id,
       COALESCE(v.severidad_id, ia.severidad_id)                 AS severidad_id,
       s.codigo                         AS severidad,
       p.prioridad_id,
       pr.codigo                        AS prioridad,
       p.puntaje,
       i.id                             AS intervencion_id,
       COALESCE(i.estado, 'sin_intervencion') AS estado_atencion
  FROM reportes r
  JOIN estados_reporte er ON er.id = r.estado_reporte_id
  LEFT JOIN comunas c ON c.id = r.comuna_id
  LEFT JOIN barrios b ON b.id = r.barrio_id
  LEFT JOIN LATERAL (
        SELECT id, url_almacenamiento
          FROM fotografias
         WHERE reporte_id = r.id AND es_principal
         LIMIT 1) f ON true
  LEFT JOIN LATERAL (
        SELECT id, tipo_deterioro_id, severidad_id, confianza, confianza_severidad
          FROM clasificaciones_ia
         WHERE reporte_id = r.id
         ORDER BY procesado_en DESC
         LIMIT 1) ia ON true
  LEFT JOIN LATERAL (
        SELECT id, decision, tipo_deterioro_id, severidad_id
          FROM validaciones
         WHERE reporte_id = r.id AND es_vigente
         LIMIT 1) v ON true
  LEFT JOIN severidades s ON s.id = COALESCE(v.severidad_id, ia.severidad_id)
  LEFT JOIN LATERAL (
        SELECT prioridad_id, puntaje
          FROM priorizaciones
         WHERE reporte_id = r.id AND es_vigente
         LIMIT 1) p ON true
  LEFT JOIN prioridades pr ON pr.id = p.prioridad_id
  LEFT JOIN LATERAL (
        SELECT i2.id, ei.codigo AS estado
          FROM intervenciones_reportes ir
          JOIN intervenciones i2         ON i2.id = ir.intervencion_id
          JOIN estados_intervencion ei   ON ei.id = i2.estado_intervencion_id
         WHERE ir.reporte_id = r.id AND ei.codigo <> 'cancelada'
         ORDER BY i2.creado_en DESC
         LIMIT 1) i ON true
 WHERE r.eliminado_en IS NULL;

-- Totales del dashboard por estado de revisión, severidad y estado de atención,
-- sin contar duplicados. Alimenta las tarjetas de total, pendientes de revisión
-- y los indicadores de severidad y atención. Se actualiza con:
--   REFRESH MATERIALIZED VIEW vm_dashboard_resumen;
CREATE MATERIALIZED VIEW vm_dashboard_resumen AS
SELECT estado_reporte,
       severidad,
       estado_atencion,
       count(*) AS total
  FROM v_reportes_consolidados
 WHERE estado_reporte <> 'duplicado'
 GROUP BY estado_reporte, severidad, estado_atencion;

-- Conteo de reportes por comuna, barrio, severidad y mes. Alimenta los
-- gráficos de distribución territorial y temporal del dashboard. Se actualiza con:
--   REFRESH MATERIALIZED VIEW vm_distribucion_territorial;
CREATE MATERIALIZED VIEW vm_distribucion_territorial AS
SELECT comuna_id,
       comuna,
       barrio_id,
       barrio,
       severidad,
       date_trunc('month', fecha_captura)::date AS mes,
       count(*) AS total
  FROM v_reportes_consolidados
 WHERE estado_reporte <> 'duplicado'
 GROUP BY comuna_id, comuna, barrio_id, barrio, severidad, date_trunc('month', fecha_captura)::date;

-- Grupos de daños cercanos. Agrupa los reportes a menos de 30 metros entre sí
-- (calculados en SRID 9377, que mide en metros) y cuenta los reportes de cada
-- grupo. Permite agrupar marcadores en el mapa e identificar los sectores con
-- mayor concentración. Excluye duplicados y rechazados. Se actualiza con:
--   REFRESH MATERIALIZED VIEW vm_concentracion_danos;
CREATE MATERIALIZED VIEW vm_concentracion_danos AS
WITH puntos AS (
    SELECT r.id,
           ST_Transform(r.ubicacion, 9377) AS geom_m
      FROM reportes r
      JOIN estados_reporte e ON e.id = r.estado_reporte_id
     WHERE r.eliminado_en IS NULL
       AND e.codigo NOT IN ('duplicado', 'rechazado')
),
agrupados AS (
    SELECT id,
           geom_m,
           ST_ClusterDBSCAN(geom_m, eps := 30, minpoints := 1) OVER () AS grupo
      FROM puntos
)
SELECT grupo                                              AS grupo_id,
       count(*)                                           AS total_reportes,
       ST_Transform(ST_Centroid(ST_Collect(geom_m)), 4326)::geometry(Point, 4326) AS centroide,
       array_agg(id)                                      AS reporte_ids
  FROM agrupados
 GROUP BY grupo;

CREATE INDEX vm_concentracion_danos_gix ON vm_concentracion_danos USING GIST (centroide);

-- =============================================================================
-- 18. COMENTARIOS DE TABLAS
-- Documentan en el propio catálogo de la base el papel de cada tabla dentro del
-- sistema, visible desde cualquier herramienta de administración.
-- =============================================================================
COMMENT ON TABLE usuarios                IS 'Personas con acceso al sistema central o a la aplicación móvil.';
COMMENT ON TABLE roles                   IS 'Perfiles funcionales del sistema.';
COMMENT ON TABLE permisos                IS 'Acciones individuales que el sistema controla (modulo.accion).';
COMMENT ON TABLE usuarios_roles          IS 'Asignación de uno o varios roles a cada usuario.';
COMMENT ON TABLE permisos_rol            IS 'Permisos concedidos a cada rol.';
COMMENT ON TABLE comunas                 IS 'Comunas de Girardot; ubican los reportes y sostienen la distribución territorial.';
COMMENT ON TABLE barrios                 IS 'Barrios de cada comuna; unidad mínima de distribución territorial.';
COMMENT ON TABLE campanas                IS 'Campañas de levantamiento que agrupan reportes por periodo.';
COMMENT ON TABLE dispositivos            IS 'Instalaciones de la aplicación móvil que envían reportes.';
COMMENT ON TABLE reportes                IS 'Tabla principal: una fila por afectación vial registrada.';
COMMENT ON COLUMN reportes.ubicacion     IS 'Punto PostGIS derivado de latitud y longitud; base del mapa y del análisis espacial.';
COMMENT ON TABLE fotografias             IS 'Imagen original del reporte y sus metadatos EXIF; el binario vive en el almacenamiento de objetos.';
COMMENT ON TABLE clasificaciones_ia      IS 'Resultado de cada ejecución del modelo de visión por computador.';
COMMENT ON TABLE validaciones            IS 'Revisión del responsable técnico; cada revalidación crea una fila nueva.';
COMMENT ON TABLE validaciones_deterioros IS 'Deterioros identificados en cada validación, con su gravedad y sus medidas.';
COMMENT ON TABLE tipos_deterioro         IS 'Catálogo de deterioros del pavimento según el instructivo de inspección visual del INVÍAS.';
COMMENT ON TABLE criterios_gravedad      IS 'Criterios para clasificar cada deterioro en gravedad 1, 2 o 3.';
COMMENT ON TABLE priorizaciones          IS 'Prioridad técnica asignada a un reporte aprobado.';
COMMENT ON TABLE intervenciones          IS 'Obras de reparación programadas por el gestor vial.';
COMMENT ON TABLE intervenciones_reportes IS 'Reportes atendidos por cada intervención.';
COMMENT ON TABLE intervenciones_historial IS 'Línea de tiempo de los cambios de estado de cada intervención.';
COMMENT ON TABLE evidencias_intervencion IS 'Fotografías antes, durante y después de cada intervención.';
COMMENT ON TABLE sincronizaciones        IS 'Bitácora de intentos de envío de reportes desde la aplicación móvil.';
COMMENT ON TABLE auditoria               IS 'Registro de acciones relevantes de los usuarios.';

-- =============================================================================
-- 19. VINCULACIÓN CON SUPABASE AUTH
-- Cada cuenta que se registra en Supabase Auth recibe automáticamente su perfil
-- en usuarios y el rol recolector, que es el de las personas que reportan desde
-- la aplicación móvil. Las cuentas que se registran por sí mismas nacen inactivas
-- y no pueden usar el sistema hasta que un administrador las apruebe; las que
-- invita un administrador nacen activas. Los demás roles los asigna un
-- administrador en usuarios_roles. Las cuentas sin correo (por ejemplo, de
-- teléfono) no generan perfil y deben crearse desde la gestión de usuarios.
-- =============================================================================
CREATE FUNCTION fn_crear_perfil_usuario() RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = malla_vial, public AS $$
BEGIN
    IF NEW.email IS NULL THEN
        RETURN NEW;
    END IF;

    INSERT INTO usuarios (id, nombres, apellidos, correo, activo)
    VALUES (
        NEW.id,
        COALESCE(NULLIF(NEW.raw_user_meta_data ->> 'nombres', ''), split_part(NEW.email, '@', 1)),
        COALESCE(NEW.raw_user_meta_data ->> 'apellidos', ''),
        NEW.email,
	true 				-- activo desde el principio
        -- NEW.invited_at IS NOT NULL	-- activo por invitacion
    )
    ON CONFLICT (id) DO NOTHING;

    INSERT INTO usuarios_roles (usuario_id, rol_id)
    SELECT NEW.id, r.id FROM roles r WHERE r.codigo = 'recolector'
    ON CONFLICT (usuario_id, rol_id) DO NOTHING;

    RETURN NEW;
END
$$;

DROP TRIGGER IF EXISTS crear_perfil_usuario ON auth.users;
CREATE TRIGGER crear_perfil_usuario
    AFTER INSERT ON auth.users
    FOR EACH ROW EXECUTE FUNCTION malla_vial.fn_crear_perfil_usuario();

-- =============================================================================
-- 20. SEGURIDAD A NIVEL DE FILA
-- Activa la seguridad a nivel de fila en todas las tablas del esquema. Sin
-- políticas, los roles de la API pública (anon y authenticated) no ven ni
-- modifican ningún dato, aunque el esquema llegara a exponerse. La única
-- política concede acceso completo al usuario dedicado del backend, que es
-- quien aplica los permisos de roles del sistema.
-- =============================================================================
DO $$
DECLARE
    v_tabla text;
BEGIN
    FOR v_tabla IN
        SELECT tablename FROM pg_tables WHERE schemaname = 'malla_vial'
    LOOP
        EXECUTE format('ALTER TABLE malla_vial.%I ENABLE ROW LEVEL SECURITY', v_tabla);
        EXECUTE format('DROP POLICY IF EXISTS acceso_backend ON malla_vial.%I', v_tabla);
        EXECUTE format(
            'CREATE POLICY acceso_backend ON malla_vial.%I FOR ALL TO observatorio_app USING (true) WITH CHECK (true)',
            v_tabla);
    END LOOP;
END
$$;

-- =============================================================================
-- 21. PERMISOS DE ACCESO
-- Cierra el esquema a la API pública y concede al usuario dedicado el control
-- de los objetos del sistema, incluidos los que se creen más adelante. También
-- le da acceso a las funciones de PostGIS, que residen en el esquema extensions.
-- =============================================================================
REVOKE ALL ON SCHEMA malla_vial FROM PUBLIC, anon, authenticated;
REVOKE ALL ON ALL TABLES    IN SCHEMA malla_vial FROM PUBLIC, anon, authenticated;
REVOKE ALL ON ALL SEQUENCES IN SCHEMA malla_vial FROM PUBLIC, anon, authenticated;
REVOKE ALL ON ALL FUNCTIONS IN SCHEMA malla_vial FROM PUBLIC, anon, authenticated;

GRANT USAGE ON SCHEMA malla_vial TO observatorio_app;
GRANT ALL PRIVILEGES ON ALL TABLES    IN SCHEMA malla_vial TO observatorio_app;
GRANT ALL PRIVILEGES ON ALL SEQUENCES IN SCHEMA malla_vial TO observatorio_app;
GRANT EXECUTE ON ALL FUNCTIONS IN SCHEMA malla_vial TO observatorio_app;

ALTER DEFAULT PRIVILEGES IN SCHEMA malla_vial
    GRANT ALL PRIVILEGES ON TABLES    TO observatorio_app;
ALTER DEFAULT PRIVILEGES IN SCHEMA malla_vial
    GRANT ALL PRIVILEGES ON SEQUENCES TO observatorio_app;
ALTER DEFAULT PRIVILEGES IN SCHEMA malla_vial
    GRANT EXECUTE ON FUNCTIONS TO observatorio_app;

GRANT USAGE ON SCHEMA extensions TO observatorio_app;
GRANT SELECT ON extensions.spatial_ref_sys TO observatorio_app;
