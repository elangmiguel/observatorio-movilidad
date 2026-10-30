<?php

namespace Database\Seeders;

use Illuminate\Database\Seeder;
use Illuminate\Support\Facades\DB;

class TerritorioSeeder extends Seeder
{
    /**
     * Carga las 5 comunas y los 121 barrios de Girardot con geometría vacía.
     *
     * Son datos provisionales (fuente secundaria): cárguelos en desarrollo y
     * staging. En producción, solo cuando la Secretaría de Planeación valide los
     * nombres y entregue los polígonos; con geometría vacía el disparador
     * fn_preparar_reporte no puede asignar comuna ni barrio a los reportes.
     *
     * Es idempotente: se puede ejecutar varias veces sin duplicar filas.
     */
    public function run(): void
    {
        DB::unprepared(file_get_contents(database_path('sql/02_territorio.sql')));
    }
}
