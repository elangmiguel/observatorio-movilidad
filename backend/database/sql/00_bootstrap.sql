-- =============================================================================
-- OBSERVATORIO DE MALLA VIAL DE GIRARDOT
-- Preparación inicial del proyecto de Supabase.
--
-- Se ejecuta UNA sola vez por proyecto, a mano, en el SQL Editor (Dashboard >
-- SQL Editor) con el rol postgres, ANTES de la primera migración de Laravel.
-- Es idempotente: se puede repetir sin efectos secundarios.
--
-- Crea lo que Laravel necesita que exista para conectarse:
--   * el rol observatorio_app con el que corre la aplicación,
--   * el esquema extensions con PostGIS,
--   * el esquema malla_vial, creado de antemano para que la tabla migrations de
--     Laravel quede en él y no en public, que Supabase expone a la API.
--
-- IMPORTANTE: no guarde la contraseña real en este archivo ni en Git. Reemplace
-- el marcador al ejecutarlo en el SQL Editor, o cámbiela después con:
--   ALTER ROLE observatorio_app PASSWORD '...';
-- La contraseña real vive solo en las variables de entorno del servidor.
-- =============================================================================

-- 1. Usuario dedicado del backend. Sin privilegios de administración; solo
--    accede a los objetos del esquema malla_vial.
DO $$
BEGIN
    IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'observatorio_app') THEN
        CREATE ROLE observatorio_app LOGIN PASSWORD 'REEMPLAZAR_POR_SECRETO'
            NOSUPERUSER NOCREATEDB NOCREATEROLE NOBYPASSRLS;
    END IF;
END
$$;

-- 2. PostGIS en el esquema extensions, donde Supabase mantiene las extensiones.
CREATE SCHEMA IF NOT EXISTS extensions;
CREATE EXTENSION IF NOT EXISTS postgis WITH SCHEMA extensions;

-- 3. Esquema del sistema, separado de public (que Supabase expone a la API).
CREATE SCHEMA IF NOT EXISTS malla_vial;

-- 4. Las sesiones del usuario dedicado resuelven los nombres de tabla sin
--    prefijo y encuentran los tipos de PostGIS.
ALTER ROLE observatorio_app SET search_path = malla_vial, extensions, public;
