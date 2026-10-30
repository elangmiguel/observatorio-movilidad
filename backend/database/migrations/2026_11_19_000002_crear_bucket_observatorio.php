<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Support\Facades\DB;

return new class extends Migration
{
    /**
     * Bucket privado donde el backend guarda las fotografías de los reportes y
     * las evidencias de las intervenciones. Solo admite imágenes JPEG, PNG y
     * WebP de hasta 15 MB, el mismo límite que valida la API. Es idempotente:
     * si el bucket ya existe, actualiza su configuración.
     *
     * No se crean políticas sobre storage.objects: sin ellas, la API pública
     * (anon y authenticated) no puede listar, leer ni escribir archivos. El
     * backend accede con las claves S3 del proyecto.
     */
    public function up(): void
    {
        // En un PostgreSQL sin Supabase no existe el esquema storage.
        if (DB::selectOne("select to_regclass('storage.buckets') as t")->t === null) {
            return;
        }

        DB::unprepared(<<<'SQL'
            INSERT INTO storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
            VALUES ('observatorio', 'observatorio', false, 15728640,
                    ARRAY['image/jpeg', 'image/png', 'image/webp'])
            ON CONFLICT (id) DO UPDATE
               SET public             = EXCLUDED.public,
                   file_size_limit    = EXCLUDED.file_size_limit,
                   allowed_mime_types = EXCLUDED.allowed_mime_types;
        SQL);
    }

    public function down(): void
    {
        // Sin reversa: borrar el bucket eliminaría las fotografías del sistema.
    }
};
