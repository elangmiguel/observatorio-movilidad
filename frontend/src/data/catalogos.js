// Valores iniciales de los catálogos (sección F del diccionario), roles y permisos (matriz inicial).

const cat = (filas) =>
  filas.map(([codigo, nombre, descripcion = null, nivel], i) => ({
    id: i + 1,
    codigo,
    nombre,
    descripcion,
    ...(nivel !== undefined ? { nivel } : {}),
    activo: true,
  }));

export const CATALOGOS = {
  tipos_documento: {
    titulo: 'Tipos de documento',
    descripcion: 'Clasifica el documento de identidad de los usuarios.',
    filas: cat([
      ['cc', 'Cédula de ciudadanía'],
      ['ce', 'Cédula de extranjería'],
      ['ti', 'Tarjeta de identidad'],
      ['pasaporte', 'Pasaporte'],
    ]),
  },
  tipos_deterioro: {
    titulo: 'Tipos de daño',
    descripcion: 'Clases de deterioro; son las mismas que predice el modelo de IA.',
    filas: cat([
      ['hueco', 'Hueco', 'Cavidad en la capa de rodadura, con pérdida de material.'],
      ['grieta_longitudinal', 'Grieta longitudinal', 'Fisura paralela al eje de la vía.'],
      ['grieta_transversal', 'Grieta transversal', 'Fisura perpendicular al eje de la vía.'],
      ['piel_de_cocodrilo', 'Piel de cocodrilo', 'Red de fisuras interconectadas en forma de malla.'],
      ['hundimiento', 'Hundimiento', 'Depresión de la superficie sin rotura visible.'],
      ['desprendimiento', 'Desprendimiento', 'Pérdida de agregados en la superficie.'],
      ['parche_deteriorado', 'Parche deteriorado', 'Reparación anterior en mal estado.'],
      ['otro', 'Otro', 'Daño que no corresponde a las clases anteriores.'],
    ]),
  },
  tipos_superficie: {
    titulo: 'Tipos de superficie',
    descripcion: 'Material de la capa de rodadura.',
    filas: cat([
      ['asfalto', 'Asfalto'],
      ['concreto_rigido', 'Concreto rígido'],
      ['adoquin', 'Adoquín'],
      ['afirmado', 'Afirmado'],
      ['otro', 'Otro'],
    ]),
  },
  tipos_via: {
    titulo: 'Tipos de vía',
    descripcion: 'Jerarquía de la vía; las de mayor nivel suman más en el puntaje de priorización.',
    filas: cat([
      ['arterial', 'Arterial', 'Vía principal de la ciudad.', 3],
      ['colectora', 'Colectora', 'Conecta barrios con las vías arteriales.', 2],
      ['local', 'Local', 'Vía interna de barrio.', 1],
      ['otro', 'Otro', null, null],
    ]),
  },
  severidades: {
    titulo: 'Severidades',
    descripcion: 'Gravedad del daño; base de los indicadores de severidad.',
    filas: cat([
      ['baja', 'Baja', 'Afecta la comodidad; no compromete la circulación.', 1],
      ['media', 'Media', 'Obliga a reducir la velocidad o desviar.', 2],
      ['alta', 'Alta', 'Riesgo para vehículos o peatones.', 3],
    ]),
  },
  estados_reporte: {
    titulo: 'Estados de reporte',
    descripcion: 'Flujo de revisión. Son pendientes de revisión los reportes recibidos y en revisión.',
    filas: cat([
      ['recibido', 'Recibido', 'Llegó desde la app y espera revisión.'],
      ['en_revision', 'En revisión', 'Un responsable técnico lo abrió.'],
      ['aprobado', 'Aprobado', 'Validado; puede priorizarse e intervenirse.'],
      ['rechazado', 'Rechazado', 'Descartado por el responsable técnico.'],
      ['duplicado', 'Duplicado', 'Otro reporte ya registra el mismo daño.'],
    ]),
  },
  prioridades: {
    titulo: 'Prioridades',
    descripcion: 'Urgencia técnica de atención; ordena el listado de daños priorizados.',
    filas: cat([
      ['baja', 'Baja', null, 1],
      ['media', 'Media', null, 2],
      ['alta', 'Alta', null, 3],
      ['critica', 'Crítica', null, 4],
    ]),
  },
  tipos_intervencion: {
    titulo: 'Tipos de intervención',
    descripcion: 'Tipo de obra de reparación.',
    filas: cat([
      ['bacheo', 'Bacheo'],
      ['sellado_fisuras', 'Sellado de fisuras'],
      ['parcheo_profundo', 'Parcheo profundo'],
      ['fresado_y_reposicion', 'Fresado y reposición'],
      ['reposicion_losa', 'Reposición de losa'],
      ['nivelacion_adoquin', 'Nivelación de adoquín'],
      ['otro', 'Otro'],
    ]),
  },
  estados_intervencion: {
    titulo: 'Estados de intervención',
    descripcion: 'Seguimiento de la intervención.',
    filas: cat([
      ['pendiente', 'Pendiente'],
      ['programada', 'Programada'],
      ['en_ejecucion', 'En ejecución'],
      ['finalizada', 'Finalizada'],
      ['cancelada', 'Cancelada'],
    ]),
  },
};

export const ROLES = [
  ['ciudadano', 'Ciudadano', 'Reporta daños desde la app móvil y consulta el estado de sus reportes.'],
  ['responsable_tecnico', 'Responsable técnico', 'Revisa, corrige, valida, aprueba o rechaza los reportes.'],
  ['gestor_vial', 'Gestor vial', 'Asigna prioridad técnica, programa y hace seguimiento a las intervenciones.'],
  ['responsable_mantenimiento', 'Responsable de mantenimiento', 'Ejecuta las intervenciones: actualiza su estado y carga evidencias.'],
  ['administrador', 'Administrador', 'Administra usuarios, roles, catálogos, territorio y parámetros.'],
  ['consulta', 'Consulta', 'Consulta indicadores y mapa sin modificar información.'],
].map(([codigo, nombre, descripcion], i) => ({ id: i + 1, codigo, nombre, descripcion, activo: true }));

// [codigo, nombre, modulo, roles que lo tienen]
const MATRIZ = [
  ['dashboard.ver', 'Ver panorama', 'dashboard', ['responsable_tecnico', 'gestor_vial', 'responsable_mantenimiento', 'administrador', 'consulta']],
  ['mapa.ver', 'Ver mapa de daños', 'mapa', ['responsable_tecnico', 'gestor_vial', 'responsable_mantenimiento', 'administrador', 'consulta']],
  ['mapa.ver_fotografias', 'Ver fotografías en el mapa', 'mapa', ['responsable_tecnico', 'gestor_vial', 'responsable_mantenimiento', 'administrador']],
  ['reportes.crear', 'Crear reportes (app móvil)', 'reportes', ['ciudadano']],
  ['reportes.ver_propios', 'Ver mis reportes', 'reportes', ['ciudadano']],
  ['reportes.ver_todos', 'Ver todos los reportes', 'reportes', ['responsable_tecnico', 'gestor_vial', 'administrador']],
  ['reportes.validar', 'Validar reportes', 'reportes', ['responsable_tecnico']],
  ['reportes.corregir', 'Corregir clasificación', 'reportes', ['responsable_tecnico']],
  ['reportes.aprobar', 'Aprobar reportes', 'reportes', ['responsable_tecnico']],
  ['reportes.rechazar', 'Rechazar reportes', 'reportes', ['responsable_tecnico']],
  ['reportes.marcar_duplicado', 'Marcar duplicados', 'reportes', ['responsable_tecnico']],
  ['reportes.exportar', 'Exportar reportes', 'reportes', ['responsable_tecnico', 'gestor_vial', 'administrador']],
  ['priorizacion.ver', 'Ver priorización', 'priorizacion', ['responsable_tecnico', 'gestor_vial', 'responsable_mantenimiento', 'administrador', 'consulta']],
  ['priorizacion.asignar', 'Asignar prioridad', 'priorizacion', ['gestor_vial']],
  ['intervenciones.ver', 'Ver intervenciones', 'intervenciones', ['responsable_tecnico', 'gestor_vial', 'responsable_mantenimiento', 'administrador', 'consulta']],
  ['intervenciones.programar', 'Programar intervenciones', 'intervenciones', ['gestor_vial']],
  ['intervenciones.actualizar_estado', 'Actualizar estado', 'intervenciones', ['gestor_vial', 'responsable_mantenimiento']],
  ['intervenciones.cargar_evidencias', 'Cargar evidencias', 'intervenciones', ['gestor_vial', 'responsable_mantenimiento']],
  ['usuarios.gestionar', 'Gestionar usuarios', 'administracion', ['administrador']],
  ['roles.gestionar', 'Gestionar roles', 'administracion', ['administrador']],
  ['catalogos.gestionar', 'Gestionar catálogos', 'administracion', ['administrador']],
  ['territorio.gestionar', 'Gestionar territorio', 'administracion', ['administrador']],
  ['parametros.gestionar', 'Gestionar parámetros', 'administracion', ['administrador']],
  ['auditoria.ver', 'Ver auditoría', 'administracion', ['administrador']],
  ['roles.crear_editar', 'Crear y editar roles', 'administracion', ['administrador']],
];

export const PERMISOS = MATRIZ.map(([codigo, nombre, modulo], i) => ({ id: i + 1, codigo, nombre, descripcion: null, modulo }));

export const MATRIZ_PERMISOS = MATRIZ.flatMap(([codigo, , , roles]) =>
  roles.map((r) => ({ rol: r, permiso: codigo })),
);
