<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;

/**
 * Devuelve varios catálogos completos en una sola respuesta, para que el
 * frontend los cargue con una petición en lugar de una por catálogo.
 *
 * GET /catalogos                          todos los catálogos
 * GET /catalogos?solo=severidades,barrios  solo los indicados
 *
 * Cada lista sale de la caché de su controlador, así que con la caché caliente
 * la respuesta no consulta la base.
 */
class CatalogosController extends Controller
{
    /**
     * Catálogos disponibles: ruta => controlador. Es la misma lista con la que
     * routes/api.php registra los recursos individuales.
     */
    public const CATALOGOS = [
        'tipos-documento' => TipoDocumentoController::class,
        'tipos-deterioro' => TipoDeterioroController::class,
        'tipos-superficie' => TipoSuperficieController::class,
        'severidades' => SeveridadController::class,
        'prioridades' => PrioridadController::class,
        'tipos-intervencion' => TipoIntervencionController::class,
        'estados-reporte' => EstadoReporteController::class,
        'estados-intervencion' => EstadoIntervencionController::class,
        'criterios-gravedad' => CriterioGravedadController::class,
        'comunas' => ComunaController::class,
        'barrios' => BarrioController::class,
        'campanas' => CampanaController::class,
        'roles' => RolController::class,
        'permisos' => PermisoController::class,
    ];

    public function __invoke(Request $request): JsonResponse
    {
        $datos = $request->validate([
            'solo' => ['nullable', 'string'],
        ]);

        $catalogos = self::CATALOGOS;

        if (! empty($datos['solo'])) {
            $pedidos = array_map('trim', explode(',', $datos['solo']));
            $desconocidos = array_diff($pedidos, array_keys($catalogos));

            abort_if($desconocidos !== [], 422, 'Catálogos no disponibles: ' . implode(', ', $desconocidos) . '.');

            $catalogos = array_intersect_key($catalogos, array_flip($pedidos));
        }

        $resultado = [];

        foreach ($catalogos as $nombre => $controlador) {
            $resultado[$nombre] = app($controlador)->todos();
        }

        return response()->json($resultado);
    }
}
