<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use Illuminate\Http\JsonResponse;
use Illuminate\Support\Facades\Cache;
use Illuminate\Support\Facades\DB;

/**
 * GET /api/publico/resumen — sin autenticación.
 *
 * Devuelve únicamente conteos agregados para la página de aterrizaje: nunca ids, usuarios,
 * fotografías, coordenadas ni texto libre de los ciudadanos.
 */
class ResumenPublicoController extends Controller
{
    // Códigos de las tablas de catálogo. Verifícalos con:
    //   select codigo from estados_reporte;   select codigo from estados_intervencion;
    public const REPORTE_DESCARTADO = ['rechazado', 'duplicado'];
    private const REPORTE_EN_SEGUIMIENTO = ['recibido', 'en_revision', 'aprobado'];
    private const INTERVENCION_TERMINADA = ['terminada'];

    private const MINUTOS_CACHE = 5;

    public function __invoke(): JsonResponse
    {
        $datos = Cache::remember(
            'publico.resumen',
            now()->addMinutes(self::MINUTOS_CACHE),
            fn () => $this->calcular()
        );

        return response()
            ->json($datos)
            ->setPublic()
            ->setMaxAge(self::MINUTOS_CACHE * 60);
    }

    private function calcular(): array
    {
        // Daños únicos y vigentes: sin borrado lógico, sin duplicados y sin rechazados.
        $reportes = DB::table('reportes as r')
            ->join('estados_reporte as e', 'e.id', '=', 'r.estado_reporte_id')
            ->whereNull('r.eliminado_en')
            ->whereNull('r.reporte_principal_id')
            ->whereNotIn('e.codigo', self::REPORTE_DESCARTADO);

        return [
            'reportes' => (clone $reportes)->count(),
            'ultimos30Dias' => (clone $reportes)
                ->where('r.recibido_en', '>=', now()->subDays(30))
                ->count(),
            'enSeguimiento' => (clone $reportes)
                ->whereIn('e.codigo', self::REPORTE_EN_SEGUIMIENTO)
                ->count(),
            'intervencionesTerminadas' => DB::table('intervenciones as i')
                ->join('estados_intervencion as ei', 'ei.id', '=', 'i.estado_intervencion_id')
                ->whereIn('ei.codigo', self::INTERVENCION_TERMINADA)
                ->count(),
            'actualizadoEn' => now()->toIso8601String(),
        ];
    }
}
