// Conversiones puras de los datos que llegan del backend. No dependen del estado de la aplicación.

export const num = (v) => (v === null || v === undefined || v === '' ? null : Number(v));
/** Confianza como fracción 0 a 1 (el backend a veces la manda como porcentaje). */
export const conf = (v) => { const n = num(v); return n == null ? null : n > 1 ? n / 100 : n; };
export const dia = (v) => (v ? String(v).slice(0, 10) : null);
export const definidos = (o) => Object.fromEntries(Object.entries(o).filter(([, v]) => v !== undefined));
export const nulo = (v) => (v === '' || v === undefined ? null : v);
export const numONulo = (v) => (v === '' || v === null || v === undefined ? null : Number(v));
export const sinTildes = (t) => String(t ?? '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').trim().toLowerCase();

/** La bandeja puede traer la severidad como id, como objeto, como código o nombre, o solo como nivel. */
export function resolverSeveridadId(f, severidades) {
  const directo = f.severidad_id ?? f.severidad_efectiva_id ?? (typeof f.severidad === 'object' ? f.severidad?.id : null);
  if (directo != null && directo !== '') return Number(directo);
  const txt = typeof f.severidad === 'string' ? sinTildes(f.severidad) : (f.severidad?.codigo ? sinTildes(f.severidad.codigo) : '');
  if (txt) {
    const porTexto = severidades.find((x) => sinTildes(x.codigo) === txt || sinTildes(x.nombre) === txt);
    if (porTexto) return porTexto.id;
  }
  const nivel = num(f.severidad_nivel);
  if (nivel != null) return severidades.find((x) => Number(x.nivel) === nivel)?.id ?? null;
  return null;
}
