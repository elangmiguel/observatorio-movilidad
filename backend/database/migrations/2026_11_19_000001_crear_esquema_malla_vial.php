<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Support\Facades\DB;

return new class extends Migration
{
    /**
     * Crea el esquema malla_vial a partir de database/sql/01_esquema_base.sql.
     *
     * Requiere haber ejecutado antes database/sql/00_bootstrap.sql. Si el
     * esquema ya existe (por ejemplo, porque se aplicó a mano desde el SQL
     * Editor), no hace nada y la migración queda registrada.
     *
     * Ejecutar con: php artisan migrate --database=pgsql_admin
     */
    public function up(): void
    {
        $existe = DB::table('information_schema.tables')
            ->where('table_schema', 'malla_vial')
            ->where('table_name', 'reportes')
            ->exists();

        if ($existe) {
            return;
        }

        DB::unprepared(file_get_contents(database_path('sql/01_esquema_base.sql')));
    }

    public function down(): void
    {
        // Sin reversa: el esquema contiene datos de un sistema en producción.
    }
};
