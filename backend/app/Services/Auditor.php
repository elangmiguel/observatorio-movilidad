<?php

namespace App\Services;

use App\Models\Auditoria;
use Illuminate\Http\Request;
use Throwable;

/**
 * Registra en la tabla auditoria las acciones relevantes de los usuarios.
 *
 * Por defecto la escritura se aplaza hasta después de enviar la respuesta
 * (helper defer de Laravel): el usuario no espera el viaje a la base. Los datos
 * se toman de la petición en el momento de la llamada, no al escribir.
 */
class Auditor
{
    /**
     * Registra la acción después de responder. Solo se escribe si la petición
     * termina con éxito (respuesta 2xx o 3xx): si algo falla después de llamar a
     * este método, la acción no ocurrió y no queda registrada.
     */
    public static function registrar(
        Request $request,
        string $accion,
        string $entidad,
        string|int|null $entidadId = null,
        ?array $antes = null,
        ?array $despues = null,
    ): void {
        $fila = self::fila($request, $accion, $entidad, $entidadId, $antes, $despues);

        defer(function () use ($fila) {
            // La respuesta ya se envió: un fallo aquí solo puede quedar en el log.
            try {
                Auditoria::create($fila);
            } catch (Throwable $e) {
                report($e);
            }
        });
    }

    /**
     * Registra la acción de inmediato, dentro de la petición. Para los casos en
     * que el registro debe existir antes de responder o formar parte de una transacción.
     */
    public static function registrarAhora(
        Request $request,
        string $accion,
        string $entidad,
        string|int|null $entidadId = null,
        ?array $antes = null,
        ?array $despues = null,
    ): Auditoria {
        return Auditoria::create(self::fila($request, $accion, $entidad, $entidadId, $antes, $despues));
    }

    private static function fila(
        Request $request,
        string $accion,
        string $entidad,
        string|int|null $entidadId,
        ?array $antes,
        ?array $despues,
    ): array {
        return [
            'usuario_id' => $request->user()?->getKey(),
            'accion' => $accion,
            'entidad' => $entidad,
            'entidad_id' => $entidadId !== null ? (string) $entidadId : null,
            'datos_anteriores' => $antes,
            'datos_nuevos' => $despues,
            'direccion_ip' => $request->ip(),
        ];
    }
}
