// Backend de imitación para probar el modo real del frontend sin red.
// /api/*      -> respuestas con la forma de los controladores Laravel del repositorio
// /supa/auth/v1/* -> respuestas con la forma de Supabase Auth (GoTrue)
// Uso: npm run imitacion   (o: node pruebas/backend-imitacion.mjs [puerto])
// Todas las cuentas de prueba usan la contraseña 12345678. /__usuarios lista los correos.
import http from 'node:http';
import { generarDatos } from '../src/data/semilla.js';

const PUERTO = Number(process.argv[2] || 5199);
const BASE = `http://localhost:${PUERTO}`;
const CLAVE = 'sb_publishable_prueba';
const CONTRASENA = '12345678';
const d = generarDatos(Date.now());
const log = [];

// ---- Adaptar los datos de prueba al esquema del backend (tipos_deterioro, fecha_captura, nombres de permisos)
const ALIAS_PERMISO = { 'intervenciones.actualizar_estado': 'intervenciones.cambiar_estado', 'intervenciones.cargar_evidencias': 'intervenciones.cargar_evidencia' };
d.permisos.forEach((p) => { if (ALIAS_PERMISO[p.codigo]) p.codigo = ALIAS_PERMISO[p.codigo]; });
d.tipos_deterioro = d.tipos_dano.map((t, i) => ({ ...t, codigo_invias: `D${i + 1}`, categoria: 'pavimento flexible', unidad_medida: 'm2', causas_probables: null }));
const auth = new Map(); // email -> { id, password, confirmado }
d.auth_users.forEach((a) => auth.set(a.email.toLowerCase(), { id: a.id, password: CONTRASENA, confirmado: true }));
const tokens = new Map(); // token -> usuario_id
const refresh = new Map();

const cod = (tabla, id) => d[tabla].find((x) => x.id === id)?.codigo ?? null;
const porId = (tabla, id) => d[tabla].find((x) => x.id === id) || null;
const sel = (o, campos) => (o ? Object.fromEntries(campos.map((c) => [c, o[c] ?? null])) : null);
const persona = (id) => sel(porId('usuarios', id), ['id', 'nombres', 'apellidos']);
const ahora = () => new Date().toISOString();
const uuid = () => crypto.randomUUID();

function rolesDe(uid) { return d.usuarios_roles.filter((ur) => ur.usuario_id === uid && !ur.revocado_en).map((ur) => ({ ur, rol: porId('roles', ur.rol_id) })).filter((x) => x.rol); }
function permisosDe(uid) {
  const ids = rolesDe(uid).filter((x) => x.rol.activo !== false).map((x) => x.rol.id);
  return [...new Set(d.permisos_rol.filter((pr) => ids.includes(pr.rol_id)).map((pr) => porId('permisos', pr.permiso_id)?.codigo).filter(Boolean))].sort();
}

function paginar(lista, q) {
  const per = Math.min(Math.max(Number(q.get('por_pagina')) || 25, 1), 100);
  const page = Math.max(1, Number(q.get('page')) || 1);
  const last = Math.max(1, Math.ceil(lista.length / per));
  const data = lista.slice((page - 1) * per, page * per);
  return { current_page: page, data, first_page_url: '?page=1', from: data.length ? (page - 1) * per + 1 : null, last_page: last, last_page_url: `?page=${last}`, links: [], next_page_url: page < last ? `?page=${page + 1}` : null, path: '/', per_page: per, prev_page_url: page > 1 ? `?page=${page - 1}` : null, to: data.length ? (page - 1) * per + data.length : null, total: lista.length };
}

// ---- Vistas del backend
function vigenteVal(rid) { return d.validaciones.find((v) => v.reporte_id === rid && v.es_vigente) || null; }
function ultimaClasif(rid) { return d.clasificaciones_ia.filter((c) => c.reporte_id === rid).sort((a, b) => Date.parse(b.procesado_en) - Date.parse(a.procesado_en))[0] || null; }
function vigentePrio(rid) { return d.priorizaciones.find((p) => p.reporte_id === rid && p.es_vigente) || null; }
function intervDe(rid) {
  const ids = d.intervenciones_reportes.filter((v) => v.reporte_id === rid).map((v) => v.intervencion_id);
  return d.intervenciones.filter((i) => ids.includes(i.id)).sort((a, b) => (cod('estados_intervencion', a.estado_intervencion_id) === 'cancelada') - (cod('estados_intervencion', b.estado_intervencion_id) === 'cancelada') || Date.parse(b.creado_en) - Date.parse(a.creado_en))[0] || null;
}
function consolidado(r) {
  const v = vigenteVal(r.id), c = ultimaClasif(r.id), p = vigentePrio(r.id), i = intervDe(r.id);
  const foto = d.fotografias.find((f) => f.reporte_id === r.id && f.es_principal);
  const sevId = v?.severidad_id ?? c?.severidad_id ?? null;
  const estado = cod('estados_reporte', r.estado_reporte_id);
  const ei = i ? cod('estados_intervencion', i.estado_intervencion_id) : null;
  return {
    id: r.id, codigo_local: r.codigo_local, usuario_id: r.usuario_id, campana_id: null, fecha_captura: r.capturado_en, recibido_en: r.recibido_en,
    latitud: String(r.latitud), longitud: String(r.longitud), precision_gps_m: r.precision_gps_m, via_sector: r.via_sector, punto_referencia: r.punto_referencia,
    comuna_id: r.comuna_id, comuna: porId('comunas', r.comuna_id)?.nombre, barrio_id: r.barrio_id, barrio: porId('barrios', r.barrio_id)?.nombre,
    estado_reporte_id: r.estado_reporte_id, estado_reporte: estado, estado_ia: r.estado_ia, reporte_principal_id: r.reporte_principal_id,
    fotografia_id: foto?.id ?? null, clasificacion_ia_id: c?.id ?? null, confianza_ia: c ? String(c.confianza) : null, confianza_severidad_ia: c ? String(c.confianza_severidad) : null,
    validacion_id: v?.id ?? null, decision_validacion: v?.decision ?? null, tipo_deterioro_id: v?.tipo_dano_id ?? c?.tipo_dano_id ?? r.tipo_dano_id ?? null,
    severidad_id: sevId, severidad: sevId ? cod('severidades', sevId) : null, prioridad_id: p?.prioridad_id ?? null, prioridad: p ? cod('prioridades', p.prioridad_id) : null,
    puntaje: p?.puntaje != null ? String(p.puntaje) : null, intervencion_id: i && ei !== 'cancelada' ? i.id : null,
    estado_atencion: estado === 'aprobado' ? (!i || ei === 'cancelada' ? 'sin_intervencion' : ei) : null,
  };
}
const vivos = () => d.reportes.filter((r) => !r.eliminado_en);
const urlFoto = (id) => `${BASE}/files/${id}.svg?expira=${Date.now() + 900000}`;
const fotoJson = (f) => ({ id: f.id, reporte_id: f.reporte_id, es_principal: f.es_principal, nombre_archivo: f.nombre_archivo, tamano_bytes: f.tamano_bytes, ancho_px: f.ancho_px, alto_px: f.alto_px, tipo_mime: f.tipo_mime, exif_latitud: f.exif_latitud, exif_longitud: f.exif_longitud, exif_fecha_captura: f.exif_capturado_en, exif_orientacion: f.exif_orientacion, distancia_gps_exif_m: f.distancia_gps_exif_m, subida_en: f.subida_en, url: urlFoto(f.id) });
const sevJson = (id) => sel(porId('severidades', id), ['id', 'codigo', 'nombre', 'nivel']);
const tipoJson = (id) => sel(porId('tipos_deterioro', id), ['id', 'codigo', 'nombre']);
function deteriorosDe(v) {
  return v.decision === 'rechazado' || !v.tipo_dano_id ? [] : [{ id: 1, validacion_id: v.id, tipo_deterioro_id: v.tipo_dano_id, severidad_id: v.severidad_id, longitud_m: v.largo_cm != null ? v.largo_cm / 100 : null, ancho_mm: v.ancho_cm != null ? v.ancho_cm * 10 : null, profundidad_mm: v.profundidad_cm != null ? v.profundidad_cm * 10 : null, area_m2: v.area_cm2 != null ? v.area_cm2 / 10000 : null, cantidad: null, diametro_max_mm: null, longitud_afectada_pct: null, observacion: null, tipo_deterioro: tipoJson(v.tipo_dano_id), severidad: sevJson(v.severidad_id) }];
}
const valJson = (v) => ({ id: v.id, reporte_id: v.reporte_id, usuario_id: v.usuario_id, clasificacion_ia_id: v.clasificacion_ia_id, decision: v.decision, tipo_deterioro_id: v.tipo_dano_id, severidad_id: v.severidad_id, tipo_superficie_id: v.tipo_superficie_id, motivo_rechazo: v.motivo_rechazo, observacion: v.observacion, es_vigente: v.es_vigente, validado_en: v.validado_en, usuario: persona(v.usuario_id), tipo_deterioro: tipoJson(v.tipo_dano_id), severidad: sevJson(v.severidad_id), deterioros: deteriorosDe(v) });
const intJson = (i, detalle = false) => {
  const base = { id: i.id, codigo: i.codigo, tipo_intervencion_id: i.tipo_intervencion_id, estado_intervencion_id: i.estado_intervencion_id, descripcion: i.descripcion, fecha_programada_inicio: i.fecha_programada_inicio ? `${i.fecha_programada_inicio}T00:00:00.000000Z` : null, fecha_programada_fin: i.fecha_programada_fin ? `${i.fecha_programada_fin}T00:00:00.000000Z` : null, fecha_inicio_real: i.fecha_inicio_real, fecha_fin_real: i.fecha_fin_real, responsable_usuario_id: i.responsable_usuario_id, ejecutor: i.ejecutor, usuario_id: i.usuario_id, creado_en: i.creado_en, actualizado_en: i.actualizado_en, tipo_intervencion: sel(porId('tipos_intervencion', i.tipo_intervencion_id), ['id', 'codigo', 'nombre']), estado_intervencion: sel(porId('estados_intervencion', i.estado_intervencion_id), ['id', 'codigo', 'nombre']), responsable: persona(i.responsable_usuario_id) };
  const reps = d.intervenciones_reportes.filter((v) => v.intervencion_id === i.id).map((v) => porId('reportes', v.reporte_id)).filter(Boolean);
  if (!detalle) return { ...base, reportes_count: reps.length };
  return { ...base, registrada_por: persona(i.usuario_id), reportes: reps.map((r) => ({ ...sel(r, ['id', 'codigo_local', 'via_sector', 'punto_referencia', 'comuna_id', 'barrio_id']), pivot: { intervencion_id: i.id, reporte_id: r.id } })), historial: d.intervenciones_historial.filter((h) => h.intervencion_id === i.id).map((h) => ({ ...h, estado_anterior: sel(porId('estados_intervencion', h.estado_anterior_id), ['id', 'codigo', 'nombre']), estado_nuevo: sel(porId('estados_intervencion', h.estado_nuevo_id), ['id', 'codigo', 'nombre']), usuario: persona(h.usuario_id) })) };
};
function auditar(uid, accion, entidad, entidad_id, antes, despues) { d.auditoria.push({ id: d.auditoria.length + 1, usuario_id: uid, accion, entidad, entidad_id: String(entidad_id), datos_anteriores: antes, datos_nuevos: despues, direccion_ip: '127.0.0.1', creado_en: ahora() }); }
const err = (estado, message, errors) => ({ __estado: estado, message, ...(errors ? { errors } : {}) });

const CATALOGOS = { 'tipos-deterioro': 'tipos_deterioro', severidades: 'severidades', prioridades: 'prioridades', 'tipos-superficie': 'tipos_superficie', 'tipos-intervencion': 'tipos_intervencion', 'estados-reporte': 'estados_reporte', 'estados-intervencion': 'estados_intervencion', 'tipos-documento': 'tipos_documento', comunas: 'comunas', barrios: 'barrios', roles: 'roles', permisos: 'permisos' };
const PERM_CAT = (t) => (['comunas', 'barrios'].includes(t) ? 'territorio.gestionar' : t === 'roles' ? 'roles.crear_editar' : t === 'permisos' ? 'roles.gestionar' : 'catalogos.gestionar');

// ---- API
async function api(metodo, partes, q, cuerpo, u) {
  const puede = (p) => permisosDe(u.id).includes(p);
  const exige = (...ps) => { if (!ps.some(puede)) throw err(403, 'No tiene permiso para realizar esta acción.'); };
  const [a, b, c, e] = partes;
  const R = (id) => { const r = d.reportes.find((x) => x.id === id && !x.eliminado_en); if (!r) throw err(404, 'No query results for model [App\\Models\\Reporte].'); return r; };
  const I = (id) => { const i = porId('intervenciones', id); if (!i) throw err(404, 'No query results for model [App\\Models\\Intervencion].'); return i; };

  if (a === 'me' && metodo === 'GET') {
    const roles = rolesDe(u.id).map((x) => x.rol);
    const { ...usuario } = u;
    return { usuario, roles: roles.map((r) => r.codigo), permisos: permisosDe(u.id) };
  }
  if (a === 'dashboard') { exige('dashboard.ver'); return { total: vivos().length }; }
  if (a === 'mapa' && b === 'reportes' && metodo === 'GET') {
    exige('mapa.ver');
    let lista = vivos().map(consolidado);
    if (!q.get('incluir_descartados')) lista = lista.filter((r) => !['duplicado', 'rechazado'].includes(r.estado_reporte));
    const foto = puede('mapa.ver_fotografias');
    return { type: 'FeatureCollection', features: lista.map((r) => ({ type: 'Feature', geometry: { type: 'Point', coordinates: [Number(r.longitud), Number(r.latitud)] }, properties: { ...sel(r, ['id', 'fecha_captura', 'latitud', 'longitud', 'via_sector', 'comuna_id', 'comuna', 'barrio_id', 'barrio', 'estado_reporte', 'tipo_deterioro_id', 'severidad', 'prioridad', 'estado_atencion']), ...(foto ? { fotografia_id: r.fotografia_id } : {}) } })) };
  }
  if (a === 'fotografias' && metodo === 'GET') {
    const f = porId('fotografias', b); if (!f) throw err(404, 'No query results.');
    const r = porId('reportes', f.reporte_id);
    if (!puede('mapa.ver_fotografias') && !(puede('reportes.ver_propios') && r.usuario_id === u.id)) throw err(403, 'No tiene permiso para ver esta fotografía.');
    return fotoJson(f);
  }
  if (a === 'reportes') {
    if (!b && metodo === 'GET') { exige('reportes.ver_todos'); return paginar(vivos().map(consolidado).sort((x, y) => Date.parse(y.recibido_en) - Date.parse(x.recibido_en)), q); }
    if (b === 'mis-reportes') { exige('reportes.ver_propios'); return paginar(vivos().filter((r) => r.usuario_id === u.id).map((r) => ({ ...sel(r, ['id', 'codigo_local', 'dispositivo_id', 'usuario_id', 'latitud', 'longitud', 'precision_gps_m', 'fuente_ubicacion', 'via_sector', 'barrio_reportado', 'punto_referencia', 'comuna_id', 'barrio_id', 'tipo_superficie_id', 'descripcion_ciudadano', 'estado_reporte_id', 'estado_ia', 'reporte_principal_id', 'recibido_en']), fecha_captura: r.capturado_en, tipo_deterioro_id: r.tipo_dano_id, estado_reporte: sel(porId('estados_reporte', r.estado_reporte_id), ['id', 'codigo', 'nombre']), tipo_deterioro: tipoJson(r.tipo_dano_id), barrio: sel(porId('barrios', r.barrio_id), ['id', 'nombre']) })), q); }
    const r = R(b);
    if (!c && metodo === 'GET') {
      if (!puede('reportes.ver_todos') && !(puede('reportes.ver_propios') && r.usuario_id === u.id)) throw err(403, 'No tiene permiso para ver este reporte.');
      const cl = ultimaClasif(r.id), v = vigenteVal(r.id), p = vigentePrio(r.id);
      const foto = d.fotografias.find((f) => f.reporte_id === r.id && f.es_principal);
      return { ...sel(r, ['id', 'codigo_local', 'dispositivo_id', 'usuario_id', 'latitud', 'longitud', 'precision_gps_m', 'fuente_ubicacion', 'via_sector', 'barrio_reportado', 'punto_referencia', 'comuna_id', 'barrio_id', 'tipo_superficie_id', 'descripcion_ciudadano', 'estado_reporte_id', 'estado_ia', 'reporte_principal_id', 'recibido_en']), campana_id: null, fecha_captura: r.capturado_en, tipo_deterioro_id: r.tipo_dano_id, actualizado_en: r.recibido_en,
        usuario: persona(r.usuario_id), comuna: sel(porId('comunas', r.comuna_id), ['id', 'nombre']), barrio: sel(porId('barrios', r.barrio_id), ['id', 'nombre']), tipo_deterioro: tipoJson(r.tipo_dano_id), tipo_superficie: sel(porId('tipos_superficie', r.tipo_superficie_id), ['id', 'codigo', 'nombre']), estado_reporte: sel(porId('estados_reporte', r.estado_reporte_id), ['id', 'codigo', 'nombre']),
        fotografia_principal: foto ? { ...fotoJson(foto), url: undefined } : null,
        ultima_clasificacion_ia: cl ? { id: cl.id, reporte_id: r.id, fotografia_id: cl.fotografia_id, tipo_deterioro_id: cl.tipo_dano_id, severidad_id: cl.severidad_id, confianza: String(cl.confianza), confianza_severidad: String(cl.confianza_severidad), resultado_segmentacion: { formato: 'desconocido' }, version_modelo: cl.version_modelo, procesado_en: cl.procesado_en, tipo_deterioro: tipoJson(cl.tipo_dano_id), severidad: sevJson(cl.severidad_id) } : null,
        validacion_vigente: v ? valJson(v) : null, priorizacion_vigente: p ? { ...p, prioridad: sel(porId('prioridades', p.prioridad_id), ['id', 'codigo', 'nombre', 'nivel']) } : null,
        intervenciones: d.intervenciones_reportes.filter((x) => x.reporte_id === r.id).map((x) => porId('intervenciones', x.intervencion_id)).filter(Boolean).map((i) => ({ ...intJson(i), pivot: { reporte_id: r.id, intervencion_id: i.id } })) };
    }
    if (c === 'fotografias') {
      if (!puede('mapa.ver_fotografias') && !(puede('reportes.ver_propios') && r.usuario_id === u.id)) throw err(403, 'No tiene permiso para ver esta fotografía.');
      return d.fotografias.filter((f) => f.reporte_id === r.id).sort((x, y) => y.es_principal - x.es_principal).map(fotoJson);
    }
    if (c === 'revision') { exige('reportes.validar'); if (cod('estados_reporte', r.estado_reporte_id) === 'recibido') { r.estado_reporte_id = porId('estados_reporte', 2) && d.estados_reporte.find((x) => x.codigo === 'en_revision').id; auditar(u.id, 'abrir_revision', 'reportes', r.id, { estado: 'recibido' }, { estado: 'en_revision' }); } return { ...r, estado_reporte: sel(porId('estados_reporte', r.estado_reporte_id), ['id', 'codigo', 'nombre']) }; }
    if (c === 'duplicado') { exige('reportes.rechazar'); if (!cuerpo.reporte_principal_id || cuerpo.reporte_principal_id === r.id) throw err(422, 'Un reporte no puede ser duplicado de sí mismo.', { reporte_principal_id: ['El campo reporte principal id es obligatorio.'] }); r.estado_reporte_id = d.estados_reporte.find((x) => x.codigo === 'duplicado').id; r.reporte_principal_id = cuerpo.reporte_principal_id; auditar(u.id, 'marcar_duplicado', 'reportes', r.id, null, { reporte_principal_id: r.reporte_principal_id }); return r; }
    if (c === 'validaciones' && metodo === 'GET') { exige('reportes.ver_todos'); return d.validaciones.filter((v) => v.reporte_id === r.id).sort((x, y) => Date.parse(y.validado_en) - Date.parse(x.validado_en)).map(valJson); }
    if (c === 'validaciones' && metodo === 'POST') {
      exige('reportes.validar');
      const perm = { aprobado: 'reportes.aprobar', corregido: 'reportes.corregir', rechazado: 'reportes.rechazar' }[cuerpo.decision];
      if (!perm) throw err(422, 'El campo decision no es válido.', { decision: ['El campo decision seleccionado no es válido.'] });
      if (!puede(perm)) throw err(403, 'No tiene permiso para registrar esta decisión.');
      if (cuerpo.decision === 'rechazado' && !cuerpo.motivo_rechazo) throw err(422, 'El campo motivo rechazo es obligatorio cuando decision es rechazado.', { motivo_rechazo: ['El campo motivo rechazo es obligatorio cuando decision es rechazado.'] });
      const det = (cuerpo.deterioros || [])[0];
      if (cuerpo.decision !== 'rechazado' && !det) throw err(422, 'Registre al menos un deterioro.', { deterioros: ['Registre al menos un deterioro.'] });
      if (det && !det.severidad_id) throw err(422, 'Indique la gravedad: los criterios de este deterioro son descriptivos.', { 'deterioros.0.severidad_id': ['Indique la gravedad: los criterios de este deterioro son descriptivos.'] });
      d.validaciones.filter((v) => v.reporte_id === r.id).forEach((v) => (v.es_vigente = false));
      const v = { id: uuid(), reporte_id: r.id, usuario_id: u.id, clasificacion_ia_id: cuerpo.clasificacion_ia_id || null, decision: cuerpo.decision, tipo_dano_id: det?.tipo_deterioro_id ?? null, severidad_id: det?.severidad_id ?? null, tipo_superficie_id: cuerpo.tipo_superficie_id ?? null, largo_cm: det?.longitud_m != null ? det.longitud_m * 100 : null, ancho_cm: det?.ancho_mm != null ? det.ancho_mm / 10 : null, profundidad_cm: det?.profundidad_mm != null ? det.profundidad_mm / 10 : null, area_cm2: det?.area_m2 != null ? det.area_m2 * 10000 : null, motivo_rechazo: cuerpo.motivo_rechazo || null, observacion: cuerpo.observacion || null, es_vigente: true, validado_en: ahora() };
      d.validaciones.push(v);
      log.push({ ruta: `POST reportes/${r.id}/validaciones`, cuerpo });
      r.estado_reporte_id = d.estados_reporte.find((x) => x.codigo === (cuerpo.decision === 'rechazado' ? 'rechazado' : 'aprobado')).id;
      auditar(u.id, 'validar', 'reportes', r.id, null, { decision: cuerpo.decision });
      return { __estado: 201, validacion: valJson(v), estado_reporte: sel(porId('estados_reporte', r.estado_reporte_id), ['id', 'codigo', 'nombre']) };
    }
    if (c === 'priorizaciones') { exige('priorizacion.ver'); return d.priorizaciones.filter((p) => p.reporte_id === r.id).map((p) => ({ ...p, prioridad: sel(porId('prioridades', p.prioridad_id), ['id', 'codigo', 'nombre', 'nivel']), usuario: persona(p.usuario_id) })); }
    if (c === 'priorizacion') { exige('priorizacion.asignar'); if (cod('estados_reporte', r.estado_reporte_id) !== 'aprobado') throw err(422, 'El reporte debe estar aprobado para priorizarse.', { reporte: ['El reporte debe estar aprobado para priorizarse.'] }); d.priorizaciones.filter((p) => p.reporte_id === r.id).forEach((p) => (p.es_vigente = false)); const p = { id: uuid(), reporte_id: r.id, prioridad_id: cuerpo.prioridad_id, puntaje: cuerpo.puntaje ?? null, justificacion: cuerpo.justificacion ?? null, usuario_id: u.id, es_vigente: true, asignada_en: ahora() }; d.priorizaciones.push(p); log.push({ ruta: 'POST priorizacion', cuerpo }); return { __estado: 201, ...p }; }
  }
  if (a === 'deterioros' && b === 'sugerir-gravedad') { exige('reportes.validar'); const prof = cuerpo.profundidad_mm; const nivel = prof == null ? null : prof > 50 ? 3 : prof >= 25 ? 2 : 1; const s = nivel ? d.severidades.find((x) => x.nivel === nivel) : null; return { severidad_id: s?.id ?? null, severidad: s ? sevJson(s.id) : null, criterios: [{ severidad_id: 1, grupo_condicion: 1, parametro: 'profundidad_mm', valor_minimo: null, valor_maximo: 25, minimo_inclusivo: true, maximo_inclusivo: false, descripcion: 'Profundidad menor de 25 mm' }] }; }
  if (a === 'intervenciones') {
    if (!b && metodo === 'GET') { exige('intervenciones.ver'); return paginar(d.intervenciones.map((i) => intJson(i)), q); }
    if (!b && metodo === 'POST') {
      exige('intervenciones.programar');
      if (!cuerpo.tipo_intervencion_id) throw err(422, 'El campo tipo intervencion id es obligatorio.', { tipo_intervencion_id: ['El campo tipo intervencion id es obligatorio.'] });
      const noAprob = (cuerpo.reportes || []).find((rid) => cod('estados_reporte', porId('reportes', rid)?.estado_reporte_id) !== 'aprobado');
      if (noAprob) throw err(422, 'Solo los reportes aprobados pueden intervenirse.', { reportes: ['Solo los reportes aprobados pueden intervenirse.'] });
      const estado = cuerpo.fecha_programada_inicio ? 'programada' : 'pendiente';
      const i = { id: uuid(), codigo: `INT-2026-${String(d.intervenciones.length + 1).padStart(4, '0')}`, tipo_intervencion_id: cuerpo.tipo_intervencion_id, estado_intervencion_id: d.estados_intervencion.find((x) => x.codigo === estado).id, descripcion: cuerpo.descripcion ?? null, fecha_programada_inicio: cuerpo.fecha_programada_inicio ?? null, fecha_programada_fin: cuerpo.fecha_programada_fin ?? null, fecha_inicio_real: null, fecha_fin_real: null, responsable_usuario_id: cuerpo.responsable_usuario_id ?? null, ejecutor: cuerpo.ejecutor ?? null, usuario_id: u.id, creado_en: ahora(), actualizado_en: ahora() };
      d.intervenciones.push(i);
      cuerpo.reportes.forEach((rid) => d.intervenciones_reportes.push({ id: uuid(), intervencion_id: i.id, reporte_id: rid }));
      d.intervenciones_historial.push({ id: d.intervenciones_historial.length + 1, intervencion_id: i.id, estado_anterior_id: null, estado_nuevo_id: i.estado_intervencion_id, usuario_id: u.id, comentario: null, cambiado_en: ahora() });
      log.push({ ruta: 'POST intervenciones', cuerpo });
      return { __estado: 201, ...intJson(i) };
    }
    const i = I(b);
    if (!c && metodo === 'GET') { exige('intervenciones.ver'); return intJson(i, true); }
    if (!c && (metodo === 'PUT' || metodo === 'PATCH')) { exige('intervenciones.programar'); for (const k of ['tipo_intervencion_id', 'descripcion', 'fecha_programada_inicio', 'fecha_programada_fin', 'responsable_usuario_id', 'ejecutor']) if (k in cuerpo) i[k] = k.startsWith('fecha') && cuerpo[k] ? String(cuerpo[k]).slice(0, 10) : cuerpo[k]; i.actualizado_en = ahora(); return intJson(i); }
    if (c === 'estado') {
      exige('intervenciones.cambiar_estado');
      const T = { pendiente: ['programada', 'cancelada'], programada: ['pendiente', 'en_ejecucion', 'cancelada'], en_ejecucion: ['finalizada', 'cancelada'], finalizada: [], cancelada: [] };
      const actual = cod('estados_intervencion', i.estado_intervencion_id);
      if (!T[actual].includes(cuerpo.estado)) throw err(422, `No se puede pasar de «${actual}» a «${cuerpo.estado}».`);
      if (cuerpo.estado === 'programada' && !i.fecha_programada_inicio) throw err(422, 'Defina la fecha programada de inicio antes de programar la intervención.');
      const anterior = i.estado_intervencion_id;
      i.estado_intervencion_id = d.estados_intervencion.find((x) => x.codigo === cuerpo.estado).id;
      if (cuerpo.estado === 'en_ejecucion') i.fecha_inicio_real = ahora().slice(0, 10);
      if (cuerpo.estado === 'finalizada') i.fecha_fin_real = ahora().slice(0, 10);
      d.intervenciones_historial.push({ id: d.intervenciones_historial.length + 1, intervencion_id: i.id, estado_anterior_id: anterior, estado_nuevo_id: i.estado_intervencion_id, usuario_id: u.id, comentario: cuerpo.comentario ?? null, cambiado_en: ahora() });
      auditar(u.id, 'cambiar_estado', 'intervenciones', i.id, { estado: actual }, { estado: cuerpo.estado });
      return intJson(i);
    }
    if (c === 'reportes' && metodo === 'POST') { exige('intervenciones.programar'); (cuerpo.reportes || []).forEach((rid) => { if (!d.intervenciones_reportes.some((v) => v.intervencion_id === i.id && v.reporte_id === rid)) d.intervenciones_reportes.push({ id: uuid(), intervencion_id: i.id, reporte_id: rid }); }); return intJson(i, true); }
    if (c === 'reportes' && metodo === 'DELETE') { exige('intervenciones.programar'); if (d.intervenciones_reportes.filter((v) => v.intervencion_id === i.id).length <= 1) throw err(422, 'La intervención debe conservar al menos un reporte.'); d.intervenciones_reportes = d.intervenciones_reportes.filter((v) => !(v.intervencion_id === i.id && v.reporte_id === e)); return intJson(i, true); }
    if (c === 'evidencias' && metodo === 'GET') { exige('intervenciones.ver'); const ev = d.evidencias_intervencion.filter((x) => x.intervencion_id === i.id).map((x) => ({ ...x, url_almacenamiento: undefined, _demo_imagen: undefined, url: `${BASE}/files/${x.id}.svg`, usuario: persona(x.usuario_id) })); return { antes: ev.filter((x) => x.momento === 'antes'), durante: ev.filter((x) => x.momento === 'durante'), despues: ev.filter((x) => x.momento === 'despues') }; }
    if (c === 'evidencias' && metodo === 'POST') {
      exige('intervenciones.cargar_evidencia');
      if (!(cuerpo.foto instanceof Blob)) throw err(422, 'El campo foto es obligatorio.', { foto: ['El campo foto es obligatorio.'] });
      if (!['antes', 'durante', 'despues'].includes(cuerpo.momento)) throw err(422, 'El campo momento no es válido.', { momento: ['El campo momento seleccionado no es válido.'] });
      const x = { id: uuid(), intervencion_id: i.id, reporte_id: cuerpo.reporte_id || null, momento: cuerpo.momento, nombre_archivo: cuerpo.foto.name, tamano_bytes: cuerpo.foto.size, tipo_mime: cuerpo.foto.type, latitud: null, longitud: null, descripcion: cuerpo.descripcion || null, tomada_en: cuerpo.tomada_en || null, usuario_id: u.id, subida_en: ahora() };
      d.evidencias_intervencion.push(x);
      log.push({ ruta: 'POST evidencias', momento: x.momento, bytes: x.tamano_bytes, tipo: x.tipo_mime, nombre: x.nombre_archivo });
      return { __estado: 201, ...x };
    }
  }
  if (a === 'sincronizaciones') { exige('reportes.ver_todos'); return paginar([...d.sincronizaciones].sort((x, y) => Date.parse(y.intentado_en) - Date.parse(x.intentado_en)).map((s) => ({ ...s, dispositivo: sel(porId('dispositivos', s.dispositivo_id), ['id', 'codigo_instalacion', 'plataforma', 'modelo', 'version_app']), usuario: persona(s.usuario_id) })), q); }
  if (a === 'auditoria') { exige('auditoria.ver'); return paginar([...d.auditoria].sort((x, y) => Date.parse(y.creado_en) - Date.parse(x.creado_en)).map((x) => ({ ...x, usuario: persona(x.usuario_id) })), q); }
  if (a === 'usuarios') {
    exige('usuarios.gestionar');
    const conRoles = (x) => ({ ...x, roles: rolesDe(x.id).map(({ ur, rol }) => ({ id: rol.id, codigo: rol.codigo, nombre: rol.nombre, pivot: { usuario_id: x.id, rol_id: rol.id, asignado_por_usuario_id: ur.asignado_por_usuario_id, asignado_en: ur.asignado_en, revocado_en: null } })), tipo_documento: null });
    if (!b && metodo === 'GET') return paginar(d.usuarios.filter((x) => !x.eliminado_en).map(conRoles), q);
    if (!b && metodo === 'POST') { if (d.usuarios.some((x) => x.correo === cuerpo.correo)) throw err(422, 'El valor del campo correo ya está en uso.', { correo: ['El valor del campo correo ya está en uso.'] }); const x = { id: uuid(), tipo_documento_id: null, numero_documento: null, nombres: cuerpo.nombres, apellidos: cuerpo.apellidos, correo: cuerpo.correo, telefono: cuerpo.telefono ?? null, entidad: cuerpo.entidad ?? null, matricula_profesional: cuerpo.matricula_profesional ?? null, activo: true, ultimo_acceso_en: null, creado_en: ahora(), actualizado_en: ahora(), eliminado_en: null }; d.usuarios.push(x); auth.set(x.correo.toLowerCase(), { id: x.id, password: CONTRASENA, confirmado: true }); (cuerpo.roles || []).forEach((codigo) => d.usuarios_roles.push({ id: uuid(), usuario_id: x.id, rol_id: d.roles.find((r) => r.codigo === codigo).id, asignado_por_usuario_id: u.id, asignado_en: ahora(), revocado_en: null })); log.push({ ruta: 'POST usuarios', cuerpo }); return { __estado: 201, ...conRoles(x) }; }
    const x = porId('usuarios', b); if (!x) throw err(404, 'No query results.');
    if (!c && metodo === 'PUT') { if (x.id === u.id && cuerpo.activo === false) throw err(422, 'No puede desactivar su propia cuenta.'); for (const k of ['nombres', 'apellidos', 'telefono', 'entidad', 'matricula_profesional', 'activo']) if (k in cuerpo) x[k] = cuerpo[k]; log.push({ ruta: `PUT usuarios/${b}`, cuerpo }); return conRoles(x); }
    if (!c && metodo === 'DELETE') { if (x.id === u.id) throw err(422, 'No puede dar de baja su propia cuenta.'); x.activo = false; x.eliminado_en = ahora(); return { __estado: 204 }; }
    if (c === 'roles' && metodo === 'PUT') { const desea = new Set(cuerpo.roles || []); d.usuarios_roles.filter((ur) => ur.usuario_id === x.id && !ur.revocado_en && !desea.has(cod('roles', ur.rol_id))).forEach((ur) => (ur.revocado_en = ahora())); for (const codigo of desea) if (!rolesDe(x.id).some((y) => y.rol.codigo === codigo)) d.usuarios_roles.push({ id: uuid(), usuario_id: x.id, rol_id: d.roles.find((r) => r.codigo === codigo).id, asignado_por_usuario_id: u.id, asignado_en: ahora(), revocado_en: null }); log.push({ ruta: `PUT usuarios/${b}/roles`, cuerpo }); return conRoles(x); }
  }
  if (a === 'roles' && b && c === 'permisos' && metodo === 'PUT') { exige('roles.gestionar'); const rol = porId('roles', Number(b)); const ids = d.permisos.filter((p) => (cuerpo.permisos || []).includes(p.codigo)).map((p) => p.id); d.permisos_rol = d.permisos_rol.filter((pr) => pr.rol_id !== rol.id).concat(ids.map((pid) => ({ id: uuid(), rol_id: rol.id, permiso_id: pid }))); log.push({ ruta: `PUT roles/${b}/permisos`, n: ids.length }); return { ...rol, permisos: d.permisos.filter((p) => ids.includes(p.id)) }; }
  if (CATALOGOS[a]) {
    const t = CATALOGOS[a];
    if (!b && metodo === 'GET') { const filas = d[t].map((f) => { const { geometria, _centro, ...resto } = f; return resto; }); return q.get('todos') ? filas : paginar(filas, q); }
    if (b && metodo === 'GET') { const f = d[t].find((x) => String(x.id) === b); if (!f) throw err(404, 'No query results.'); return t === 'roles' ? { ...f, permisos: d.permisos_rol.filter((pr) => pr.rol_id === f.id).map((pr) => ({ ...sel(porId('permisos', pr.permiso_id), ['id', 'codigo', 'nombre', 'modulo']), pivot: { rol_id: f.id, permiso_id: pr.permiso_id } })) } : f; }
    exige(PERM_CAT(t));
    if (!b && metodo === 'POST' && d[t].some((x) => x.codigo === cuerpo.codigo)) throw err(422, 'El valor del campo codigo ya está en uso.', { codigo: ['El valor del campo codigo ya está en uso.'] });
    if (!b && metodo === 'POST') { const f = { id: Math.max(...d[t].map((x) => x.id)) + 1, codigo: cuerpo.codigo, nombre: cuerpo.nombre, descripcion: cuerpo.descripcion ?? null, activo: true }; d[t].push(f); log.push({ ruta: `POST ${a}`, cuerpo }); return { __estado: 201, ...f }; }
    if (b && (metodo === 'PATCH' || metodo === 'PUT')) { const f = d[t].find((x) => String(x.id) === b); Object.assign(f, cuerpo); log.push({ ruta: `${metodo} ${a}/${b}`, cuerpo }); return f; }
  }
  throw err(404, `The route api/${partes.join('/')} could not be found.`);
}

// ---- Supabase Auth
function sesionPara(uid, email) {
  const at = `tok-${uid}-${Math.random().toString(36).slice(2)}`;
  const rt = `ref-${Math.random().toString(36).slice(2)}`;
  tokens.set(at, uid); refresh.set(rt, uid);
  return { access_token: at, token_type: 'bearer', expires_in: 3600, expires_at: Math.floor(Date.now() / 1000) + 3600, refresh_token: rt, user: { id: uid, email, user_metadata: {} } };
}
function gotrue(metodo, ruta, q, cuerpo, h) {
  if (h.apikey !== CLAVE) return { __estado: 401, message: 'Invalid API key' };
  if (ruta === 'token' && q.get('grant_type') === 'password') {
    const a = auth.get(String(cuerpo.email || '').toLowerCase());
    if (!a || a.password !== cuerpo.password) return { __estado: 400, code: 400, error_code: 'invalid_credentials', msg: 'Invalid login credentials' };
    if (!a.confirmado) return { __estado: 400, code: 400, error_code: 'email_not_confirmed', msg: 'Email not confirmed' };
    return sesionPara(a.id, cuerpo.email);
  }
  if (ruta === 'token' && q.get('grant_type') === 'refresh_token') { const uid = refresh.get(cuerpo.refresh_token); if (!uid) return { __estado: 400, error_code: 'refresh_token_not_found', msg: 'Invalid Refresh Token' }; return sesionPara(uid, ''); }
  if (ruta === 'signup') {
    const email = String(cuerpo.email || '').toLowerCase();
    log.push({ ruta: 'signup', email, data: cuerpo.data, redirect_to: q.get('redirect_to') });
    if (auth.has(email)) return { id: uuid(), email, identities: [], user_metadata: {} };
    if (String(cuerpo.password || '').length < 6) return { __estado: 422, error_code: 'weak_password', msg: 'Password should be at least 6 characters.' };
    const id = uuid();
    auth.set(email, { id, password: cuerpo.password, confirmado: true });
    // Equivale al trigger de la base: crea la fila en usuarios, inactiva hasta que un administrador la apruebe.
    d.usuarios.push({ id, tipo_documento_id: null, numero_documento: null, nombres: cuerpo.data?.nombres || '', apellidos: cuerpo.data?.apellidos || '', correo: email, telefono: null, entidad: null, matricula_profesional: null, activo: false, ultimo_acceso_en: null, creado_en: ahora(), actualizado_en: ahora(), eliminado_en: null });
    return { id, email, identities: [{ id, provider: 'email' }], user_metadata: cuerpo.data, confirmation_sent_at: ahora() };
  }
  if (ruta === 'recover') { log.push({ ruta: 'recover', email: cuerpo.email, redirect_to: q.get('redirect_to') }); return {}; }
  if (ruta === 'user' && metodo === 'PUT') { const uid = tokens.get((h.authorization || '').replace('Bearer ', '')); if (!uid) return { __estado: 401, msg: 'invalid JWT' }; const a = [...auth.values()].find((x) => x.id === uid); a.password = cuerpo.password; return { id: uid }; }
  if (ruta === 'logout') { tokens.delete((h.authorization || '').replace('Bearer ', '')); return { __estado: 204 }; }
  return { __estado: 404, msg: 'Not found' };
}

const svg = (id) => `<svg xmlns="http://www.w3.org/2000/svg" width="400" height="300"><rect width="400" height="300" fill="#5b6166"/><circle cx="200" cy="150" r="60" fill="#2a2d30"/><text x="200" y="285" fill="#fff" font-family="sans-serif" font-size="14" text-anchor="middle">foto real ${id.slice(0, 8)}</text></svg>`;

http.createServer(async (req, res) => {
  const url = new URL(req.url, BASE);
  const cors = { 'Access-Control-Allow-Origin': '*', 'Access-Control-Allow-Headers': 'authorization, content-type, apikey, accept', 'Access-Control-Allow-Methods': 'GET,POST,PUT,PATCH,DELETE,OPTIONS' };
  if (req.method === 'OPTIONS') { res.writeHead(204, cors); return res.end(); }
  if (url.pathname === '/__usuarios') { res.writeHead(200, { ...cors, 'Content-Type': 'application/json' }); return res.end(JSON.stringify(d.usuarios.map((u) => ({ correo: u.correo, activo: u.activo, roles: rolesDe(u.id).map((x) => x.rol.codigo) })))); }
  if (url.pathname === '/__log') { res.writeHead(200, { ...cors, 'Content-Type': 'application/json' }); return res.end(JSON.stringify(log)); }
  if (url.pathname.startsWith('/files/')) { res.writeHead(200, { ...cors, 'Content-Type': 'image/svg+xml' }); return res.end(svg(url.pathname.split('/')[2])); }
  let cuerpo = {};
  try {
    if ((req.headers['content-type'] || '').startsWith('multipart/form-data')) {
      const fd = await new Request(url, { method: 'POST', headers: req.headers, body: req, duplex: 'half' }).formData();
      cuerpo = Object.fromEntries(fd.entries());
    } else {
      const chunks = []; for await (const ch of req) chunks.push(ch);
      const t = Buffer.concat(chunks).toString(); cuerpo = t ? JSON.parse(t) : {};
    }
  } catch { cuerpo = {}; }
  let r;
  try {
    if (url.pathname.startsWith('/supa/auth/v1/')) r = gotrue(req.method, url.pathname.slice('/supa/auth/v1/'.length), url.searchParams, cuerpo, req.headers);
    else if (url.pathname.startsWith('/api/')) {
      const token = (req.headers.authorization || '').replace(/^Bearer /, '');
      const uid = tokens.get(token);
      const u = uid && d.usuarios.find((x) => x.id === uid && !x.eliminado_en);
      if (!u) r = { __estado: 401, message: 'Unauthenticated.' };
      else if (!u.activo) r = { __estado: 403, message: 'Su cuenta está pendiente de aprobación.' };
      else r = await api(req.method, url.pathname.slice(5).split('/').filter(Boolean), url.searchParams, cuerpo, u);
    } else r = { __estado: 404, message: 'no' };
  } catch (e) { r = e.__estado ? e : { __estado: 500, message: 'Server Error', detalle: String(e.stack) }; console.error(e); }
  const estado = r?.__estado || 200;
  if (r && typeof r === 'object' && !Array.isArray(r)) delete r.__estado;
  res.writeHead(estado, { ...cors, 'Content-Type': 'application/json' });
  res.end(estado === 204 ? '' : JSON.stringify(r));
}).listen(PUERTO, () => console.log(`mock en ${BASE}`));
