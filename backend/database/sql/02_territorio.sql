-- =============================================================================
-- CARGA DE COMUNAS Y BARRIOS DE GIRARDOT (Observatorio de Malla Vial)
--
-- Carga las 5 comunas de la cabecera municipal y los barrios de cada una.
-- Lo ejecuta el seeder TerritorioSeeder de Laravel (php artisan db:seed
-- --class=TerritorioSeeder), DESPUÉS de la migración del esquema malla_vial.
-- Es idempotente: se puede ejecutar varias veces sin duplicar filas.
--
-- FUENTES (todas consultadas el 7 de noviembre de 2026). En el resto del script
-- se citan con su clave entre corchetes, por ejemplo [F1].
--
--   [F1] Lista de comunas y barrios. Wikipedia en español, artículo «Girardot»,
--        sección División político-administrativa > Comunas (licencia
--        CC BY-SA 4.0). Se leyó la copia de Hispanopedia, revisión 913836,
--        editada el 10 de octubre de 2026:
--          https://es.hispanopedia.com/wiki/Girardot
--        Artículo original: https://es.wikipedia.org/wiki/Girardot
--        Es una fuente secundaria, no un listado oficial. Nombres que da a las
--        comunas: Centro (1), Sur (2), Occidente (3), Norte (4) y Oriente (5).
--        El texto del mismo artículo nombra el barrio Las Quintas y ubica el
--        centro comercial Unicentro entre los barrios Blanco, La Magdalena,
--        San Jorge y Kennedy.
--
--   [F2] Universidad Piloto de Colombia, seccional Girardot (semillero Girardot
--        y la Ciudad Región), ponencias publicadas por ACOFI en 2019: «Modelo de
--        ocupación sostenible del territorio en la ciudad de Girardot», un
--        estudio por comuna. De ellas salen el número de barrios de las comunas
--        2 y 4, la orientación de las comunas y el peso de cada una en el área
--        urbana. De la comuna III solo se leyó el extracto de la búsqueda.
--          Comuna II : https://acofipapers.org/index.php/eiei/article/download/220/215/425
--          Comuna III: https://acofipapers.org/index.php/eiei/article/download/224/219/431
--          Comuna IV : https://acofipapers.org/index.php/eiei/article/download/219/213/423
--          Comuna V  : https://acofipapers.org/index.php/eiei/article/download/222/216/427
--
--   [F3] Prensa y Fiscalía, para barrios que no están en [F1] y para la grafía
--        de Vivisol (notas de 2026 sobre operativos policiales en Girardot; la
--        de la Fiscalía confirma además Santa Isabel y Los Guaduales):
--          Semana       : https://www.semana.com/nacion/articulo/alias-melissa-la-sicaria-que-fue-capturada-en-el-municipio-de-girardot-cundinamarca-tiene-un-listado-de-homicidios/202638/
--          El Colombiano: https://www.elcolombiano.com/colombia/policia-captura-alias-melissa-fierro-sicaria-senalada-en-girardot-DP39141929
--          Infobae      : https://www.infobae.com/colombia/2026/07/23/capturada-alias-melissa-fierro-una-temida-sicaria-de-18-anos-en-girardot-estaria-involucrada-en-cuatro-hechos-delictivos/
--          Fiscalía     : https://www.fiscalia.gov.co/colombia/en/?p=44559
--
--   [F4] Universidad de Manizales (repositorio RIDUM), trabajo de grado sobre el
--        centro comercial Unicentro y la urbanización Corazón de Cundinamarca
--        de Girardot; confirma que esta última existe como barrio:
--          https://ridum.umanizales.edu.co/bitstreams/913d6336-5a28-437a-b6a3-6354e9d1b5f6/download
--
--   [F5] OpenStreetMap, relación 1353143 (límite de la cabecera municipal de
--        Girardot, DIVIPOLA 25307, tomado de OCHA-SIGOT). No trae comunas ni
--        barrios:
--          https://www.openstreetmap.org/relation/1353143
--
-- LIMITACIONES (leer antes de usar):
--   1. Los nombres salen de una fuente secundaria [F1]. No es un listado
--      oficial: estudios de la Universidad Piloto de Colombia (2019) [F2]
--      reportan 13 barrios en la comuna 2 y 41 en la comuna 4, y esta lista
--      trae 16 y 34. Debe contrastarse con el listado de la Secretaría de
--      Planeación de Girardot.
--   2. No se encontró en fuentes abiertas ninguna capa georreferenciada de comunas
--      ni de barrios de Girardot (lo más cercano es el límite municipal [F5]).
--      Como las columnas geometria son NOT NULL, todas las filas se crean con un
--      MULTIPOLYGON vacío. Con geometría vacía el trigger fn_preparar_reporte NO
--      puede asignar comuna ni barrio a los reportes (quedan en NULL) hasta que
--      se carguen los polígonos reales (sección 4).
--   3. Las comunas se nombran por número (Comuna 1 a 5). Las fuentes no coinciden
--      en la orientación: Wikipedia [F1] llama Norte a la 4 y Oriente a la 5,
--      mientras que los estudios de la Universidad Piloto [F2] ubican la IV al
--      noroeste, la V al noroccidente y la III al suroriente.
--   4. Las líneas marcadas con "verificar" son interpretaciones o dudas del texto
--      fuente.
--   5. La lista está incompleta: hay barrios que aparecen en otras fuentes
--      [F1, F3, F4] y no en la lista de comunas (ver sección 2b). No se insertan
--      porque ninguna fuente consultada dice a qué comuna pertenecen.
--
-- =============================================================================

SET search_path = malla_vial, extensions, public;

-- =============================================================================
-- 0. COMPROBACIÓN PREVIA DEL ESQUEMA
-- El script depende de dos restricciones que no puede ver. Si faltan, se detiene
-- con un mensaje claro. El caso más peligroso es que barrios_nombre_unico sea
-- UNIQUE (nombre) sin comuna_id: "La Magdalena" figura en las comunas 1 y 5 y la
-- segunda inserción se omitiría en silencio, dejando 120 barrios en vez de 121.
-- =============================================================================
DO $$
DECLARE
    v_def text;
BEGIN
    IF to_regclass('malla_vial.comunas') IS NULL
       OR to_regclass('malla_vial.barrios') IS NULL THEN
        RAISE EXCEPTION 'Faltan malla_vial.comunas y/o malla_vial.barrios: ejecute primero el script de creación del esquema.';
    END IF;

    -- ON CONFLICT (codigo) exige un índice único sobre comunas.codigo
    -- (sin predicado ni expresiones).
    IF NOT EXISTS (
        SELECT 1
          FROM pg_index i
          JOIN pg_attribute a ON a.attrelid = i.indrelid AND a.attnum = i.indkey[0]
         WHERE i.indrelid = 'malla_vial.comunas'::regclass
           AND i.indisunique
           AND i.indnkeyatts = 1
           AND i.indpred IS NULL
           AND i.indexprs IS NULL
           AND a.attname = 'codigo'
    ) THEN
        RAISE EXCEPTION 'malla_vial.comunas necesita una restricción UNIQUE sobre (codigo).';
    END IF;

    SELECT pg_get_constraintdef(c.oid)
      INTO v_def
      FROM pg_constraint c
     WHERE c.conrelid = 'malla_vial.barrios'::regclass
       AND c.conname = 'barrios_nombre_unico';

    IF v_def IS NULL THEN
        RAISE EXCEPTION 'No existe la restricción barrios_nombre_unico en malla_vial.barrios.';
    ELSIF v_def NOT LIKE '%comuna_id%' THEN
        RAISE EXCEPTION 'barrios_nombre_unico (%) no incluye comuna_id: "La Magdalena" (comunas 1 y 5) se omitiría en silencio.', v_def;
    END IF;
END
$$;

-- =============================================================================
-- 1. COMUNAS
-- Numeración y nombres tomados de [F1]; cantidad y orientación contrastadas con [F2].
-- =============================================================================
INSERT INTO comunas (codigo, nombre, geometria)
SELECT v.codigo, v.nombre, ST_GeomFromText('MULTIPOLYGON EMPTY', 4326)
  FROM (VALUES
        ('C01', 'Comuna 1'),  -- [F1] «Centro (1)»
        ('C02', 'Comuna 2'),  -- [F1] «Sur (2)»
        ('C03', 'Comuna 3'),  -- [F1] «Occidente (3)»
        ('C04', 'Comuna 4'),  -- [F1] «Norte (4)»
        ('C05', 'Comuna 5')   -- [F1] «Oriente (5)»
       ) AS v (codigo, nombre)
ON CONFLICT (codigo) DO NOTHING;

-- =============================================================================
-- 2. BARRIOS
-- Fuente de todos los nombres: [F1], sección Comunas, transcritos tal cual salvo las
-- líneas marcadas con "verificar".
-- La columna codigo queda en NULL: no se conocen códigos oficiales de barrio.
-- =============================================================================
INSERT INTO barrios (comuna_id, nombre, geometria)
SELECT c.id, b.nombre, ST_GeomFromText('MULTIPOLYGON EMPTY', 4326)
  FROM (VALUES
        -- Comuna 1. [F1] «Centro (1)»: 13 barrios.
        ('C01', 'San Miguel'),
        ('C01', 'Centro'),
        ('C01', 'Granada'),
        ('C01', 'Sucre'),
        ('C01', 'Murillo Toro'),
        ('C01', 'Santander'),
        ('C01', 'Bogotá'),
        ('C01', 'Los Almendros'),
        ('C01', 'Blanco'),
        ('C01', 'La Magdalena'),          -- verificar: la fuente también lo lista en la comuna 5
        ('C01', 'Bavaria'),
        ('C01', 'San Antonio'),
        ('C01', 'Miraflores'),

        -- Comuna 2. [F1] «Sur (2)»: 16 barrios; [F2] reporta 13.
        ('C02', 'Puerto Montero'),
        ('C02', 'Puerto Cabrera'),
        ('C02', '10 de Mayo'),
        ('C02', '20 de Julio'),
        ('C02', 'Puerto Monguí'),
        ('C02', 'Urb. Tocarema'),           -- verificar: ¿barrio o urbanización? (ver nota de la comuna 2 abajo)
        ('C02', 'Santa Mónica'),
        ('C02', 'El Divino Niño'),
        ('C02', 'Bocas del Bogotá'),
        ('C02', 'Parques Bocas del Bogotá'), -- verificar: ¿barrio o conjunto? (ver nota abajo)
        ('C02', 'Acacias'),
        ('C02', 'Alto de la Cruz'),
        ('C02', 'Alto del Rosario'),
        ('C02', 'Las Rosas'),
        ('C02', 'El Porvenir'),
        ('C02', 'Portal de Santa Mónica'),  -- verificar: ¿barrio o conjunto? (ver nota abajo)
        -- Nota comuna 2: [F2] cuenta 13 barrios
        -- y aquí hay 16. Hipótesis sin confirmar: las tres líneas marcadas serían
        -- urbanizaciones o conjuntos posteriores y no barrios con polígono propio.

        -- Comuna 3. [F1] «Occidente (3)»: 32 barrios.
        ('C03', 'Arrayanes'),
        ('C03', 'Esperanza'),
        ('C03', 'Quinto Patio'),
        ('C03', 'Buenos Aires'),
        ('C03', 'Parques de Andalucía'),
        ('C03', 'La Colina Campestre'),
        ('C03', 'San Luis'),
        ('C03', 'Santa Helena'),
        ('C03', 'La Colina'),
        ('C03', 'Villa Alexander'),
        ('C03', 'La Arboleda'),
        ('C03', 'Centenario'),
        ('C03', 'Cámbulos'),
        ('C03', 'Las Mercedes'),
        ('C03', 'Gólgota'),
        ('C03', 'Meneses'),
        ('C03', 'Estación'),
        ('C03', 'Gaitán'),
        ('C03', 'El Paraíso'),
        ('C03', 'Villampiss'),
        ('C03', 'El Portal de los Almendros'),
        ('C03', 'Villa Cecilia'),
        ('C03', 'Vivisolo I y II (Santa Paula 1)'), -- verificar ortografía: la prensa [F3] escribe "Vivisol"
        ('C03', 'Santa Isabel'),
        ('C03', 'La Maravilla'),
        ('C03', 'Santa Paula Resort (2)'),
        ('C03', 'Los Mangos'),
        ('C03', 'El Nogal'),
        ('C03', 'Guadalquivir'),
        ('C03', 'Madeiral'),                -- verificar: la fuente trae "Madeiral El Portal de Los Cauchos" sin coma
        ('C03', 'El Portal de los Cauchos'), -- verificar: ver línea anterior
        ('C03', 'Asocomún'),

        -- Comuna 4. [F1] «Norte (4)»: 34 barrios; [F2] reporta 41.
        ('C04', 'Tejares del Norte'),       -- verificar: la fuente dice "Tejares Ddl Norte"
        ('C04', 'Rosa Blanca'),
        ('C04', 'Los Rosales'),
        ('C04', 'Santa Rita'),
        ('C04', 'Alicante'),
        ('C04', 'Los Naranjos'),
        ('C04', 'Altos del Peñón'),
        ('C04', 'Parque Central'),
        ('C04', 'Condominio Montana'),
        ('C04', 'Esperanza Norte'),
        ('C04', 'Madrigal'),
        ('C04', 'El Edén'),
        ('C04', 'Altos del Chicala'),
        ('C04', 'Mi Futuro'),
        ('C04', 'Esmeralda III'),
        ('C04', 'Bosques del Norte'),
        ('C04', 'San Fernando'),
        ('C04', 'Juan Pablo II'),
        ('C04', 'Diamante'),
        ('C04', 'Diamante Popular'),
        ('C04', 'Esmeralda'),
        ('C04', 'Ciudad Montes'),
        ('C04', 'Brisas de Girardot'),
        ('C04', 'Zarzuela'),
        ('C04', 'La Tatiana'),
        ('C04', 'La Cuarenta'),
        ('C04', 'El Refugio'),
        ('C04', 'Balcones II'),
        ('C04', 'Palmeras del Norte'),
        ('C04', 'Alcatraz'),
        ('C04', 'Portachuelo I y II'),      -- verificar: la fuente une este y el siguiente sin coma
        ('C04', 'Volver a Vivir I y II'),   -- verificar: ver línea anterior
        ('C04', 'Bello Horizonte'),
        ('C04', 'Solaris'),

        -- Comuna 5. [F1] «Oriente (5)»: 26 barrios.
        ('C05', 'Salsipuedes'),
        ('C05', 'Santa Fe'),
        ('C05', 'Brisas del Bogotá'),
        ('C05', 'Obrero'),
        ('C05', 'Los Buganbiles'),          -- verificar ortografía: ¿Los Bugambiles?
        ('C05', 'San Jorge'),
        ('C05', 'La Magdalena'),            -- verificar: la fuente también lo lista en la comuna 1
        ('C05', 'Villa Paola (La Trinitaria)'),
        ('C05', 'Villa Yaneth'),
        ('C05', 'Magdalena III'),
        ('C05', 'La Campiña'),
        ('C05', 'La Victoria'),
        ('C05', 'Santa María del Peñón'),
        ('C05', 'Los Guaduales'),
        ('C05', 'El Triunfo'),
        ('C05', 'Kennedy'),
        ('C05', 'Lagos del Peñón'),
        ('C05', 'Villa Kennedy'),
        ('C05', 'La Carolina'),
        ('C05', 'Santa Lucía'),
        ('C05', 'Girasol'),
        ('C05', 'Portachuelo'),
        ('C05', 'El Cedrito'),
        ('C05', 'El Cedro'),
        ('C05', 'Villa Olarte'),
        ('C05', 'El Peñón')
       ) AS b (comuna, nombre)
  JOIN comunas c ON c.codigo = b.comuna
ON CONFLICT ON CONSTRAINT barrios_nombre_unico DO NOTHING;

-- =============================================================================
-- 2b. BARRIOS PENDIENTES DE ASIGNAR A COMUNA (NO se insertan todavía)
-- Aparecen como barrios de Girardot en otras fuentes y no están en la lista de
-- comunas de [F1]. Ninguna fuente consultada dice a qué comuna pertenecen:
--   * Las Quintas        [F1] (lo nombra en el texto sobre el arbolado, pero no
--                         lo incluye en ninguna comuna)
--   * Valle del Sol      [F3] (Semana, Infobae, El Colombiano y Fiscalía)
--   * Corazón de Cundinamarca [F3, F4] (urbanización junto al C.C. Unicentro,
--                         que [F1] ubica entre barrios de las comunas 1 y 5; sin
--                         confirmar)
-- Cuando Planeación confirme la comuna, descomentar y ajustar el código:
--
-- INSERT INTO barrios (comuna_id, nombre, geometria)
-- SELECT c.id, b.nombre, ST_GeomFromText('MULTIPOLYGON EMPTY', 4326)
--   FROM (VALUES
--         ('C0?', 'Las Quintas'),
--         ('C0?', 'Valle del Sol'),
--         ('C0?', 'Corazón de Cundinamarca')
--        ) AS b (comuna, nombre)
--   JOIN comunas c ON c.codigo = b.comuna
-- ON CONFLICT ON CONSTRAINT barrios_nombre_unico DO NOTHING;
--
-- Si se agregan, actualizar los conteos esperados de la prueba de la sección 3.
-- =============================================================================

-- =============================================================================
-- 3. VERIFICACIÓN
-- La verificación (5 comunas y 121 barrios: 13, 16, 32, 34 y 26 por comuna)
-- pasó a la prueba tests/Feature/TerritorioSeederTest.php. Si se agregan los
-- barrios de la sección 2b, hay que actualizar los conteos de esa prueba.
-- =============================================================================

-- =============================================================================
-- 4. CARGA DE POLÍGONOS REALES (cuando se tengan)
-- Fuentes a gestionar: capa de división político-administrativa urbana de la
-- Secretaría de Planeación de Girardot (cartografía del POT), o su dibujo en QGIS
-- sobre una imagen satelital. También conviene preguntar a Planeación o a la
-- oficina de catastro si tienen la capa de barrios catastrales: el número predial
-- lleva campos de comuna y barrio, y esa capa daría además códigos oficiales para
-- la columna barrios.codigo (sin verificar que exista para Girardot).
-- Los estudios de la Universidad Piloto [F2] construyeron mapas de comunas y
-- barrios con datos del POT (2000 y 2011), trabajo de campo y planos del IGAC;
-- sus autores pueden ser un contacto útil. OpenStreetMap [F5] solo mostró el
-- límite de la cabecera municipal, no el de comunas ni barrios.
--
-- Importar la capa a una tabla temporal, por ejemplo con ogr2ogr (necesita
-- conexión directa a la base, no el SQL Editor):
--   ogr2ogr -f PostgreSQL "PG:host=... dbname=postgres user=postgres" barrios.geojson \
--           -nln malla_vial.staging_barrios -t_srs EPSG:4326 -nlt PROMOTE_TO_MULTI
-- La tabla debe traer el código de comuna (comuna_codigo, formato C01 a C05) y el
-- nombre del barrio (nombre), y la geometría en la columna wkb_geometry. Después,
-- en este orden:
-- =============================================================================

-- 4.1 Antes de cargar: nombres que no coinciden entre la capa y la base. Corregir
--     la ortografía de un lado u otro hasta que no devuelva filas.
-- SELECT 'capa sin match en la base' AS lado, s.comuna_codigo AS comuna, s.nombre
--   FROM staging_barrios s
--   LEFT JOIN comunas c ON c.codigo = s.comuna_codigo
--   LEFT JOIN barrios b ON b.comuna_id = c.id AND b.nombre = s.nombre
--  WHERE b.id IS NULL
-- UNION ALL
-- SELECT 'base sin match en la capa', c.codigo, b.nombre
--   FROM barrios b
--   JOIN comunas c ON c.id = b.comuna_id
--   LEFT JOIN staging_barrios s ON s.comuna_codigo = c.codigo AND s.nombre = b.nombre
--  WHERE s.nombre IS NULL
--  ORDER BY 1, 2, 3;

-- 4.2 Barrios. Se unen los polígonos de un mismo barrio por si la capa lo trae en
--     varias partes, y se fuerza una geometría válida de tipo MultiPolygon.
-- UPDATE barrios b
--    SET geometria = g.geom
--   FROM (SELECT c.id AS comuna_id,
--                s.nombre,
--                ST_Multi(ST_CollectionExtract(
--                    ST_MakeValid(ST_Union(ST_SetSRID(s.wkb_geometry, 4326))), 3)) AS geom
--           FROM staging_barrios s
--           JOIN comunas c ON c.codigo = s.comuna_codigo
--          GROUP BY c.id, s.nombre) g
--  WHERE b.comuna_id = g.comuna_id AND b.nombre = g.nombre;

-- 4.3 Comunas. Si Planeación entrega los polígonos oficiales de las comunas,
--     cargarlos directamente. Como alternativa, se obtienen uniendo los polígonos
--     de sus barrios; en ese caso quedarán huecos donde falte algún barrio.
-- UPDATE comunas c
--    SET geometria = u.geom
--   FROM (SELECT comuna_id,
--                ST_Multi(ST_CollectionExtract(
--                    ST_MakeValid(ST_UnaryUnion(ST_Collect(geometria))), 3)) AS geom
--           FROM barrios
--          WHERE NOT ST_IsEmpty(geometria)
--          GROUP BY comuna_id) u
--  WHERE u.comuna_id = c.id;

-- 4.4 Reportes que ya existían: el trigger solo recalcula cuando cambian las
--     coordenadas, así que hay que reasignarles comuna y barrio una vez cargados
--     los polígonos. Estos UPDATE disparan reportes_marcar_actualizacion y
--     cambian actualizado_en.
-- UPDATE reportes r
--    SET barrio_id = b.id, comuna_id = b.comuna_id
--   FROM barrios b
--  WHERE b.activo AND NOT ST_IsEmpty(b.geometria)
--    AND ST_Within(r.ubicacion, b.geometria)
--    AND (r.barrio_id IS DISTINCT FROM b.id OR r.comuna_id IS DISTINCT FROM b.comuna_id);
--
-- Reportes que caen dentro de una comuna pero fuera de todo polígono de barrio
-- (barrios todavía sin dibujar): se les asigna solo la comuna.
-- UPDATE reportes r
--    SET comuna_id = c.id
--   FROM comunas c
--  WHERE r.barrio_id IS NULL
--    AND r.comuna_id IS DISTINCT FROM c.id
--    AND NOT ST_IsEmpty(c.geometria)
--    AND ST_Within(r.ubicacion, c.geometria);

-- 4.5 Control de calidad de los polígonos cargados.
-- a) Geometrías inválidas:
-- SELECT 'barrio' AS tipo, b.nombre, ST_IsValidReason(b.geometria) AS motivo
--   FROM barrios b
--  WHERE NOT ST_IsEmpty(b.geometria) AND NOT ST_IsValid(b.geometria)
-- UNION ALL
-- SELECT 'comuna', c.nombre, ST_IsValidReason(c.geometria)
--   FROM comunas c
--  WHERE NOT ST_IsEmpty(c.geometria) AND NOT ST_IsValid(c.geometria);
--
-- b) Barrios que se traslapan más de 100 m2:
-- SELECT a.nombre AS barrio_a, b.nombre AS barrio_b, round(x.m2) AS traslape_m2
--   FROM barrios a
--   JOIN barrios b ON a.id < b.id AND ST_Intersects(a.geometria, b.geometria)
--  CROSS JOIN LATERAL (SELECT ST_Area(ST_Intersection(a.geometria, b.geometria)::geography) AS m2) x
--  WHERE x.m2 > 100
--  ORDER BY x.m2 DESC;
--
-- c) Barrios cuyo punto interior queda fuera de su comuna (solo sirve con los
--    polígonos oficiales de comuna; si la comuna salió de unir sus barrios, nunca
--    falla):
-- SELECT b.nombre AS barrio, c.codigo AS comuna
--   FROM barrios b
--   JOIN comunas c ON c.id = b.comuna_id
--  WHERE NOT ST_IsEmpty(b.geometria) AND NOT ST_IsEmpty(c.geometria)
--    AND NOT ST_Covers(c.geometria, ST_PointOnSurface(b.geometria));
--
-- d) Participación de cada comuna en el área total. Referencia aproximada de [F2]
--    (2019): la comuna 5 es la mayor (31,32 % de la extensión) y la comuna 2 la
--    menor (6,88 % del área de la ciudad).
-- SELECT codigo, round(100 * area / sum(area) OVER (), 2) AS pct_area
--   FROM (SELECT c.codigo, ST_Area(c.geometria::geography) AS area FROM comunas c) t
--  ORDER BY codigo;
--
-- e) Barrios que siguen sin polígono:
-- SELECT c.codigo AS comuna, b.nombre FROM barrios b
--   JOIN comunas c ON c.id = b.comuna_id
--  WHERE ST_IsEmpty(b.geometria) ORDER BY 1, 2;