// Regla única para decidir qué severidad y qué tipo de daño muestra la aplicación de un reporte.
//
// Fuentes posibles:
//  - validación vigente de un técnico (la más confiable)
//  - clasificación de la IA
//  - resumen de la bandeja del servidor (`bandeja`), que ya trae el valor efectivo
//
// En modo real el resumen de la bandeja y el detalle (validaciones e IA) se leen en momentos distintos.
// Gana el que se leyó más recientemente; así, tras validar, un detalle viejo no tapa el valor nuevo.

/**
 * @param {object} e
 * @param {{ validado?: boolean }|null} e.bandeja  resumen de la bandeja con el campo `campo` (o null en modo demo)
 * @param {number} e.bandejaEn   momento (ms) en que se leyó la bandeja
 * @param {number} e.detalleEn   momento (ms) en que se leyó el detalle
 * @param {object|null} e.validacion  validación vigente
 * @param {object|null} e.clasificacion  última clasificación de IA
 * @param {string} e.campo  'severidad_id' o 'tipo_deterioro_id'
 * @param {*} [e.respaldo]  valor de último recurso (p. ej. el tipo indicado por el ciudadano)
 * @returns {{ id: number|null, fuente: 'validada'|'ia'|'ciudadano'|null }}
 */
export function valorEfectivo({ bandeja, bandejaEn = 0, detalleEn = 0, validacion, clasificacion, campo, respaldo = null }) {
  const bandejaReciente = !!bandeja && bandejaEn >= detalleEn;
  const deBandeja = bandejaReciente ? bandeja[campo] ?? null : null;
  const fuenteBandeja = bandeja?.validado ? 'validada' : 'ia';

  if (deBandeja != null) return { id: deBandeja, fuente: fuenteBandeja };
  if (validacion?.[campo] != null) return { id: validacion[campo], fuente: 'validada' };
  if (clasificacion?.[campo] != null) return { id: clasificacion[campo], fuente: 'ia' };
  if (bandeja?.[campo] != null) return { id: bandeja[campo], fuente: fuenteBandeja };
  if (respaldo != null) return { id: respaldo, fuente: 'ciudadano' };
  return { id: null, fuente: null };
}

export const severidadEfectiva = (e) => valorEfectivo({ ...e, campo: 'severidad_id' });
export const tipoEfectivo = (e) => valorEfectivo({ ...e, campo: 'tipo_deterioro_id' });
