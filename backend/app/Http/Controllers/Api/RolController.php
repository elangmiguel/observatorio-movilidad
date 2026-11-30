<?php

namespace App\Http\Controllers\Api;

use App\Models\Permiso;
use App\Models\Rol;
use App\Models\Usuario;
use App\Models\UsuarioRol;
use App\Services\Auditor;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;

class RolController extends CatalogoController
{
    protected const MODELO = Rol::class;
    protected const PERMISO = 'roles.gestionar';

    protected function reglas(?Model $registro = null): array
    {
        return $this->reglasBase('roles', $registro);
    }

    protected function alMostrar(Model $registro): Model
    {
        return $registro->load('permisos:id,codigo,nombre,modulo');
    }

    /**
     * Elimina el rol de forma definitiva, junto con sus permisos. Solo se permite si
     * nunca se asignó a nadie: un rol con historial de asignaciones se desactiva
     * (activo = false) para no romper ese historial ni la auditoría.
     */
    public function destroy(Request $request, string $id): JsonResponse
    {
        $rol = Rol::findOrFail($id);

        abort_if($rol->codigo === 'administrador', 422, 'El rol Administrador no se puede eliminar.');
        abort_if(
            UsuarioRol::where('rol_id', $rol->id)->exists(),
            422,
            'Este rol tiene o tuvo usuarios asignados. Desactívalo en lugar de eliminarlo para conservar el historial.'
        );

        $antes = $rol->load('permisos:id,codigo')->toArray();

        DB::transaction(function () use ($rol) {
            $rol->permisos()->detach();
            $rol->delete();
        });

        $this->invalidarCache();
        Usuario::invalidarPermisos();

        Auditor::registrar($request, 'eliminar', 'roles', $rol->id, $antes, null);

        return response()->json(null, 204);
    }

    /**
     * Reemplaza el conjunto de permisos del rol por los códigos indicados.
     * La tabla roles_permisos no dispara eventos del modelo, así que se invalidan
     * a mano los permisos en caché de todos los usuarios.
     */
    public function sincronizarPermisos(Request $request, string $id): JsonResponse
    {
        $rol = Rol::findOrFail($id);

        $datos = $request->validate([
            'permisos' => ['present', 'array'],
            'permisos.*' => ['string', 'exists:permisos,codigo'],
        ]);

        $antes = $rol->permisos()->pluck('permisos.codigo')->all();
        $rol->permisos()->sync(Permiso::whereIn('codigo', $datos['permisos'])->pluck('id'));

        Usuario::invalidarPermisos();
        $this->invalidarCache();   // la consulta del rol incluye sus permisos

        Auditor::registrar(
            $request, 'sincronizar_permisos', 'roles', $rol->id,
            ['permisos' => $antes], ['permisos' => array_values($datos['permisos'])]
        );

        return response()->json($this->alMostrar($rol));
    }
}
