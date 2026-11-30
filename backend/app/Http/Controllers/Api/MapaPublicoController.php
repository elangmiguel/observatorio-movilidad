<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use Illuminate\Http\JsonResponse;
use Illuminate\Support\Facades\Cache;
use Illuminate\Support\Facades\DB;

/**
 * GET /api/publico/mapa — sin autenticación.
 *
 * Devuelve solo { lat, lon, severidad } de los daños vigentes, con coordenadas redondeadas.
 * Omite ids, fotografías, fechas, descripciones, usuarios ni dispositivos.
 */
class MapaPublicoController extends Controller
{
    private const LIMITE = 3000;      // los más recientes; protege la respuesta y el mapa
    private const DECIMALES = 4;      // 4 decimales ≈ 11 m; usa 3 (≈ 110 m) para ocultar más la posición
    private const MINUTOS_CACHE = 5;

    public function __invoke(): JsonResponse
    {
        $datos = Cache::remember(
            'publico.mapa',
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
        $filas = DB::table('reportes as r')
            ->join('estados_reporte as e', 'e.id', '=', 'r.estado_reporte_id')
            // La validación vigente aporta la severidad; sin validar, queda "sin clasificar" (null).
            ->leftJoin('validaciones as v', function ($join) {
                $join->on('v.reporte_id', '=', 'r.id')->where('v.es_vigente', true);
            })
            ->leftJoin('severidades as s', 's.id', '=', 'v.severidad_id')
            ->whereNull('r.eliminado_en')
            ->whereNull('r.reporte_principal_id')
            ->whereNotIn('e.codigo', ResumenPublicoController::REPORTE_DESCARTADO)
            ->whereNotNull('r.latitud')
            ->whereNotNull('r.longitud')
            ->orderByDesc('r.recibido_en')
            ->limit(self::LIMITE)
            ->get(['r.latitud', 'r.longitud', 's.nivel']);

        $puntos = $filas->map(fn ($f) => [
            'lat' => round((float) $f->latitud, self::DECIMALES),
            'lon' => round((float) $f->longitud, self::DECIMALES),
            'severidad' => $f->nivel !== null ? (int) $f->nivel : null,
        ])->all();

        return [
            'puntos' => $puntos,
            'total' => count($puntos),
            'actualizadoEn' => now()->toIso8601String(),
        ];
    }
}
