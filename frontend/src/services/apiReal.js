// MODO REAL: Supabase Auth + backend Laravel (routes/api.php).
//
// Cómo funciona:
// 1. Cada petición lleva Authorization: Bearer {access_token de Supabase}.
// 2. Las lecturas traen los datos del backend a una copia en memoria con las mismas tablas que usa
//    el modo demo, y sobre esa copia corren las mismas rutas de lectura (apiDemo.js). Así el panorama,
//    los informes y la priorización se calculan igual con datos reales.
// 3. Las escrituras van directo al backend y luego se vuelven a pedir los datos que cambiaron.
//
// Lo que el backend todavía no tiene (tipos de vía, parámetros del sistema, marca de exportado)
// se guarda solo en este navegador y la interfaz lo dice.
 
import { ErrorApi } from './error.js';
import { supabaseAuth } from './supabaseAuth.js';
import { ejecutarRuta } from './apiDemo.js';
import { almacen } from './almacen.js';
import { http, listaDe, todasLasPaginas, enLotes } from './http.js';
import { LOCAL, leerLocal, guardarLocal, baseVacia } from './datosLocales.js';
import { num, conf, dia, definidos, nulo, numONulo, resolverSeveridadId } from './conversiones.js';
 
export { http };
 
// ---------------------------------------------------------------- Estado del espejo
let db = baseVacia();
let perfil = null; // { usuario, codigosRol, permisos:Set, rolesFilas, leido }
const grupos = new Map(); // nombre -> { vence, promesa }
const detalles = new Map(); // 'reporte:id' | 'intervencion:id' -> { vence, promesa }
const TTL_GRUPO = 60000;
const TTL_DETALLE = 30000;
let generacion = 0; // sube con cada escritura: una lectura que empezó antes ya no puede pisar datos más nuevos
 
export function reiniciar() {
  db = baseVacia();
  perfil = null;
  grupos.clear();
  detalles.clear();
}
 
const idPor = (tabla, codigo) => (codigo == null ? null : (db[tabla].find((x) => x.codigo === codigo)?.id ?? null));
 
function upsert(tabla, fila, base = {}) {
  const t = db[tabla];
  const i = t.findIndex((x) => x.id === fila.id);
  if (i >= 0) {
    t[i] = { ...t[i], ...definidos(fila) };
    return t[i];
  }
  const nueva = { ...base, ...definidos(fila) };
  t.push(nueva);
  return nueva;
}
 
function reemplazar(tabla, filtro, filas) {
  db[tabla] = db[tabla].filter((x) => !filtro(x)).concat(filas);
}
 
function persona(u) {
  if (!u?.id) return;
  upsert(
    'usuarios',
    definidos({
      id: u.id,
      nombres: u.nombres,
      apellidos: u.apellidos,
      correo: u.correo,
      telefono: u.telefono,
      entidad: u.entidad,
      matricula_profesional: u.matricula_profesional,
      activo: u.activo,
    }),
    {
      nombres: '',
      apellidos: '',
      correo: '',
      telefono: null,
      entidad: null,
      matricula_profesional: null,
      activo: true,
      tipo_documento_id: null,
      numero_documento: null,
      ultimo_acceso_en: null,
      creado_en: null,
      actualizado_en: null,
      eliminado_en: null,
      _parcial: true,
    },
  );
}
 
// ---------------------------------------------------------------- Perfil (/api/me)
const ALIAS = {
  'intervenciones.cambiar_estado': ['intervenciones.actualizar_estado'],
  'intervenciones.cargar_evidencia': ['intervenciones.cargar_evidencias'],
  'reportes.rechazar': ['reportes.marcar_duplicado'],
  // Parámetros del sistema no existen en el backend: quien gestiona catálogos los ajusta en este navegador.
  'catalogos.gestionar': ['parametros.gestionar'],
  // Hasta que el backend tenga roles.crear_editar, quien gestiona roles puede crearlos y editarlos.
  'roles.gestionar': ['roles.crear_editar'],
};
 
async function obtenerPerfil(forzar = false) {
  if (perfil && !forzar && Date.now() - perfil.leido < 15000) return perfil;
  const me = await http('GET', 'me');
  await asegurar('catalogos');
  const usuario = me?.usuario || me;
  const codigos = (me?.roles || []).map((r) => (typeof r === 'string' ? r : r.codigo));
  const permisos = new Set();
  for (const p of me?.permisos || []) {
    const c = typeof p === 'string' ? p : p.codigo;
    permisos.add(c);
    (ALIAS[c] || []).forEach((a) => permisos.add(a));
  }
  persona({ ...usuario });
  Object.assign(
    db.usuarios.find((u) => u.id === usuario.id),
    { ...usuario, _parcial: false },
  );
  perfil = {
    usuario,
    codigosRol: codigos,
    permisos,
    rolesFilas: codigos.map((c) => db.roles.find((r) => r.codigo === c) || { codigo: c, nombre: c }),
    leido: Date.now(),
  };
  return perfil;
}
 
function perfilParaVista() {
  return {
    ...perfil.usuario,
    roles: perfil.codigosRol,
    roles_nombres: perfil.rolesFilas.map((r) => r.nombre),
    permisos: [...perfil.permisos],
    _modo: 'real',
  };
}
 
// ---------------------------------------------------------------- Normalizadores
const BASE_REPORTE = {
  codigo_local: null,
  codigo_cliente: null,
  dispositivo_id: null,
  usuario_id: null,
  latitud: 0,
  longitud: 0,
  ubicacion: null,
  precision_gps_m: null,
  fuente_ubicacion: null,
  capturado_en: null,
  via_sector: null,
  barrio_reportado: null,
  punto_referencia: null,
  comuna_id: null,
  barrio_id: null,
  tipo_deterioro_id: null,
  tipo_superficie_id: null,
  tipo_via_id: null,
  descripcion_ciudadano: null,
  estado_reporte_id: null,
  estado_ia: null,
  estado_completitud: 'completo',
  reporte_principal_id: null,
  recibido_en: null,
  exportado_en: null,
  cancelado_en: null,
  eliminado_en: null,
};
 
// El backend puede mandar el estado como id, código ("en_revision"), nombre ("En revisión", "EN REVISIÓN")
// u objeto {id, codigo, nombre}. Todo se reduce a un código canónico para no perder el cambio de estado.
const sinTildes = (t) =>
  String(t ?? '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .trim()
    .toLowerCase()
    .replace(/[\s-]+/g, '_');
 
const ALIAS_ESTADO = {
  recibida: 'recibido',
  revision: 'en_revision',
  aprobada: 'aprobado',
  rechazada: 'rechazado',
  duplicada: 'duplicado',
  cancelada: 'cancelado',
  anulado: 'cancelado',
  anulada: 'cancelado',
};
 
export const codigoCanonico = (v) => {
  const n = sinTildes(v);
  return ALIAS_ESTADO[n] || n;
};
 
const esCodigoCancelado = (v) => codigoCanonico(v) === 'cancelado';
 
const avisados = new Set();
 
/** Fila del catálogo de estados que corresponde a lo que mandó el backend (id, código, nombre u objeto). */
function resolverEstado(id, estado) {
  const lista = db.estados_reporte;
  const obj = estado && typeof estado === 'object' ? estado : null;
  const porId = (x) => (x == null || x === '' ? undefined : lista.find((e) => String(e.id) === String(x)));
  let fila = porId(id) ?? porId(obj?.id);
  if (!fila) {
    const claves = [obj?.codigo, obj?.nombre, typeof estado === 'string' ? estado : null]
      .filter(Boolean)
      .map(codigoCanonico);
    if (claves.length) {
      fila = lista.find(
        (e) => claves.includes(codigoCanonico(e.codigo)) || claves.includes(codigoCanonico(e.nombre)),
      );
    }
  }
  const crudo = obj ? (obj.codigo ?? obj.nombre ?? obj.id) : (estado ?? id);
  if (!fila && crudo != null && lista.length && !avisados.has(String(crudo))) {
    avisados.add(String(crudo));
    console.warn('[observatorio] El backend mandó un estado de reporte que no está en el catálogo estados-reporte:', crudo);
  }
  return fila || null;
}
 
const idEstado = (id, estado) =>
  resolverEstado(id, estado)?.id ?? id ?? (estado && typeof estado === 'object' ? estado.id : undefined) ?? undefined;
 
const codigoEstado = (f) =>
  codigoCanonico(
    resolverEstado(f.estado_reporte_id, f.estado_reporte)?.codigo ??
      (typeof f.estado_reporte === 'string' ? f.estado_reporte : f.estado_reporte?.codigo),
  );
 
/** Un reporte cancelado por el ciudadano trae `cancelado_en` o pasa a un estado "cancelado" del catálogo. */
function marcarCancelado(fila) {
  if (fila.cancelado_en) return;
  const codigo = db.estados_reporte.find((e) => String(e.id) === String(fila.estado_reporte_id))?.codigo;
  if (esCodigoCancelado(codigo)) {
    fila.cancelado_en = fila.actualizado_en || fila.recibido_en || new Date().toISOString();
  }
}
 
/** Relee el reporte al servidor y deja la copia local igual a lo que éste responde. Devuelve el código de estado real. */
// Si el servidor todavía no refleja el cambio (réplica, caché o cola), se reintenta unos segundos antes de rendirse.
const ESPERAS_CONFIRMACION = [0, 600, 1500, 3000];
export const _ajustes = { esperas: ESPERAS_CONFIRMACION }; // las pruebas lo acortan
 
async function verificarEstado(reporteId, esperado = null) {
  let real = null;
  for (const espera of _ajustes.esperas) {
    if (espera) await new Promise((r) => setTimeout(r, espera));
    try {
      const d = await http('GET', `reportes/${reporteId}`);
      deReporteModelo(d);
      const fila = db.reportes.find((x) => x.id === reporteId);
      const e = db.estados_reporte.find((x) => String(x.id) === String(fila?.estado_reporte_id));
      real = e ? codigoCanonico(e.codigo) : null;
    } catch {
      return real; // no se pudo comprobar: se queda con lo que respondió la escritura
    }
    if (!esperado || real === esperado) break;
  }
  return real;
}
 
const conEstado = (r, estado) => ({ ...(r && typeof r === 'object' ? r : {}), _estado_servidor: estado });
 
/** Después de una escritura se refleja el estado nuevo de inmediato; la siguiente lectura del backend manda. */
function fijarEstadoLocal(reporteId, codigo, respuesta) {
  const fila = db.reportes.find((x) => x.id === reporteId);
  if (!fila) return;
  const e =
    resolverEstado(
      respuesta?.estado_reporte_id ?? respuesta?.reporte?.estado_reporte_id,
      respuesta?.estado_reporte ?? respuesta?.reporte?.estado_reporte,
    ) || resolverEstado(null, codigo);
  if (e) fila.estado_reporte_id = e.id;
}
 
function guardarReporte(r) {
  const lat = num(r.latitud);
  const lon = num(r.longitud);
  const local = leerLocal(LOCAL.tipoVia, {});
  const exportados = leerLocal(LOCAL.exportados, {});
  const fila = upsert(
    'reportes',
    {
      ...r,
      latitud: lat ?? undefined,
      longitud: lon ?? undefined,
      ubicacion: lat != null && lon != null ? { type: 'Point', coordinates: [lon, lat] } : undefined,
      recibido_en: r.recibido_en || undefined,
    },
    BASE_REPORTE,
  );
  if (!fila.recibido_en) fila.recibido_en = fila.capturado_en;
  if (!fila.capturado_en) fila.capturado_en = fila.recibido_en;
  if (local[fila.id]) fila.tipo_via_id = local[fila.id];
  if (exportados[fila.id]) fila.exportado_en = exportados[fila.id];
  if (!fila.estado_reporte_id) fila.estado_reporte_id = idPor('estados_reporte', 'recibido');
  marcarCancelado(fila);
  return fila;
}
 
/** Resumen de v_reportes_consolidados: severidad, tipo, prioridad y atención efectivos. */
function efectivo(f) {
  const sevId = resolverSeveridadId(f, db.severidades);
  const prioId =
    f.prioridad_id ??
    idPor('prioridades', f.prioridad) ??
    db.prioridades.find((p) => p.nombre === f.prioridad)?.id ??
    null;
  return {
    severidad_id: sevId ?? null,
    tipo_deterioro_id: f.tipo_deterioro_id ?? null,
    validado:
      !!f.validacion_id ||
      ['aprobado', 'corregido'].includes(f.decision_validacion) ||
      codigoEstado(f) === 'aprobado',
    prioridad_id: prioId,
    puntaje: num(f.puntaje),
    estado_atencion: f.estado_atencion ?? null,
    confianza: conf(f.confianza_ia),
    intervencion_id: f.intervencion_id ?? null,
  };
}
 
function deFilaConsolidada(f, geometria) {
  const coords = geometria?.coordinates;
  const r = guardarReporte({
    id: f.id,
    codigo_local: f.codigo_local,
    usuario_id: f.usuario_id,
    latitud: f.latitud ?? coords?.[1],
    longitud: f.longitud ?? coords?.[0],
    precision_gps_m: num(f.precision_gps_m),
    capturado_en: f.fecha_captura ?? f.capturado_en,
    recibido_en: f.recibido_en,
    via_sector: f.via_sector,
    punto_referencia: f.punto_referencia,
    comuna_id: f.comuna_id,
    barrio_id: f.barrio_id,
    estado_reporte_id: idEstado(f.estado_reporte_id, f.estado_reporte),
    estado_ia: f.estado_ia,
    reporte_principal_id: f.reporte_principal_id,
    actualizado_en: f.actualizado_en,
    cancelado_en:
      f.cancelado_en ?? (esCodigoCancelado(codigoEstado(f)) ? f.actualizado_en || f.recibido_en : undefined),
  });
  r._efectivo = efectivo(f);
  r._efectivo_en = Date.now(); // sello: lo que dice la bandeja es lo más reciente del servidor hasta que se pida el detalle
  if (detalleVigente(`reporte:${r.id}`)) return r;
  if (f.fotografia_id) {
    upsert('fotografias', { id: f.fotografia_id, reporte_id: r.id, es_principal: true }, { _sintetica: true });
    if (f.clasificacion_ia_id) {
      reemplazar(
        'clasificaciones_ia',
        (c) => c.reporte_id === r.id && c._sintetica,
        [
          {
            id: f.clasificacion_ia_id,
            reporte_id: r.id,
            fotografia_id: f.fotografia_id,
            tipo_deterioro_id: r._efectivo.validado ? null : r._efectivo.tipo_deterioro_id,
            severidad_id: r._efectivo.validado ? null : r._efectivo.severidad_id,
            confianza: conf(f.confianza_ia),
            confianza_severidad: conf(f.confianza_severidad_ia),
            procesado_en: r.recibido_en,
            _sintetica: true,
          },
        ],
      );
    }
  }
  if (
    f.intervencion_id &&
    !db.intervenciones_reportes.some((v) => v.intervencion_id === f.intervencion_id && v.reporte_id === r.id)
  ) {
    db.intervenciones_reportes.push({
      id: `${f.intervencion_id}:${r.id}`,
      intervencion_id: f.intervencion_id,
      reporte_id: r.id,
    });
  }
  return r;
}
 
function deReporteModelo(d) {
  const r = guardarReporte({
    id: d.id,
    codigo_local: d.codigo_local,
    dispositivo_id: d.dispositivo_id,
    usuario_id: d.usuario_id,
    latitud: d.latitud,
    longitud: d.longitud,
    precision_gps_m: num(d.precision_gps_m),
    fuente_ubicacion: d.fuente_ubicacion,
    capturado_en: d.fecha_captura ?? d.capturado_en,
    recibido_en: d.recibido_en,
    via_sector: d.via_sector,
    barrio_reportado: d.barrio_reportado,
    punto_referencia: d.punto_referencia,
    comuna_id: d.comuna_id,
    barrio_id: d.barrio_id,
    tipo_deterioro_id: d.tipo_deterioro_id,
    tipo_superficie_id: d.tipo_superficie_id,
    descripcion_ciudadano: d.descripcion_ciudadano,
    estado_reporte_id: idEstado(d.estado_reporte_id, d.estado_reporte),
    estado_ia: d.estado_ia,
    reporte_principal_id: d.reporte_principal_id,
    actualizado_en: d.actualizado_en,
    cancelado_en: d.cancelado_en,
  });
  persona(d.usuario);
  return r;
}
 
function deFoto(f, reporteId) {
  return {
    id: f.id,
    reporte_id: f.reporte_id || reporteId,
    es_principal: !!f.es_principal,
    nombre_archivo: f.nombre_archivo,
    tamano_bytes: num(f.tamano_bytes),
    ancho_px: num(f.ancho_px),
    alto_px: num(f.alto_px),
    tipo_mime: f.tipo_mime,
    exif_latitud: num(f.exif_latitud),
    exif_longitud: num(f.exif_longitud),
    exif_capturado_en: f.exif_fecha_captura ?? f.exif_capturado_en ?? null,
    exif_marca_modelo: f.exif_marca_modelo ?? null,
    exif_orientacion: f.exif_orientacion ?? null,
    distancia_gps_exif_m: num(f.distancia_gps_exif_m),
    hash_sha256: f.hash_sha256 ?? null,
    subida_en: f.subida_en,
    url: f.url ?? undefined,
    _url_vence: f.url ? Date.now() + 12 * 60000 : undefined,
  };
}
 
function deClasificacion(c, reporteId) {
  return {
    id: c.id,
    reporte_id: c.reporte_id || reporteId,
    fotografia_id: c.fotografia_id,
    tipo_deterioro_id: c.tipo_deterioro_id ?? null,
    severidad_id: c.severidad_id ?? null,
    confianza: conf(c.confianza),
    confianza_severidad: conf(c.confianza_severidad),
    resultado_segmentacion: null,
    version_modelo: c.version_modelo,
    procesado_en: c.procesado_en,
  };
}
 
function deValidacion(v) {
  persona(v.usuario);
  const ds = v.deterioros || [];
  const d0 = ds.find((x) => x.tipo_deterioro_id === v.tipo_deterioro_id) || ds[0] || null;
  const largo = d0?.longitud_m != null ? Number(d0.longitud_m) * 100 : null;
  const ancho = d0?.ancho_mm != null ? Number(d0.ancho_mm) / 10 : null;
  const area =
    d0?.area_m2 != null ? Number(d0.area_m2) * 10000 : largo != null && ancho != null ? largo * ancho : null;
  const clasif = v.clasificacion_ia_id ? db.clasificaciones_ia.find((c) => c.id === v.clasificacion_ia_id) : null;
  return {
    id: v.id,
    reporte_id: v.reporte_id,
    usuario_id: v.usuario_id,
    clasificacion_ia_id: v.clasificacion_ia_id ?? null,
    decision: v.decision,
    tipo_deterioro_id: v.tipo_deterioro_id ?? null,
    severidad_id: v.severidad_id ?? null,
    tipo_superficie_id: v.tipo_superficie_id ?? null,
    largo_cm: largo,
    ancho_cm: ancho,
    profundidad_cm: d0?.profundidad_mm != null ? Number(d0.profundidad_mm) / 10 : null,
    area_cm2: area,
    coincide_con_ia:
      clasif?.tipo_deterioro_id && v.tipo_deterioro_id ? clasif.tipo_deterioro_id === v.tipo_deterioro_id : null,
    motivo_rechazo: v.motivo_rechazo ?? null,
    observacion: v.observacion ?? null,
    es_vigente: v.es_vigente !== false,
    validado_en: v.validado_en,
    deterioros: ds,
  };
}
 
function dePriorizacion(p) {
  persona(p.usuario);
  return {
    id: p.id,
    reporte_id: p.reporte_id,
    prioridad_id: p.prioridad_id ?? p.prioridad?.id,
    puntaje: num(p.puntaje),
    criterios: null,
    justificacion: p.justificacion ?? null,
    usuario_id: p.usuario_id,
    es_vigente: p.es_vigente !== false,
    asignada_en: p.asignada_en,
  };
}
 
function deIntervencion(i) {
  persona(i.responsable);
  persona(i.registrada_por);
  const it = upsert(
    'intervenciones',
    {
      id: i.id,
      codigo: i.codigo || undefined,
      tipo_intervencion_id: i.tipo_intervencion_id ?? i.tipo_intervencion?.id,
      estado_intervencion_id: i.estado_intervencion_id ?? i.estado_intervencion?.id,
      descripcion: i.descripcion,
      fecha_programada_inicio: dia(i.fecha_programada_inicio),
      fecha_programada_fin: dia(i.fecha_programada_fin),
      fecha_inicio_real: dia(i.fecha_inicio_real),
      fecha_fin_real: dia(i.fecha_fin_real),
      responsable_usuario_id: i.responsable_usuario_id,
      ejecutor: i.ejecutor,
      usuario_id: i.usuario_id,
      creado_en: i.creado_en,
      actualizado_en: i.actualizado_en,
    },
    {
      codigo: `INT-${String(i.id).slice(0, 8).toUpperCase()}`,
      costo_estimado: null,
      costo_real: null,
      area_intervenida_m2: null,
      observaciones: null,
    },
  );
  if (Array.isArray(i.reportes)) {
    const aprobado = idPor('estados_reporte', 'aprobado');
    for (const r of i.reportes) {
      if (!db.reportes.some((x) => x.id === r.id)) {
        guardarReporte({
          id: r.id,
          codigo_local: r.codigo_local,
          via_sector: r.via_sector,
          punto_referencia: r.punto_referencia,
          comuna_id: r.comuna_id,
          barrio_id: r.barrio_id,
          estado_reporte_id: aprobado,
        });
      }
    }
    reemplazar(
      'intervenciones_reportes',
      (v) => v.intervencion_id === i.id,
      i.reportes.map((r) => ({ id: `${i.id}:${r.id}`, intervencion_id: i.id, reporte_id: r.id })),
    );
  }
  if (Array.isArray(i.historial)) {
    i.historial.forEach((h) => persona(h.usuario));
    reemplazar(
      'intervenciones_historial',
      (h) => h.intervencion_id === i.id,
      i.historial.map((h) => ({
        id: h.id,
        intervencion_id: i.id,
        estado_anterior_id: h.estado_anterior_id ?? h.estado_anterior?.id ?? null,
        estado_nuevo_id: h.estado_nuevo_id ?? h.estado_nuevo?.id,
        usuario_id: h.usuario_id ?? null,
        comentario: h.comentario ?? null,
        cambiado_en: h.cambiado_en,
      })),
    );
  }
  return it;
}
 
/** El backend no guarda el historial de estados del reporte: se arma con lo que sí se sabe. */
function historialDe(r) {
  const est = (c) => idPor('estados_reporte', c);
  const filas = [
    {
      id: `${r.id}:0`,
      reporte_id: r.id,
      estado_anterior_id: null,
      estado_nuevo_id: est('recibido'),
      usuario_id: null,
      comentario: 'Recepción desde la app móvil.',
      cambiado_en: r.recibido_en,
    },
  ];
  const vals = db.validaciones
    .filter((v) => v.reporte_id === r.id && v.validado_en)
    .sort((a, b) => Date.parse(a.validado_en) - Date.parse(b.validado_en));
  const actual = db.estados_reporte.find((e) => e.id === r.estado_reporte_id)?.codigo;
  if (vals.length || actual === 'en_revision') {
    filas.push({
      id: `${r.id}:r`,
      reporte_id: r.id,
      estado_anterior_id: est('recibido'),
      estado_nuevo_id: est('en_revision'),
      usuario_id: vals[0]?.usuario_id ?? null,
      comentario: null,
      cambiado_en: vals[0]?.validado_en || r.actualizado_en || r.recibido_en,
    });
  }
  vals.forEach((v, k) =>
    filas.push({
      id: `${r.id}:v${k}`,
      reporte_id: r.id,
      estado_anterior_id: est('en_revision'),
      estado_nuevo_id: est({ rechazado: 'rechazado', duplicado: 'duplicado' }[v.decision] || 'aprobado'),
      usuario_id: v.usuario_id,
      comentario: v.decision === 'corregido' ? 'Aprobado con correcciones.' : v.motivo_rechazo,
      cambiado_en: v.validado_en,
    }),
  );
  if (actual === 'duplicado') {
    filas.push({
      id: `${r.id}:d`,
      reporte_id: r.id,
      estado_anterior_id: null,
      estado_nuevo_id: est('duplicado'),
      usuario_id: null,
      comentario: 'Marcado como duplicado.',
      cambiado_en: r.actualizado_en || r.recibido_en,
    });
  }
  reemplazar('reportes_historial', (h) => h.reporte_id === r.id, filas);
}
 
// ---------------------------------------------------------------- Cargas por grupo
const puede = (p) => !!perfil?.permisos.has(p);
 
const CATALOGO_BACKEND = {
  tipos_deterioro: 'tipos-deterioro',
  severidades: 'severidades',
  prioridades: 'prioridades',
  tipos_superficie: 'tipos-superficie',
  tipos_intervencion: 'tipos-intervencion',
  estados_reporte: 'estados-reporte',
  estados_intervencion: 'estados-intervencion',
  tipos_documento: 'tipos-documento',
  comunas: 'comunas',
  barrios: 'barrios',
  roles: 'roles',
  permisos: 'permisos',
};
 
const CARGAS = {
  async catalogos() {
    const tablas = Object.keys(CATALOGO_BACKEND);
    // Una sola petición: /catalogos devuelve todas las listas indexadas por su ruta.
    const todos = await http('GET', 'catalogos').catch(() => ({}));
    const res = tablas.map((t) => (todos[CATALOGO_BACKEND[t]] ? listaDe(todos[CATALOGO_BACKEND[t]]) : null));
    tablas.forEach((t, i) => {
      if (res[i]) db[t] = res[i].map((f) => ({ ...f, ...(t === 'comunas' ? { geometria: null } : {}) }));
    });
    // Las pestañas de la bandeja comparan códigos en minúscula y sin tildes ("en_revision", "rechazado"...).
    db.estados_reporte = db.estados_reporte.map((e) => ({ ...e, codigo: codigoCanonico(e.codigo ?? e.nombre) }));
  },
 
  async reportes() {
    const gen = generacion;
    const vistos = new Set();
    let hayListado = false;
    if (puede('reportes.ver_todos')) {
      const filas = await todasLasPaginas('reportes');
      if (gen !== generacion) return; // hubo una escritura mientras se leía: esta copia ya es vieja
      filas.forEach((f) => {
        deFilaConsolidada(f);
        vistos.add(f.id);
      });
      hayListado = true;
    } else if (puede('mapa.ver')) {
      const fc = await http('GET', 'mapa/reportes', { query: { incluir_descartados: 1, limite: 5000 } });
      const feats = fc?.features || [];
      feats.forEach((ft) => {
        deFilaConsolidada(ft.properties || {}, ft.geometry);
        vistos.add(ft.properties?.id);
      });
      hayListado = true;
    }
    let propios = null;
    if (puede('reportes.ver_propios') && perfil) {
      propios = await todasLasPaginas('reportes/mis-reportes').catch(() => null);
      (propios || []).forEach((d) => {
        deReporteModelo(d);
        vistos.add(d.id);
      });
      // Fotos de los propios reportes (el ciudadano no tiene la bandeja con fotografia_id)
      if (!puede('reportes.ver_todos')) {
        await enLotes((propios || []).slice(0, 40), 6, async (r) => {
          const fotos = await http('GET', `reportes/${r.id}/fotografias`).catch(() => null);
          if (fotos) {
            reemplazar(
              'fotografias',
              (x) => x.reporte_id === r.id,
              listaDe(fotos).map((f) => deFoto(f, r.id)),
            );
          }
        });
      }
    }
    // Si falló la lista de "mis reportes" no se puede saber qué es propio y qué sobra: se conservan.
    if (hayListado || propios) marcarFaltantes(vistos, { conservarPropios: !propios && !hayListado });
  },
 
  async intervenciones() {
    if (!puede('intervenciones.ver')) return;
    const lista = await todasLasPaginas('intervenciones');
    lista.forEach(deIntervencion);
    const ids = new Set(lista.map((i) => i.id));
    db.intervenciones = db.intervenciones.filter((i) => ids.has(i.id));
    // El listado no trae los reportes de cada obra: se piden los detalles (en grupos de 6).
    await enLotes(lista.slice(0, 200), 6, async (i) => {
      const d = await http('GET', `intervenciones/${i.id}`).catch(() => null);
      if (d) deIntervencion(d);
    });
  },
 
  async usuarios() {
    if (!puede('usuarios.gestionar')) return;
    const lista = await todasLasPaginas('usuarios');
    for (const u of lista) {
      const { roles, tipo_documento: _td, ...resto } = u;
      upsert('usuarios', { ...resto, _parcial: false });
      reemplazar(
        'usuarios_roles',
        (ur) => ur.usuario_id === u.id,
        (roles || []).map((rol) => ({
          id: `${u.id}:${rol.id}`,
          usuario_id: u.id,
          rol_id: rol.id,
          asignado_por_usuario_id: rol.pivot?.asignado_por_usuario_id ?? null,
          asignado_en: rol.pivot?.asignado_en ?? null,
          revocado_en: rol.pivot?.revocado_en ?? null,
        })),
      );
    }
  },
 
  async roles() {
    const filas = await enLotes(db.roles, 6, (r) => http('GET', `roles/${r.id}`).catch(() => null));
    db.permisos_rol = filas.filter(Boolean).flatMap((r) =>
      (r.permisos || []).map((p) => ({
        id: `${r.id}:${p.id}`,
        rol_id: r.id,
        permiso_id: p.id,
        asignado_en: p.pivot?.asignado_en ?? null,
      })),
    );
  },
 
  async sincronizaciones() {
    if (!puede('reportes.ver_todos')) return;
    const lista = await todasLasPaginas('sincronizaciones', {}, 5);
    db.sincronizaciones = lista.map((s) => {
      persona(s.usuario);
      if (s.dispositivo?.id) {
        upsert(
          'dispositivos',
          {
            id: s.dispositivo.id,
            codigo_instalacion: s.dispositivo.codigo_instalacion,
            plataforma: s.dispositivo.plataforma,
            modelo: s.dispositivo.modelo,
            version_app: s.dispositivo.version_app,
          },
          { primer_registro_en: null, ultimo_envio_en: null },
        );
      }
      const { usuario: _u, dispositivo: _d, ...resto } = s;
      return resto;
    });
  },
 
  async auditoria() {
    if (!puede('auditoria.ver')) return;
    const lista = await todasLasPaginas('auditoria', {}, 5);
    db.auditoria = lista.map((a) => {
      persona(a.usuario);
      const { usuario: _u, ...resto } = a;
      return resto;
    });
  },
};
 
/** Reportes que ya no vienen en el listado (borrados o cancelados en el backend) salen de la copia. */
function marcarFaltantes(vistos, { conservarPropios = false } = {}) {
  db.reportes = db.reportes.filter(
    (r) =>
      vistos.has(r.id) ||
      (conservarPropios && r.usuario_id === perfil?.usuario?.id) ||
      detalleVigente(`reporte:${r.id}`) ||
      db.intervenciones_reportes.some((v) => v.reporte_id === r.id),
  );
}
 
function asegurar(nombre) {
  const g = grupos.get(nombre);
  if (g && ((g.promesa && !g.listo) || Date.now() < g.vence)) return g.promesa;
  const nuevo = { vence: 0, listo: false, promesa: null };
  nuevo.promesa = CARGAS[nombre]()
    .then(() => {
      nuevo.listo = true;
      nuevo.vence = Date.now() + TTL_GRUPO;
    })
    .catch((e) => {
      grupos.delete(nombre);
      throw e;
    });
  grupos.set(nombre, nuevo);
  return nuevo.promesa;
}
 
function detalleVigente(clave) {
  const d = detalles.get(clave);
  return !!d && d.listo && Date.now() < d.vence;
}
 
function asegurarDetalle(clave, fn) {
  const d = detalles.get(clave);
  if (d && (!d.listo || Date.now() < d.vence)) return d.promesa;
  const nuevo = { vence: 0, listo: false, promesa: null };
  nuevo.promesa = fn()
    .then(() => {
      nuevo.listo = true;
      nuevo.vence = Date.now() + TTL_DETALLE;
    })
    .catch((e) => {
      detalles.delete(clave);
      throw e;
    });
  detalles.set(clave, nuevo);
  return nuevo.promesa;
}
 
const asegurarReporte = (id) =>
  asegurarDetalle(`reporte:${id}`, async () => {
    const d = await http('GET', `reportes/${id}`);
    const r = deReporteModelo(d);
    const [fotos, vals, prios] = await Promise.all([
      http('GET', `reportes/${id}/fotografias`).catch(() => null),
      puede('reportes.ver_todos') ? http('GET', `reportes/${id}/validaciones`).catch(() => null) : null,
      puede('priorizacion.ver') ? http('GET', `reportes/${id}/priorizaciones`).catch(() => null) : null,
    ]);
 
    if (fotos) {
      reemplazar(
        'fotografias',
        (f) => f.reporte_id === id,
        listaDe(fotos).map((f) => deFoto(f, id)),
      );
    } else if (d.fotografia_principal) {
      reemplazar('fotografias', (f) => f.reporte_id === id, [deFoto(d.fotografia_principal, id)]);
    }
 
    if (d.ultima_clasificacion_ia) {
      reemplazar('clasificaciones_ia', (c) => c.reporte_id === id, [deClasificacion(d.ultima_clasificacion_ia, id)]);
    } else {
      reemplazar('clasificaciones_ia', (c) => c.reporte_id === id, []);
    }
 
    if (vals) {
      reemplazar(
        'validaciones',
        (v) => v.reporte_id === id,
        listaDe(vals).map(deValidacion),
      );
    } else if (d.validacion_vigente) {
      reemplazar('validaciones', (v) => v.reporte_id === id, [
        deValidacion({ ...d.validacion_vigente, es_vigente: true }),
      ]);
    } else {
      reemplazar('validaciones', (v) => v.reporte_id === id, []);
    }
 
    if (prios) {
      reemplazar(
        'priorizaciones',
        (p) => p.reporte_id === id,
        listaDe(prios).map(dePriorizacion),
      );
    } else if (d.priorizacion_vigente) {
      reemplazar('priorizaciones', (p) => p.reporte_id === id, [
        dePriorizacion({ ...d.priorizacion_vigente, es_vigente: true }),
      ]);
    }
 
    if (Array.isArray(d.intervenciones)) {
      d.intervenciones.forEach((i) => deIntervencion({ ...i, reportes: undefined, historial: undefined }));
      for (const i of d.intervenciones) {
        if (!db.intervenciones_reportes.some((v) => v.intervencion_id === i.id && v.reporte_id === id)) {
          db.intervenciones_reportes.push({ id: `${i.id}:${id}`, intervencion_id: i.id, reporte_id: id });
        }
      }
    }
 
    // Ya hay datos detallados: el resumen de la bandeja solo queda como respaldo.
    historialDe(r);
    const fila = db.reportes.find((x) => x.id === id);
    if (fila) fila._detalle_en = Date.now();
  });
 
const asegurarIntervencion = (id) =>
  asegurarDetalle(`intervencion:${id}`, async () => {
    const [d, ev] = await Promise.all([
      http('GET', `intervenciones/${id}`),
      http('GET', `intervenciones/${id}/evidencias`).catch(() => null),
    ]);
    deIntervencion(d);
    if (ev) {
      const filas = Object.entries(ev).flatMap(([momento, lista]) =>
        (Array.isArray(lista) ? lista : []).map((e) => {
          persona(e.usuario);
          return {
            id: e.id,
            intervencion_id: id,
            reporte_id: e.reporte_id ?? null,
            momento: e.momento || momento,
            nombre_archivo: e.nombre_archivo,
            url_almacenamiento: null,
            hash_sha256: null,
            tamano_bytes: num(e.tamano_bytes),
            tipo_mime: e.tipo_mime,
            latitud: num(e.latitud),
            longitud: num(e.longitud),
            descripcion: e.descripcion ?? null,
            tomada_en: e.tomada_en ?? null,
            usuario_id: e.usuario_id,
            subida_en: e.subida_en,
            url: e.url ?? null,
            _demo_tipo: null,
          };
        }),
      );
      reemplazar('evidencias_intervencion', (e) => e.intervencion_id === id, filas);
    }
  });
 
// ---------------------------------------------------------------- Fotos con URL temporal
const urlsFoto = new Map();
 
export async function urlFotografia(id) {
  const f = db.fotografias.find((x) => x.id === id);
  if (f?.url && f._url_vence > Date.now()) return f.url;
  const c = urlsFoto.get(id);
  if (c && c.vence > Date.now()) return c.promesa;
  const promesa = http('GET', `fotografias/${id}`).then((r) => r?.url || null);
  urlsFoto.set(id, { vence: Date.now() + 12 * 60000, promesa });
  promesa.catch(() => urlsFoto.delete(id));
  return promesa;
}
 
// ---------------------------------------------------------------- Lecturas
function necesidades(url) {
  const p = url.split('?')[0].split('/').filter(Boolean);
  const n = { grupos: [], reporte: null, intervencion: null };
  switch (p[0]) {
    case 'dashboard':
    case 'mapa':
    case 'informes':
    case 'priorizaciones':
      n.grupos.push('reportes', 'intervenciones');
      break;
    case 'reportes':
      n.grupos.push('reportes');
      if (!p[1]) {
        n.grupos.push('intervenciones');
      } else if (p[1] !== 'mis-reportes') {
        n.reporte = p[1];
        if (p[2] === 'sincronizaciones') n.grupos.push('sincronizaciones');
        if (p[2] === 'cercanos' || p[2] === 'puntaje') n.grupos.push('intervenciones');
      }
      break;
    case 'intervenciones':
      n.grupos.push('reportes', 'intervenciones');
      if (p[1]) n.intervencion = p[1];
      break;
    case 'sincronizaciones':
      n.grupos.push('sincronizaciones');
      break;
    case 'auditoria':
      n.grupos.push('auditoria');
      break;
    case 'usuarios':
      n.grupos.push('usuarios', 'reportes');
      break;
    case 'responsables':
      n.grupos.push('usuarios', 'intervenciones');
      break;
    case 'permisos-rol':
      n.grupos.push('roles');
      break;
    case 'barrios':
    case 'comunas':
      n.grupos.push('reportes');
      break;
    default:
      break;
  }
  return n;
}
 
export async function solicitar(metodo, url, { query = {}, body = null } = {}) {
  if (metodo === 'GET' && url === 'me') {
    await obtenerPerfil(true);
    return perfilParaVista();
  }
  await obtenerPerfil();
  if (metodo !== 'GET') {
    const r = await escribir(metodo, url, body || {});
    if (!url.startsWith('deterioros/')) setTimeout(() => almacen.notificar(), 0);
    return r;
  }
  const n = necesidades(url);
  await Promise.all(n.grupos.map(asegurar));
  if (n.reporte) await asegurarReporte(n.reporte);
  if (n.intervencion) await asegurarIntervencion(n.intervencion);
  if (url.startsWith('fotografias/')) {
    const id = url.split('/')[1];
    const f = await http('GET', `fotografias/${id}`);
    upsert('fotografias', deFoto(f, f.reporte_id));
  }
  return ejecutarRuta(db, perfil.usuario, perfil.rolesFilas, perfil.permisos, 'GET', url, { query });
}
 
// ---------------------------------------------------------------- Escrituras
function vencer(nombres, { reporte, intervencion } = {}) {
  generacion++;
  for (const n of [...nombres, 'auditoria']) grupos.delete(n);
  if (reporte) [].concat(reporte).forEach((id) => detalles.delete(`reporte:${id}`));
  if (intervencion) detalles.delete(`intervencion:${intervencion}`);
}
 
/** Pasa las medidas del formulario (cm) a las del deterioro del backend (INVÍAS: m, mm, m²). */
function deteriorosDe(b) {
  const largo = numONulo(b.largo_cm);
  const ancho = numONulo(b.ancho_cm);
  const prof = numONulo(b.profundidad_cm);
  return [
    definidos({
      tipo_deterioro_id: numONulo(b.tipo_deterioro_id),
      severidad_id: numONulo(b.severidad_id) ?? undefined,
      longitud_m: largo != null ? largo / 100 : undefined,
      ancho_mm: ancho != null ? ancho * 10 : undefined,
      profundidad_mm: prof != null ? prof * 10 : undefined,
      area_m2: largo != null && ancho != null ? Math.round((largo * ancho) / 100) / 100 : undefined,
      cantidad: numONulo(b.cantidad) ?? undefined,
      diametro_max_mm: numONulo(b.diametro_max_mm) ?? undefined,
      longitud_afectada_pct: numONulo(b.longitud_afectada_pct) ?? undefined,
    }),
  ];
}
 
async function blobDe(b) {
  if (b._archivo instanceof Blob) return b._archivo;
  if (typeof b._demo_imagen === 'string' && b._demo_imagen.startsWith('data:')) {
    return (await fetch(b._demo_imagen)).blob();
  }
  throw new ErrorApi(422, 'Elige una imagen para cargar.', { archivo: ['Elige un archivo de imagen.'] });
}
 
const CATALOGO_RUTA_REAL = {
  'tipos-deterioro': 'tipos-deterioro',
  'tipos-documento': 'tipos-documento',
  'tipos-superficie': 'tipos-superficie',
  severidades: 'severidades',
  prioridades: 'prioridades',
  'tipos-intervencion': 'tipos-intervencion',
  'estados-reporte': 'estados-reporte',
  'estados-intervencion': 'estados-intervencion',
  comunas: 'comunas',
  barrios: 'barrios',
  roles: 'roles',
  permisos: 'permisos',
};
 
/**
 * Deja la validación recién guardada como la vigente en la copia local, sin esperar a que se vuelva a pedir
 * el detalle. Así el mapa y los listados no siguen mostrando la severidad anterior o la de la IA.
 * Cuando se recarga el detalle del reporte, esta fila se reemplaza por la que devuelve el servidor.
 */
function aplicarValidacionLocal(reporteId, b, respuesta) {
  const sevId = numONulo(b.severidad_id);
  if (b.decision === 'rechazado' || sevId == null) return;
  const resp = respuesta?.validacion || respuesta || {};
  db.validaciones.forEach((v) => {
    if (v.reporte_id === reporteId) v.es_vigente = false;
  });
  db.validaciones.push({
    id: resp.id ?? `local:${reporteId}:${Date.now()}`,
    reporte_id: reporteId,
    usuario_id: perfil?.usuario?.id ?? null,
    clasificacion_ia_id: nulo(b.clasificacion_ia_id),
    decision: b.decision,
    tipo_deterioro_id: numONulo(b.tipo_deterioro_id),
    severidad_id: sevId,
    tipo_superficie_id: numONulo(b.tipo_superficie_id),
    largo_cm: numONulo(b.largo_cm),
    ancho_cm: numONulo(b.ancho_cm),
    profundidad_cm: numONulo(b.profundidad_cm),
    area_cm2: null,
    coincide_con_ia: null,
    motivo_rechazo: null,
    observacion: nulo(b.observacion),
    es_vigente: true,
    validado_en: resp.validado_en || new Date().toISOString(),
    deterioros: [],
    _local: true,
  });
  const fila = db.reportes.find((x) => x.id === reporteId);
  if (fila) fila._detalle_en = Date.now();
}
 
async function escribir(metodo, url, b) {
  const p = url.split('?')[0].split('/').filter(Boolean);
  const [a0, a1, a2, a3] = p;
 
  // --- Reportes
  if (a0 === 'reportes' && a2 === 'revision') {
    const r = await http('POST', `reportes/${a1}/revision`);
    fijarEstadoLocal(a1, 'en_revision', r);
    const real = await verificarEstado(a1);
    vencer(['reportes'], { reporte: a1 });
    return conEstado(r, real);
  }
 
  if (a0 === 'reportes' && a2 === 'duplicado') {
    const r = await http('POST', `reportes/${a1}/duplicado`, { cuerpo: { reporte_principal_id: b.reporte_principal_id } });
    fijarEstadoLocal(a1, 'duplicado', r);
    const real = await verificarEstado(a1, 'duplicado');
    vencer(['reportes'], { reporte: [a1, b.reporte_principal_id] });
    return conEstado(r, real);
  }
 
  if (a0 === 'reportes' && a2 === 'restaurar') {
    const r = await http('POST', `reportes/${a1}/restaurar`);
    fijarEstadoLocal(a1, 'en_revision', r);
    db.validaciones.forEach((v) => {
      if (v.reporte_id === a1) v.es_vigente = false;
    });
    const real = await verificarEstado(a1, 'en_revision');
    vencer(['reportes'], { reporte: a1 });
    return conEstado(r, real);
  }
 
  if (a0 === 'reportes' && a2 === 'validaciones') {
    if (b.decision === 'duplicado') return escribir('POST', `reportes/${a1}/duplicado`, b);
    if (b.tipo_via_id) {
      const m = leerLocal(LOCAL.tipoVia, {});
      m[a1] = Number(b.tipo_via_id);
      guardarLocal(LOCAL.tipoVia, m);
    }
    const cuerpo = definidos({
      decision: b.decision,
      clasificacion_ia_id: nulo(b.clasificacion_ia_id) ?? undefined,
      tipo_superficie_id: numONulo(b.tipo_superficie_id) ?? undefined,
      motivo_rechazo: b.decision === 'rechazado' ? b.motivo_rechazo : undefined,
      observacion: nulo(b.observacion) ?? undefined,
      deterioros: b.decision === 'rechazado' ? undefined : deteriorosDe(b),
    });
    const r = await http('POST', `reportes/${a1}/validaciones`, { cuerpo });
    aplicarValidacionLocal(a1, b, r);
    fijarEstadoLocal(a1, b.decision === 'rechazado' ? 'rechazado' : 'aprobado', r);
    const real = await verificarEstado(a1, b.decision === 'rechazado' ? 'rechazado' : 'aprobado');
    vencer(['reportes'], { reporte: a1 });
    return conEstado(r, real);
  }
 
  if (a0 === 'reportes' && a2 === 'priorizacion') {
    const r = await http('POST', `reportes/${a1}/priorizacion`, {
      cuerpo: definidos({
        prioridad_id: Number(b.prioridad_id),
        puntaje: numONulo(b.puntaje) ?? undefined,
        justificacion: nulo(b.justificacion) ?? undefined,
      }),
    });
    vencer(['reportes'], { reporte: a1 });
    return r;
  }
 
  if (a0 === 'reportes' && a1 === 'exportar') {
    // El backend no guarda la marca de "exportado": queda en este navegador.
    const m = leerLocal(LOCAL.exportados, {});
    let n = 0;
    for (const id of b.ids || []) {
      if (!m[id]) {
        m[id] = new Date().toISOString();
        n++;
      }
    }
    guardarLocal(LOCAL.exportados, m);
    for (const r of db.reportes) if (m[r.id]) r.exportado_en = m[r.id];
    return { exportados: n, _local: true };
  }
 
  if (a0 === 'deterioros' && a1 === 'sugerir-gravedad') {
    const d = deteriorosDe(b)[0];
    return http('POST', 'deterioros/sugerir-gravedad', {
      cuerpo: definidos({ ...d, severidad_id: undefined, longitud_m: undefined, ancho_mm: undefined }),
    });
  }
 
  // --- Intervenciones
  if (a0 === 'intervenciones' && !a1 && metodo === 'POST') {
    const r = await http('POST', 'intervenciones', {
      cuerpo: definidos({
        tipo_intervencion_id: numONulo(b.tipo_intervencion_id),
        descripcion: nulo(b.descripcion) ?? undefined,
        fecha_programada_inicio: nulo(b.fecha_programada_inicio) ?? undefined,
        fecha_programada_fin: nulo(b.fecha_programada_fin) ?? undefined,
        responsable_usuario_id: nulo(b.responsable_usuario_id) ?? undefined,
        ejecutor: nulo(b.ejecutor) ?? undefined,
        reportes: b.reportes,
      }),
    });
    vencer(['reportes', 'intervenciones'], { reporte: b.reportes });
    return r;
  }
 
  if (a0 === 'intervenciones' && a1 && !a2 && (metodo === 'PATCH' || metodo === 'PUT')) {
    const cuerpo = {};
    for (const k of [
      'tipo_intervencion_id',
      'descripcion',
      'fecha_programada_inicio',
      'fecha_programada_fin',
      'responsable_usuario_id',
      'ejecutor',
    ]) {
      if (k in b) cuerpo[k] = k === 'tipo_intervencion_id' ? numONulo(b[k]) : nulo(b[k]);
    }
    const r = await http('PUT', `intervenciones/${a1}`, { cuerpo });
    vencer(['intervenciones'], { intervencion: a1 });
    return r;
  }
 
  if (a0 === 'intervenciones' && a2 === 'estado') {
    // Las fechas programadas se guardan antes de pasar a "programada" (el backend lo exige).
    const fechas = {};
    for (const k of ['fecha_programada_inicio', 'fecha_programada_fin']) if (b[k]) fechas[k] = b[k];
    if (Object.keys(fechas).length) await http('PUT', `intervenciones/${a1}`, { cuerpo: fechas });
    const r = await http('POST', `intervenciones/${a1}/estado`, {
      cuerpo: definidos({ estado: b.estado, comentario: nulo(b.comentario) ?? undefined }),
    });
    vencer(['reportes', 'intervenciones'], { intervencion: a1 });
    return r;
  }
 
  if (a0 === 'intervenciones' && a2 === 'reportes' && metodo === 'POST') {
    const r = await http('POST', `intervenciones/${a1}/reportes`, { cuerpo: { reportes: b.reportes || [b.reporte_id] } });
    vencer(['reportes', 'intervenciones'], { intervencion: a1 });
    return r;
  }
 
  if (a0 === 'intervenciones' && a2 === 'reportes' && metodo === 'DELETE') {
    const r = await http('DELETE', `intervenciones/${a1}/reportes/${a3}`);
    vencer(['reportes', 'intervenciones'], { intervencion: a1, reporte: a3 });
    return r;
  }
 
  if (a0 === 'intervenciones' && a2 === 'evidencias') {
    const form = new FormData();
    const blob = await blobDe(b);
    form.append('foto', blob, b.nombre_archivo || 'evidencia.jpg');
    form.append('momento', b.momento);
    for (const k of ['reporte_id', 'descripcion', 'tomada_en', 'latitud', 'longitud']) {
      if (b[k] !== undefined && b[k] !== null && b[k] !== '') form.append(k, b[k]);
    }
    const r = await http('POST', `intervenciones/${a1}/evidencias`, { formulario: form });
    vencer([], { intervencion: a1 });
    return r;
  }
 
  // --- Usuarios
  if (a0 === 'usuarios' && !a1 && metodo === 'POST') {
    const r = await http('POST', 'usuarios', {
      cuerpo: definidos({
        nombres: b.nombres,
        apellidos: b.apellidos,
        correo: b.correo,
        telefono: nulo(b.telefono) ?? undefined,
        entidad: nulo(b.entidad) ?? undefined,
        matricula_profesional: nulo(b.matricula_profesional) ?? undefined,
        roles: b.roles,
      }),
    });
    vencer(['usuarios']);
    return r;
  }
 
  if (a0 === 'usuarios' && a1 && !a2 && (metodo === 'PATCH' || metodo === 'PUT')) {
    const cuerpo = {};
    for (const k of ['nombres', 'apellidos', 'telefono', 'entidad', 'matricula_profesional', 'activo']) {
      if (k in b) cuerpo[k] = k === 'activo' ? !!b[k] : nulo(b[k]);
    }
    const r = await http('PUT', `usuarios/${a1}`, { cuerpo });
    vencer(['usuarios']);
    return r;
  }
 
  if (a0 === 'usuarios' && a2 === 'aprobar') {
    await http('PUT', `usuarios/${a1}`, { cuerpo: { activo: true } });
    const tieneRol = db.usuarios_roles.some((ur) => ur.usuario_id === a1 && !ur.revocado_en);
    if (!tieneRol) await http('PUT', `usuarios/${a1}/roles`, { cuerpo: { roles: ['ciudadano'] } });
    vencer(['usuarios']);
    return { id: a1, activo: true };
  }
 
  if (a0 === 'usuarios' && a2 === 'roles') {
    const r = await http('PUT', `usuarios/${a1}/roles`, { cuerpo: { roles: b.roles } });
    vencer(['usuarios']);
    return r;
  }
 
  if (a0 === 'usuarios' && a1 && metodo === 'DELETE') {
    await http('DELETE', `usuarios/${a1}`);
    vencer(['usuarios']);
    db.usuarios = db.usuarios.filter((u) => u.id !== a1);
    return null;
  }
 
  // --- Roles, parámetros y catálogos
  if (a0 === 'roles' && a2 === 'permisos') {
    const r = await http('PUT', `roles/${a1}/permisos`, { cuerpo: { permisos: b.permisos } });
    vencer(['roles']);
    perfil = null;
    return r;
  }
 
  // Eliminar un rol. Debe ir ANTES de la rama genérica de catálogos: 'roles' también está
  // en CATALOGO_RUTA_REAL, y allí cualquier método distinto de POST se enviaba como PATCH.
  if (a0 === 'roles' && a1 && !a2 && metodo === 'DELETE') {
    await http('DELETE', `roles/${a1}`);
    vencer(['catalogos', 'roles']);
    perfil = null;
    db.roles = db.roles.filter((r) => String(r.id) !== String(a1));
    db.permisos_rol = db.permisos_rol.filter((pr) => String(pr.rol_id) !== String(a1));
    return null;
  }
 
  if (a0 === 'parametros' && a1) {
    const fila = db.parametros_sistema.find((x) => String(x.id) === a1);
    if (!fila) throw new ErrorApi(404, 'Parámetro no encontrado.');
    fila.valor = String(b.valor);
    fila.actualizado_por_usuario_id = perfil.usuario.id;
    fila.actualizado_en = new Date().toISOString();
    const m = leerLocal(LOCAL.parametros, {});
    m[fila.codigo] = {
      valor: fila.valor,
      actualizado_por_usuario_id: fila.actualizado_por_usuario_id,
      actualizado_en: fila.actualizado_en,
    };
    guardarLocal(LOCAL.parametros, m);
    return fila;
  }
 
  if (a0 === 'tipos-via') {
    // Tipos de vía: el backend todavía no tiene la tabla; se editan solo en este navegador.
    if (metodo === 'POST') {
      const fila = {
        id: Math.max(0, ...db.tipos_via.map((f) => f.id)) + 1,
        codigo: b.codigo,
        nombre: b.nombre,
        descripcion: b.descripcion || null,
        nivel: numONulo(b.nivel),
        activo: true,
        _local: true,
      };
      db.tipos_via.push(fila);
      return fila;
    }
    const fila = db.tipos_via.find((f) => String(f.id) === a1);
    if (fila) {
      Object.assign(
        fila,
        definidos({
          nombre: b.nombre,
          descripcion: b.descripcion,
          nivel: b.nivel === undefined ? undefined : numONulo(b.nivel),
          activo: b.activo,
        }),
      );
    }
    return fila;
  }
 
  if (CATALOGO_RUTA_REAL[a0]) {
    // Los catálogos solo se crean (POST) o se editan (PATCH/PUT). Cualquier otro método se rechaza
    // en vez de convertirse en un PATCH vacío que "funciona" sin hacer nada.
    if (metodo !== 'POST' && metodo !== 'PATCH' && metodo !== 'PUT') {
      throw new ErrorApi(501, `Esta acción (${metodo} ${url}) todavía no está conectada al backend.`);
    }
    const ruta = CATALOGO_RUTA_REAL[a0];
    const cuerpo = definidos({
      codigo: b.codigo,
      nombre: b.nombre,
      descripcion: b.descripcion,
      nivel: b.nivel === undefined ? undefined : numONulo(b.nivel),
      activo: b.activo,
      activa: b.activa,
    });
    const r = metodo === 'POST' ? await http('POST', ruta, { cuerpo }) : await http('PATCH', `${ruta}/${a1}`, { cuerpo });
    vencer(['catalogos', 'roles']);
    perfil = null;
    return r;
  }
 
  throw new ErrorApi(501, `Esta acción (${metodo} ${url}) todavía no está conectada al backend.`);
}
 
// ---------------------------------------------------------------- Sesión
export const auth = {
  usuarioId: () => supabaseAuth.usuarioId(),
  async iniciarSesion(correo, contrasena) {
    reiniciar();
    await supabaseAuth.iniciarSesion(correo, contrasena);
  },
  async registrar(datos) {
    return supabaseAuth.registrar(datos);
  },
  async recuperar(correo) {
    return supabaseAuth.recuperar(correo);
  },
  async cambiarContrasena(c) {
    return supabaseAuth.cambiarContrasena(c);
  },
  cerrarSesion() {
    reiniciar();
    supabaseAuth.cerrarSesion();
  },
};
 
