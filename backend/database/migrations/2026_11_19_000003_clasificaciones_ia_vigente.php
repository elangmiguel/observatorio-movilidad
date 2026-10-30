<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    /**
     * Marca una sola clasificación de IA como vigente por reporte, igual que
     * validaciones y priorizaciones. Reemplaza a latestOfMany('procesado_en'),
     * que Laravel completa con MAX(id) y PostgreSQL no soporta para uuid.
     *
     * El disparador fn_conservar_una_vigente (creado en el esquema base) deja
     * como histórica la clasificación anterior al insertar una nueva.
     */
    public function up(): void
    {
        if (Schema::hasColumn('clasificaciones_ia', 'es_vigente')) {
            return;
        }

        DB::unprepared(<<<'SQL'
            ALTER TABLE malla_vial.clasificaciones_ia
                ADD COLUMN es_vigente BOOLEAN NOT NULL DEFAULT false;

            -- Relleno inicial: la de mayor procesado_en de cada reporte.
            UPDATE malla_vial.clasificaciones_ia c
               SET es_vigente = true
              FROM (SELECT DISTINCT ON (reporte_id) id
                      FROM malla_vial.clasificaciones_ia
                     ORDER BY reporte_id, procesado_en DESC, id DESC) u
             WHERE c.id = u.id;

            -- Garantiza una sola clasificación vigente por reporte.
            CREATE UNIQUE INDEX clasificaciones_ia_vigente_unica_idx
                ON malla_vial.clasificaciones_ia (reporte_id) WHERE es_vigente;

            -- El default pasa a true después del relleno para no chocar con el
            -- índice único.
            ALTER TABLE malla_vial.clasificaciones_ia
                ALTER COLUMN es_vigente SET DEFAULT true;

            CREATE TRIGGER clasificaciones_ia_una_vigente
                BEFORE INSERT ON malla_vial.clasificaciones_ia
                FOR EACH ROW EXECUTE FUNCTION malla_vial.fn_conservar_una_vigente();
        SQL);
    }

    public function down(): void
    {
        DB::unprepared(<<<'SQL'
            DROP TRIGGER IF EXISTS clasificaciones_ia_una_vigente ON malla_vial.clasificaciones_ia;
            DROP INDEX IF EXISTS malla_vial.clasificaciones_ia_vigente_unica_idx;
            ALTER TABLE malla_vial.clasificaciones_ia DROP COLUMN IF EXISTS es_vigente;
        SQL);
    }
};
