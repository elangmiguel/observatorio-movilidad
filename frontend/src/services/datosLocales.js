// Lo que el backend todavía no guarda (parámetros, tipos de vía, exportados) se conserva solo en este navegador.

import { CATALOGOS } from '../data/catalogos.js';

export const LOCAL = { parametros: 'observatorio-real-parametros', tipoVia: 'observatorio-real-tipo-via', exportados: 'observatorio-real-exportados' };
export const leerLocal = (k, def) => { try { const t = localStorage.getItem(k); return t ? JSON.parse(t) : def; } catch { return def; } };
export const guardarLocal = (k, v) => { try { localStorage.setItem(k, JSON.stringify(v)); } catch { /* solo memoria */ } };

const PARAMETROS_BASE = [
  ['gps.precision_maxima_m', '20', 'entero', 'm', 'Por encima de este error, la ubicación del reporte se marca como poco confiable.'],
  ['mapa.radio_agrupacion_m', '30', 'entero', 'm', 'Radio para agrupar daños cercanos en el mapa y en la priorización.'],
  ['ia.umbral_confianza', '0.70', 'decimal', null, 'Por debajo de este valor, la clasificación de IA exige revisión humana.'],
  ['exif.distancia_maxima_m', '50', 'entero', 'm', 'Por encima de esta distancia entre el GPS y el EXIF, el reporte pasa a revisión.'],
].map(([codigo, valor, tipo_dato, unidad, descripcion], i) => ({ id: i + 1, codigo, valor, tipo_dato, unidad, descripcion, actualizado_por_usuario_id: null, actualizado_en: null, _local: true }));

/** Copia en memoria vacía con las mismas tablas que usa el modo demo. */
export function baseVacia() {
  const guardados = leerLocal(LOCAL.parametros, {});
  return {
    roles: [], permisos: [], permisos_rol: [], tipos_documento: [], tipos_deterioro: [], tipos_superficie: [], severidades: [], prioridades: [],
    tipos_intervencion: [], estados_reporte: [], estados_intervencion: [], comunas: [], barrios: [],
    tipos_via: CATALOGOS.tipos_via.filas.map((f) => ({ ...f, _local: true })),
    parametros_sistema: PARAMETROS_BASE.map((p) => ({ ...p, ...(guardados[p.codigo] || {}) })),
    usuarios: [], usuarios_roles: [], auth_users: [], dispositivos: [],
    reportes: [], fotografias: [], clasificaciones_ia: [], validaciones: [], reportes_historial: [], sincronizaciones: [], priorizaciones: [],
    intervenciones: [], intervenciones_reportes: [], intervenciones_historial: [], evidencias_intervencion: [], auditoria: [],
  };
}
