// Reglas de negocio del diccionario (sección I) que la interfaz valida antes de llamar a la API.

/** Validación técnica: devuelve { campo: mensaje } con los errores. */
export function validarValidacion(f) {
  const e = {};
  if (!f.decision) e.decision = 'Elige una decisión.';
  if (['aprobado', 'corregido'].includes(f.decision)) {
    if (!f.tipo_deterioro_id) e.tipo_deterioro_id = 'Indica el tipo de daño.';
    if (!f.severidad_id) e.severidad_id = 'La severidad es obligatoria para aprobar.';
    if (!f.tipo_via_id) e.tipo_via_id = 'Indica el tipo de vía; se usa en el puntaje de priorización.';
    for (const c of ['largo_cm', 'ancho_cm', 'profundidad_cm']) {
      if (f[c] !== '' && f[c] != null && (Number.isNaN(Number(f[c])) || Number(f[c]) < 0)) e[c] = 'Debe ser un número mayor o igual a 0.';
    }
  }
  if (f.decision === 'rechazado' && !String(f.motivo_rechazo || '').trim()) e.motivo_rechazo = 'Escribe el motivo del rechazo.';
  if (f.decision === 'duplicado' && !f.reporte_principal_id) e.reporte_principal_id = 'Elige el reporte que se conserva.';
  return e;
}

export const areaCm2 = (largo, ancho) => {
  const l = Number(largo), a = Number(ancho);
  return largo !== '' && ancho !== '' && l >= 0 && a >= 0 && !Number.isNaN(l * a) ? Math.round(l * a * 100) / 100 : null;
};

/** Transiciones permitidas entre estados de intervención. */
export const TRANSICIONES = {
  pendiente: ['programada', 'cancelada'],
  programada: ['en_ejecucion', 'pendiente', 'cancelada'],
  en_ejecucion: ['finalizada', 'cancelada'],
  finalizada: [],
  cancelada: [],
};

/** Requisitos para pasar a un estado de intervención. */
export function validarCambioEstado(destino, f, it) {
  const e = {};
  if (destino === 'programada') {
    if (!f.fecha_programada_inicio) e.fecha_programada_inicio = 'Indica la fecha de inicio.';
    if (!f.fecha_programada_fin) e.fecha_programada_fin = 'Indica la fecha de fin.';
    if (f.fecha_programada_inicio && f.fecha_programada_fin && f.fecha_programada_fin < f.fecha_programada_inicio) e.fecha_programada_fin = 'El fin no puede ser antes del inicio.';
  }
  if (destino === 'en_ejecucion' && !f.fecha_inicio_real) e.fecha_inicio_real = 'Indica cuándo empezó la obra.';
  if (destino === 'finalizada') {
    if (!f.fecha_fin_real) e.fecha_fin_real = 'Indica cuándo terminó la obra.';
    if (f.fecha_fin_real && it?.fecha_inicio_real && f.fecha_fin_real < it.fecha_inicio_real) e.fecha_fin_real = 'No puede ser antes del inicio real.';
    if (f.costo_real === '' || f.costo_real == null || Number(f.costo_real) < 0) e.costo_real = 'Indica el costo real en pesos.';
    if (f.area_intervenida_m2 === '' || f.area_intervenida_m2 == null || Number(f.area_intervenida_m2) < 0) e.area_intervenida_m2 = 'Indica el área reparada.';
  }
  if (destino === 'cancelada' && !String(f.comentario || '').trim()) e.comentario = 'Explica por qué se cancela.';
  return e;
}

/** Valida un valor de parámetro según su tipo_dato. */
export function validarParametro(tipo, valor) {
  const v = String(valor ?? '').trim();
  if (!v) return 'El valor no puede quedar vacío.';
  if (tipo === 'entero' && !/^-?\d+$/.test(v)) return 'Debe ser un número entero.';
  if (tipo === 'decimal' && !/^-?\d+(\.\d+)?$/.test(v)) return 'Debe ser un número; usa punto para los decimales.';
  if (tipo === 'booleano' && !['true', 'false'].includes(v)) return 'Debe ser true o false.';
  return null;
}
