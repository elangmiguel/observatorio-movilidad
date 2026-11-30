// Equivalentes en JavaScript de las vistas de apoyo del diccionario (sección H):
// v_reportes_consolidados, vm_dashboard_resumen, vm_distribucion_territorial y vm_concentracion_danos.

import { severidadEfectiva, tipoEfectivo } from '../models/severidadEfectiva.js';
import { agruparDBSCAN, distanciaM } from '../data/util.js';

export function indices(db) {
  const porId = (t) => new Map(db[t].map((x) => [x.id, x]));
  const agrupar = (t, campo, filtro = () => true) => {
    const m = new Map();
    for (const x of db[t]) if (filtro(x)) { const k = x[campo]; if (!m.has(k)) m.set(k, []); m.get(k).push(x); }
    return m;
  };
  return {
    usuarios: porId('usuarios'),
    comunas: porId('comunas'),
    barrios: porId('barrios'),
    tipos_deterioro: porId('tipos_deterioro'),
    severidades: porId('severidades'),
    estados_reporte: porId('estados_reporte'),
    tipos_superficie: porId('tipos_superficie'),
    tipos_via: porId('tipos_via'),
    prioridades: porId('prioridades'),
    tipos_intervencion: porId('tipos_intervencion'),
    estados_intervencion: porId('estados_intervencion'),
    dispositivos: porId('dispositivos'),
    intervenciones: porId('intervenciones'),
    fotosPorReporte: agrupar('fotografias', 'reporte_id'),
    clasifPorFoto: agrupar('clasificaciones_ia', 'fotografia_id'),
    validacionVigente: new Map(db.validaciones.filter((v) => v.es_vigente).map((v) => [v.reporte_id, v])),
    prioridadVigente: new Map(db.priorizaciones.filter((p) => p.es_vigente).map((p) => [p.reporte_id, p])),
    intervencionesPorReporte: agrupar('intervenciones_reportes', 'reporte_id'),
  };
}

// Si el catálogo de severidades no trae "nivel" (1 baja, 2 media, 3 alta), se deduce del código o del nombre.
const NIVEL_POR_TEXTO = { baja: 1, leve: 1, media: 2, moderada: 2, alta: 3, grave: 3, severa: 3 };
const conNivel = (sev) => {
  if (!sev) return null;
  const n = Number(sev.nivel);
  if (Number.isFinite(n) && n > 0) return sev;
  const t = String(sev.codigo || sev.nombre || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
  return { ...sev, nivel: NIVEL_POR_TEXTO[t] ?? null };
};

const ultimo = (lista, campo) => (lista && lista.length ? [...lista].sort((a, b) => Date.parse(b[campo]) - Date.parse(a[campo]))[0] : null);

export function parametro(db, codigo, defecto) {
  const p = db.parametros_sistema.find((x) => x.codigo === codigo);
  if (!p) return defecto;
  return p.tipo_dato === 'entero' || p.tipo_dato === 'decimal' ? Number(p.valor) : p.valor;
}

/** v_reportes_consolidados: cada reporte con su foto principal, IA, validación, prioridad e intervención. */
export function consolidar(db, r, ix = indices(db)) {
  const estadoInt = (i) => ix.estados_intervencion.get(i?.estado_intervencion_id) || { codigo: 'pendiente', nombre: 'Pendiente' };
  const fotos = ix.fotosPorReporte.get(r.id) || [];
  const foto = fotos.find((f) => f.es_principal) || fotos[0] || null;
  const clasificacion = foto ? ultimo(ix.clasifPorFoto.get(foto.id), 'procesado_en') : null;
  const validacion = ix.validacionVigente.get(r.id) || null;
  // En modo real, la bandeja del backend trae ya resueltos severidad, tipo, prioridad y atención
  // (v_reportes_consolidados). Se usan cuando todavía no se pidió el detalle del reporte.
  const ef = r._efectivo || null;
  const priorizacion = ix.prioridadVigente.get(r.id) || (ef?.prioridad_id ? { reporte_id: r.id, prioridad_id: ef.prioridad_id, puntaje: ef.puntaje, es_vigente: true, asignada_en: null, _resumen: true } : null);
  const vinculos = ix.intervencionesPorReporte.get(r.id) || [];
  const intervs = vinculos.map((v) => ix.intervenciones.get(v.intervencion_id)).filter(Boolean);
  const intervencion =
    intervs.filter((i) => estadoInt(i).codigo !== 'cancelada').sort((a, b) => Date.parse(b.creado_en) - Date.parse(a.creado_en))[0] ||
    intervs[0] || null;
  const estado = ix.estados_reporte.get(r.estado_reporte_id) || { codigo: 'recibido', nombre: 'Recibido' };

  // Severidad y tipo efectivos: una sola regla (models/severidadEfectiva.js)
  const base = { bandeja: ef, bandejaEn: r._efectivo_en, detalleEn: r._detalle_en, validacion, clasificacion };
  const sev = severidadEfectiva(base);
  const tipo = tipoEfectivo({ ...base, respaldo: r.tipo_deterioro_id });
  const severidad_id = sev.id;
  const fuente_severidad = sev.fuente;
  const tipo_deterioro_id = tipo.id;
  const fuente_tipo = tipo.fuente === 'validada' ? 'validado' : tipo.fuente;

  const umbralGps = parametro(db, 'gps.precision_maxima_m', 20);
  const umbralExif = parametro(db, 'exif.distancia_maxima_m', 50);
  const umbralIa = parametro(db, 'ia.umbral_confianza', 0.7);
  const alertas = [];
  if (r.estado_completitud === 'incompleto') alertas.push({ codigo: 'incompleto', texto: 'Formulario incompleto' });
  if (r.precision_gps_m != null && r.precision_gps_m > umbralGps) alertas.push({ codigo: 'gps', texto: `GPS impreciso (${Math.round(r.precision_gps_m)} m)` });
  if (foto?.distancia_gps_exif_m != null && foto.distancia_gps_exif_m > umbralExif) alertas.push({ codigo: 'exif', texto: `Foto tomada a ${Math.round(foto.distancia_gps_exif_m)} m del punto` });
  if (clasificacion && clasificacion.confianza != null && clasificacion.confianza < umbralIa && !validacion && !ef?.validado) alertas.push({ codigo: 'confianza', texto: 'Confianza de IA baja' });
  if (r.fuente_ubicacion === 'manual') alertas.push({ codigo: 'manual', texto: 'Ubicación escrita a mano' });

  const usuario = ix.usuarios.get(r.usuario_id);
  return {
    ...r,
    estado: estado.codigo,
    estado_nombre: estado.nombre,
    comuna: ix.comunas.get(r.comuna_id)?.nombre ?? null,
    barrio: ix.barrios.get(r.barrio_id)?.nombre ?? null,
    reportante: usuario ? `${usuario.nombres} ${usuario.apellidos}` : null,
    foto,
    total_fotos: fotos.length,
    clasificacion,
    validacion,
    priorizacion,
    prioridad: priorizacion ? ix.prioridades.get(priorizacion.prioridad_id) : null,
    intervencion: intervencion
      ? { id: intervencion.id, codigo: intervencion.codigo, estado: estadoInt(intervencion).codigo, estado_nombre: estadoInt(intervencion).nombre }
      : null,
    severidad_id,
    severidad: severidad_id ? conNivel(ix.severidades.get(severidad_id)) : null,
    fuente_severidad,
    tipo_deterioro_id_efectivo: tipo_deterioro_id,
    tipo_deterioro: tipo_deterioro_id ? ix.tipos_deterioro.get(tipo_deterioro_id) : null,
    fuente_tipo,
    tipo_via: r.tipo_via_id ? ix.tipos_via.get(r.tipo_via_id) : null,
    estado_atencion: intervencion || !ef ? estadoAtencion(estado.codigo, intervencion ? estadoInt(intervencion).codigo : null) : (estado.codigo === 'aprobado' ? ef.estado_atencion || 'sin_intervencion' : null),
    alertas,
  };
}

/** Estado de atención (se deduce de la intervención vinculada). */
export function estadoAtencion(estadoReporte, estadoIntervencion) {
  if (estadoReporte !== 'aprobado') return null;
  if (!estadoIntervencion || estadoIntervencion === 'cancelada') return 'sin_intervencion';
  return estadoIntervencion;
}

export const ESTADOS_ATENCION = [
  ['sin_intervencion', 'Sin intervención'],
  ['pendiente', 'Pendiente'],
  ['programada', 'Programada'],
  ['en_ejecucion', 'En ejecución'],
  ['finalizada', 'Finalizada'],
];

/** Reportes que cuentan en indicadores: excluye cancelados, eliminados y duplicados. */
export const cuentaEnIndicadores = (c) => !c.cancelado_en && !c.eliminado_en && c.estado !== 'duplicado';

export function concentracion(db, reportes) {
  const radio = parametro(db, 'mapa.radio_agrupacion_m', 30);
  const puntos = reportes.map((r) => ({ id: r.id, lat: r.latitud, lon: r.longitud }));
  const grupos = agruparDBSCAN(puntos, radio, 2);
  const tam = new Map();
  for (const g of grupos.values()) tam.set(g, (tam.get(g) || 0) + 1);
  return { grupos, tam, radio, de: (id) => (grupos.has(id) ? tam.get(grupos.get(id)) : 1) };
}

export function cercanos(db, reporte, radio = 40) {
  return db.reportes
    .filter((r) => r.id !== reporte.id && !r.eliminado_en && !r.cancelado_en)
    .map((r) => ({ r, d: distanciaM(reporte.latitud, reporte.longitud, r.latitud, r.longitud) }))
    .filter((x) => x.d <= radio)
    .sort((a, b) => a.d - b.d);
}
