<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Support\Facades\DB;

return new class extends Migration
{
    /**
     * Permite refrescar las vistas materializadas del dashboard sin bloquear
     * las lecturas (REFRESH ... CONCURRENTLY exige un índice único) y desde la
     * aplicación: refrescar exige ser dueño de la vista, así que se hace con
     * una función SECURITY DEFINER que corre con los permisos del dueño.
     *
     * NULLS NOT DISTINCT requiere PostgreSQL 15 o superior.
     */
    public function up(): void
    {
        DB::unprepared(<<<'SQL'
            CREATE UNIQUE INDEX IF NOT EXISTS vm_dashboard_resumen_uq
                ON malla_vial.vm_dashboard_resumen (estado_reporte, severidad, estado_atencion)
                NULLS NOT DISTINCT;

            CREATE UNIQUE INDEX IF NOT EXISTS vm_distribucion_territorial_uq
                ON malla_vial.vm_distribucion_territorial (comuna_id, barrio_id, severidad, mes)
                NULLS NOT DISTINCT;

            CREATE UNIQUE INDEX IF NOT EXISTS vm_concentracion_danos_uq
                ON malla_vial.vm_concentracion_danos (grupo_id);

            CREATE OR REPLACE FUNCTION malla_vial.fn_refrescar_vistas() RETURNS void
            LANGUAGE plpgsql
            SECURITY DEFINER
            SET search_path = malla_vial, extensions, public AS $$
            BEGIN
                REFRESH MATERIALIZED VIEW CONCURRENTLY vm_dashboard_resumen;
                REFRESH MATERIALIZED VIEW CONCURRENTLY vm_distribucion_territorial;
                REFRESH MATERIALIZED VIEW CONCURRENTLY vm_concentracion_danos;
            END
            $$;

            REVOKE ALL ON FUNCTION malla_vial.fn_refrescar_vistas() FROM PUBLIC, anon, authenticated;
            GRANT EXECUTE ON FUNCTION malla_vial.fn_refrescar_vistas() TO observatorio_app;
        SQL);
    }

    public function down(): void
    {
        DB::unprepared(<<<'SQL'
            DROP FUNCTION IF EXISTS malla_vial.fn_refrescar_vistas();
            DROP INDEX IF EXISTS malla_vial.vm_dashboard_resumen_uq;
            DROP INDEX IF EXISTS malla_vial.vm_distribucion_territorial_uq;
            DROP INDEX IF EXISTS malla_vial.vm_concentracion_danos_uq;
        SQL);
    }
};
