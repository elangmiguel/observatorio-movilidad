<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Casts\Attribute;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Database\Eloquent\Relations\BelongsToMany;
use Illuminate\Database\Eloquent\Relations\HasMany;
use Illuminate\Database\Eloquent\SoftDeletes;
use Illuminate\Foundation\Auth\User as Authenticatable;
use Illuminate\Support\Facades\Cache;

class Usuario extends Authenticatable
{
    use SoftDeletes;

    protected $table = 'usuarios';

    // El id es el de la cuenta de Supabase Auth: lo crea el disparador, no Eloquent.
    public $incrementing = false;
    protected $keyType = 'string';

    public $timestamps = false;
    const CREATED_AT = 'creado_en';
    const UPDATED_AT = 'actualizado_en';
    const DELETED_AT = 'eliminado_en';

    /** Minutos que los roles y permisos del usuario permanecen en caché. */
    private const MINUTOS_CACHE_ACCESO = 10;

    /** Columnas cuyo cambio no invalida la caché (se actualizan con frecuencia y no afectan el acceso). */
    private const CAMBIOS_SIN_EFECTO = ['ultimo_acceso_en', 'actualizado_en'];

    protected $fillable = [
        'tipo_documento_id',
        'numero_documento',
        'nombres',
        'apellidos',
        'correo',
        'telefono',
        'entidad',
        'matricula_profesional',
        'activo',
        'ultimo_acceso_en',
    ];

    /**
     * Roles y permisos calculados en esta petición, para no repetir la lectura.
     *
     * @var array{roles: list<string>, permisos: list<string>}|null
     */
    private ?array $acceso = null;

    protected function casts(): array
    {
        return [
            'activo' => 'boolean',
            'ultimo_acceso_en' => 'datetime',
            'creado_en' => 'datetime',
            'actualizado_en' => 'datetime',
            'eliminado_en' => 'datetime',
        ];
    }

    protected static function booted(): void
    {
        // Al editar, dar de baja o restaurar al usuario, su caché deja de valer de inmediato.
        static::saved(function (Usuario $usuario) {
            $cambios = array_diff(array_keys($usuario->getChanges()), self::CAMBIOS_SIN_EFECTO);

            if ($cambios !== []) {
                static::olvidarCache($usuario->id);
            }
        });

        static::deleted(fn (Usuario $usuario) => static::olvidarCache($usuario->id));
        static::restored(fn (Usuario $usuario) => static::olvidarCache($usuario->id));
    }

    /* Relaciones */

    public function tipoDocumento(): BelongsTo
    {
        return $this->belongsTo(TipoDocumento::class);
    }

    public function roles(): BelongsToMany
    {
        return $this->belongsToMany(Rol::class, 'usuarios_roles', 'usuario_id', 'rol_id')
            ->withPivot('asignado_por_usuario_id', 'asignado_en', 'revocado_en')
            ->wherePivotNull('revocado_en');
    }

    public function asignacionesRol(): HasMany
    {
        return $this->hasMany(UsuarioRol::class);
    }

    public function reportes(): HasMany
    {
        return $this->hasMany(Reporte::class);
    }

    public function validaciones(): HasMany
    {
        return $this->hasMany(Validacion::class);
    }

    public function priorizaciones(): HasMany
    {
        return $this->hasMany(Priorizacion::class);
    }

    public function intervencionesRegistradas(): HasMany
    {
        return $this->hasMany(Intervencion::class, 'usuario_id');
    }

    public function intervencionesAsignadas(): HasMany
    {
        return $this->hasMany(Intervencion::class, 'responsable_usuario_id');
    }

    public function evidencias(): HasMany
    {
        return $this->hasMany(EvidenciaIntervencion::class);
    }

    public function sincronizaciones(): HasMany
    {
        return $this->hasMany(Sincronizacion::class);
    }

    public function auditorias(): HasMany
    {
        return $this->hasMany(Auditoria::class);
    }

    /* Atributos */

    protected function nombreCompleto(): Attribute
    {
        return Attribute::get(fn () => trim($this->nombres . ' ' . $this->apellidos));
    }

    /* Roles y permisos */

    public function tieneRol(string $codigo): bool
    {
        return in_array($codigo, $this->codigosRol(), true);
    }

    public function tienePermiso(string $codigo): bool
    {
        return in_array($codigo, $this->codigosPermiso(), true);
    }

    /** Códigos de los roles vigentes (no revocados) del usuario. */
    public function codigosRol(): array
    {
        return $this->acceso()['roles'];
    }

    /** Códigos de permiso que otorgan los roles vigentes y activos del usuario. */
    public function codigosPermiso(): array
    {
        return $this->acceso()['permisos'];
    }

    /**
     * Roles y permisos del usuario en una sola lectura, guardada en caché.
     * Los roles cuentan aunque estén inactivos (como antes en tieneRol);
     * los permisos solo los otorgan los roles activos (como antes en tienePermiso).
     *
     * @return array{roles: list<string>, permisos: list<string>}
     */
    private function acceso(): array
    {
        return $this->acceso ??= Cache::remember(
            static::claveAcceso($this->id),
            now()->addMinutes(self::MINUTOS_CACHE_ACCESO),
            function () {
                $roles = $this->roles()->with('permisos')->get();

                return [
                    'roles' => $roles->pluck('codigo')->unique()->values()->all(),
                    'permisos' => $roles
                        ->where('activo', true)
                        ->flatMap(fn (Rol $rol) => $rol->permisos->pluck('codigo'))
                        ->unique()
                        ->values()
                        ->all(),
                ];
            }
        );
    }

    /* Caché */

    /** Clave del perfil del usuario (lo usa SupabaseJwt). */
    public static function claveCache(string $id): string
    {
        return "usuario.{$id}";
    }

    /** Clave de los roles y permisos; cambia de versión al invalidarlos todos. */
    public static function claveAcceso(string $id): string
    {
        return 'acceso.v' . Cache::get('acceso.version', 1) . ".{$id}";
    }

    /** Invalida el perfil y los permisos en caché de un usuario. */
    public static function olvidarCache(string $id): void
    {
        Cache::forget(static::claveCache($id));
        Cache::forget(static::claveAcceso($id));
    }

    /** Invalida los roles y permisos en caché de todos los usuarios (cambios en roles o permisos). */
    public static function invalidarPermisos(): void
    {
        Cache::forever('acceso.version', Cache::get('acceso.version', 1) + 1);
    }
}
