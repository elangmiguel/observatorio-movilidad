// Puntaje de priorización (priorizaciones.puntaje, 0 a 100).
// El diccionario dice que se calcula con severidad, área, concentración de reportes y tipo de vía,
// pero no fija los pesos: estos son PESOS DE EJEMPLO para el prototipo. El equipo debe definirlos.

export const PESOS = { severidad: 40, area: 25, concentracion: 20, tipo_via: 15 };

/** Área a partir de la cual el criterio de área suma completo (m²). */
export const AREA_TOPE_M2 = 2;
/** Reportes cercanos (en 30 m) a partir de los cuales la concentración suma completo. */
export const CONCENTRACION_TOPE = 5;

const r2 = (n) => Math.round(n * 100) / 100;

export function calcularPuntaje({ severidadNivel, areaCm2, concentracion, tipoViaNivel }) {
  const areaM2 = (areaCm2 || 0) / 10000;
  const aporte = {
    severidad: severidadNivel ? (severidadNivel / 3) * PESOS.severidad : 0,
    area: Math.min(areaM2 / AREA_TOPE_M2, 1) * PESOS.area,
    concentracion: (Math.min(Math.max((concentracion || 1) - 1, 0), CONCENTRACION_TOPE - 1) / (CONCENTRACION_TOPE - 1)) * PESOS.concentracion,
    tipo_via: tipoViaNivel ? (tipoViaNivel / 3) * PESOS.tipo_via : 0,
  };
  const total = r2(aporte.severidad + aporte.area + aporte.concentracion + aporte.tipo_via);
  return {
    total,
    criterios: {
      severidad: { nivel: severidadNivel ?? null, aporte: r2(aporte.severidad) },
      area: { m2: r2(areaM2), aporte: r2(aporte.area) },
      concentracion: { reportes: concentracion || 1, aporte: r2(aporte.concentracion) },
      tipo_via: { nivel: tipoViaNivel ?? null, aporte: r2(aporte.tipo_via) },
      pesos: PESOS,
    },
  };
}

/** Prioridad sugerida a partir del puntaje (código del catálogo prioridades). */
export function prioridadSugerida(puntaje) {
  if (puntaje >= 75) return 'critica';
  if (puntaje >= 55) return 'alta';
  if (puntaje >= 35) return 'media';
  return 'baja';
}
