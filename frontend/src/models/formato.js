// Formatos para pantalla (zona horaria de Girardot: America/Bogota).

const ZONA = 'America/Bogota';
const fFecha = new Intl.DateTimeFormat('es-CO', { day: 'numeric', month: 'short', year: 'numeric', timeZone: ZONA });
const fFechaHora = new Intl.DateTimeFormat('es-CO', { day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit', hour12: true, timeZone: ZONA });
const fDiaMes = new Intl.DateTimeFormat('es-CO', { day: 'numeric', month: 'short', timeZone: ZONA });
const fHora = new Intl.DateTimeFormat('es-CO', { hour: 'numeric', minute: '2-digit', hour12: true, timeZone: ZONA });
const fNum = new Intl.NumberFormat('es-CO');
const fPesos = new Intl.NumberFormat('es-CO', { style: 'currency', currency: 'COP', maximumFractionDigits: 0 });

// Quita solo el punto de la abreviatura del mes ("ago.") y el "de"; conserva "a. m." y "p. m."
const limpiar = (s) => s.replace(/(\p{L}{3,})\./u, '$1').replace(/\s+de\s+/g, ' ');

export const fecha = (v) => (v ? limpiar(fFecha.format(new Date(v.length === 10 ? `${v}T12:00:00-05:00` : v))) : '—');
export const fechaHora = (v) => (v ? limpiar(fFechaHora.format(new Date(v))) : '—');
export const diaMes = (v) => (v ? limpiar(fDiaMes.format(new Date(v))) : '—');
export const hora = (v) => (v ? fHora.format(new Date(v)) : '—');
export const numero = (n, d = 0) => (n == null ? '—' : new Intl.NumberFormat('es-CO', { maximumFractionDigits: d, minimumFractionDigits: 0 }).format(n));
export const entero = (n) => (n == null ? '—' : fNum.format(n));
export const pesos = (n) => (n == null ? '—' : fPesos.format(n).replace(/\s/g, '\u00a0'));
export const pesosCortos = (n) => {
  if (n == null) return '—';
  if (n >= 1e6) return `$${numero(n / 1e6, 1)} M`;
  if (n >= 1e3) return `$${numero(n / 1e3, 0)} mil`;
  return pesos(n);
};
export const porcentaje = (v, d = 0) => (v == null ? '—' : `${numero(v * 100, d)} %`);

export function haceCuanto(v, ahora = Date.now()) {
  if (!v) return '—';
  const s = Math.round((ahora - new Date(v).getTime()) / 1000);
  if (s < 0) {
    const d = Math.round(-s / 86400);
    return d <= 0 ? 'hoy' : d === 1 ? 'mañana' : `en ${d} días`;
  }
  if (s < 60) return 'hace un momento';
  const m = Math.round(s / 60);
  if (m < 60) return `hace ${m} min`;
  const h = Math.round(m / 60);
  if (h < 24) return `hace ${h} h`;
  const d = Math.round(h / 24);
  if (d === 1) return 'ayer';
  if (d < 30) return `hace ${d} días`;
  const me = Math.round(d / 30);
  return me === 1 ? 'hace 1 mes' : `hace ${me} meses`;
}

export const idCorto = (uuid) => (uuid ? uuid.slice(0, 8) : '—');
export const nombreComunaCorto = (nombre) => (nombre ? nombre.replace(/^Comuna \d+\s*/, '') : '—');
