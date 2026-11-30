// API REST SIMULADA (modo demo). Replica las rutas de routes/api.php del backend (Laravel) y su control
// de permisos ('permiso:modulo.accion'), pero responde desde los datos de prueba del navegador.
// En modo real (services/apiReal.js) estas mismas rutas de lectura corren sobre una copia en memoria
// de los datos que entrega el backend, así las vistas funcionan igual con los dos orígenes.
// Las rutas marcadas como (propuesta) no existen todavía en el backend.

import { almacen } from './almacen.js';
import { indices, consolidar, cuentaEnIndicadores, concentracion, cercanos, parametro, ESTADOS_ATENCION } from './vistas.js';
import { calcularPuntaje } from '../models/priorizacion.model.js';
import { TRANSICIONES } from '../models/reglas.js';
import { crearAzar } from '../data/util.js';
import { ErrorApi } from './error.js';

export { ErrorApi };

const azar = crearAzar(Date.now() % 100000);
const nuevoId = () => azar.uuid();
const ahoraIso = () => new Date().toISOString();
const copia = (x) => (x === undefined ? undefined : JSON.parse(JSON.stringify(x)));
const esperar = (ms) => new Promise((r) => setTimeout(r, ms));
const idDe = (db, tabla, codigo) => db[tabla].find((f) => f.codigo === codigo)?.id;
const codDe = (db, tabla, id) => db[tabla].find((f) => f.id === id)?.codigo;
const CATALOGO_RUTA = {
  'tipos-documento': 'tipos_documento', 'tipos-deterioro': 'tipos_deterioro', 'tipos-superficie': 'tipos_superficie', 'tipos-via': 'tipos_via',
  severidades: 'severidades', prioridades: 'prioridades', 'tipos-intervencion': 'tipos_intervencion', 'estados-reporte': 'estados_reporte',
  'estados-intervencion': 'estados_intervencion', comunas: 'comunas', barrios: 'barrios', roles: 'roles', permisos: 'permisos',
};

// ---------- Sesión (equivale a Supabase Auth) ----------
export function permisosDe(db, usuarioId) {
  const roles = db.usuarios_roles.filter((ur) => ur.usuario_id === usuarioId && !ur.revocado_en).map((ur) => ur.rol_id);
  const permisos = new Set(
    db.permisos_rol.filter((pr) => roles.includes(pr.rol_id) && db.roles.find((r) => r.id === pr.rol_id)?.activo !== false).map((pr) => db.permisos.find((p) => p.id === pr.permiso_id)?.codigo),
  );
  return { roles: roles.map((id) => db.roles.find((r) => r.id === id)), permisos };
}

export const auth = {
  /** signInWithPassword: en la demo cualquier contraseña sirve para las cuentas de prueba. */
  async iniciarSesion(correo) {
    await esperar(350);
    const db = almacen.db;
    const cuenta = db.auth_users.find((a) => a.email.toLowerCase() === String(correo).trim().toLowerCase());
    if (!cuenta) throw new ErrorApi(400, 'El correo o la contraseña no coinciden.');
    almacen.sesion.escribir(cuenta.id);
    const u = db.usuarios.find((x) => x.id === cuenta.id);
    if (u.activo) {
      u.ultimo_acceso_en = ahoraIso();
      db.auditoria.push({ id: db.auditoria.length + 1, usuario_id: u.id, accion: 'iniciar_sesion', entidad: 'usuarios', entidad_id: u.id, datos_anteriores: null, datos_nuevos: null, direccion_ip: '127.0.0.1', creado_en: ahoraIso() });
      almacen.guardar();
    }
    return { access_token: `demo.${cuenta.id}` };
  },
  cerrarSesion() {
    almacen.sesion.escribir(null);
  },
  usuarioId: () => almacen.sesion.leer(),
};

// ---------- Enrutador ----------
const rutas = [];
function ruta(metodo, patron, permiso, manejador) {
  rutas.push({ metodo, partes: patron.split('/').filter(Boolean), permiso, manejador });
}

function emparejar(metodo, url) {
  const [camino] = url.split('?');
  const partes = camino.split('/').filter(Boolean);
  for (const r of rutas) {
    if (r.metodo !== metodo || r.partes.length !== partes.length) continue;
    const params = {};
    let ok = true;
    for (let i = 0; i < partes.length; i++) {
      if (r.partes[i].startsWith(':')) params[r.partes[i].slice(1)] = decodeURIComponent(partes[i]);
      else if (r.partes[i] !== partes[i]) { ok = false; break; }
    }
    if (ok) return { r, params };
  }
  return null;
}

/** Corre una ruta sobre una base en memoria con el usuario y los permisos dados (demo y lectura en modo real). */
export async function ejecutarRuta(db, usuario, roles, permisos, metodo, url, { query = {}, body = null } = {}) {
  const m = emparejar(metodo, url);
  if (!m) throw new ErrorApi(404, 'Recurso no encontrado.');
  const ctx = { db, usuario, roles, permisos, puede: (p) => permisos.has(p), params: m.params, query: query || {}, body: body || {}, ix: indices(db) };
  const req = m.r.permiso;
  const autorizado = !req || (typeof req === 'function' ? req(ctx) : [].concat(req).some((p) => permisos.has(p)));
  if (!autorizado) throw new ErrorApi(403, 'No tienes permiso para esta acción.');
  const resultado = await m.r.manejador(ctx);
  return copia(resultado);
}

export async function solicitar(metodo, url, opciones = {}) {
  await esperar(90 + Math.random() * 110);
  const db = almacen.db;
  const uid = auth.usuarioId();
  const usuario = uid && db.usuarios.find((u) => u.id === uid);
  if (!usuario) throw new ErrorApi(401, 'No autenticado: token ausente, inválido o vencido.');
  if (!usuario.activo || usuario.eliminado_en) throw new ErrorApi(403, 'Tu cuenta todavía no ha sido aprobada por un administrador.');
  const { roles, permisos } = permisosDe(db, usuario.id);
  return ejecutarRuta(db, usuario, roles, permisos, metodo, url, opciones);
}

// ---------- Utilidades de los manejadores ----------
function registrarAuditoria(ctx, accion, entidad, entidad_id, antes, despues) {
  ctx.db.auditoria.push({ id: ctx.db.auditoria.length + 1, usuario_id: ctx.usuario.id, accion, entidad, entidad_id: String(entidad_id), datos_anteriores: antes, datos_nuevos: despues, direccion_ip: '127.0.0.1', creado_en: ahoraIso() });
}
function errorValidacion(errores) {
  throw new ErrorApi(422, 'Error de validación.', errores);
}
function reporteO404(ctx) {
  const r = ctx.db.reportes.find((x) => x.id === ctx.params.reporte && !x.eliminado_en);
  if (!r) throw new ErrorApi(404, 'Reporte no encontrado.');
  return r;
}
function cambiarEstadoReporte(ctx, r, nuevo, comentario = null) {
  const anterior = r.estado_reporte_id;
  const nuevoId = idDe(ctx.db, 'estados_reporte', nuevo);
  if (anterior === nuevoId) return;
  r.estado_reporte_id = nuevoId;
  ctx.db.reportes_historial.push({ id: ctx.db.reportes_historial.length + 1, reporte_id: r.id, estado_anterior_id: anterior, estado_nuevo_id: nuevoId, usuario_id: ctx.usuario.id, comentario, cambiado_en: ahoraIso() });
}

function filtrarConsolidados(ctx, lista, q) {
  const desde = q.desde ? Date.parse(q.desde) : null;
  const hasta = q.hasta ? Date.parse(q.hasta) + (q.hasta.length === 10 ? 86399999 : 0) : null;
  const texto = (q.q || '').trim().toLowerCase();
  return lista.filter((c) => {
    if (q.comuna_id && c.comuna_id !== Number(q.comuna_id)) return false;
    if (q.barrio_id && c.barrio_id !== Number(q.barrio_id)) return false;
    if (q.severidad && (c.severidad?.codigo || 'sin') !== q.severidad && ![].concat(q.severidad).includes(c.severidad?.codigo || 'sin')) return false;
    if (q.estado && ![].concat(q.estado).includes(c.estado)) return false;
    if (q.tipo_deterioro_id && c.tipo_deterioro_id_efectivo !== Number(q.tipo_deterioro_id)) return false;
    if (q.estado_ia && c.estado_ia !== q.estado_ia) return false;
    if (q.con_alertas && !c.alertas.length) return false;
    if (desde && Date.parse(c.capturado_en) < desde) return false;
    if (hasta && Date.parse(c.capturado_en) > hasta) return false;
    if (texto) {
      const campos = [c.id, c.codigo_local, c.via_sector, c.barrio, c.comuna, c.punto_referencia, c.reportante].filter(Boolean).join(' ').toLowerCase();
      if (!campos.includes(texto)) return false;
    }
    return true;
  });
}

function todosConsolidados(ctx, { incluirCancelados = false } = {}) {
  return ctx.db.reportes.filter((r) => !r.eliminado_en && (incluirCancelados || !r.cancelado_en)).map((r) => consolidar(ctx.db, r, ctx.ix));
}

function paginar(lista, q, porPagina = 20) {
  const per_page = Number(q.per_page) || porPagina;
  const current_page = Math.max(1, Number(q.page) || 1);
  const last_page = Math.max(1, Math.ceil(lista.length / per_page));
  return { current_page, last_page, per_page, total: lista.length, data: lista.slice((current_page - 1) * per_page, current_page * per_page) };
}

// ---------- Rutas ----------
ruta('GET', 'me', null, (ctx) => ({
  ...ctx.usuario,
  roles: ctx.roles.map((r) => r.codigo),
  roles_nombres: ctx.roles.map((r) => r.nombre),
  permisos: [...ctx.permisos],
}));

// Vista 1. Dashboard
ruta('GET', 'dashboard/resumen', 'dashboard.ver', (ctx) => {
  const lista = filtrarConsolidados(ctx, todosConsolidados(ctx), ctx.query).filter(cuentaEnIndicadores);
  const por = (f) => lista.reduce((m, c) => { const k = f(c); if (k) m[k] = (m[k] || 0) + 1; return m; }, {});
  const pendientes = lista.filter((c) => ['recibido', 'en_revision'].includes(c.estado));
  const masAntiguo = pendientes.sort((a, b) => Date.parse(a.recibido_en) - Date.parse(b.recibido_en))[0];
  return {
    total: lista.length,
    pendientes_revision: pendientes.length,
    pendiente_mas_antiguo: masAntiguo ? masAntiguo.recibido_en : null,
    por_estado_reporte: por((c) => c.estado),
    por_severidad: por((c) => (c.estado === 'rechazado' ? null : c.severidad?.codigo || 'sin_clasificar')),
    por_estado_atencion: por((c) => c.estado_atencion),
    intervenciones_en_ejecucion: ctx.db.intervenciones.filter((i) => codDe(ctx.db, 'estados_intervencion', i.estado_intervencion_id) === 'en_ejecucion').length,
    alta_sin_atender: lista.filter((c) => c.severidad?.codigo === 'alta' && c.estado_atencion === 'sin_intervencion').length,
    estados_atencion: ESTADOS_ATENCION,
  };
});

ruta('GET', 'dashboard/distribucion', 'dashboard.ver', (ctx) => {
  const lista = filtrarConsolidados(ctx, todosConsolidados(ctx), ctx.query).filter((c) => cuentaEnIndicadores(c) && c.estado !== 'rechazado');
  const comunas = ctx.db.comunas.map((co) => {
    const de = lista.filter((c) => c.comuna_id === co.id);
    return { comuna_id: co.id, nombre: co.nombre, geometria: co.geometria, total: de.length, abiertos: de.filter((c) => ['recibido', 'en_revision'].includes(c.estado) || c.estado_atencion === 'sin_intervencion' || ['pendiente', 'programada', 'en_ejecucion'].includes(c.estado_atencion)).length, alta: de.filter((c) => c.severidad?.codigo === 'alta').length };
  });
  const barrios = ctx.db.barrios.map((b) => ({ barrio_id: b.id, nombre: b.nombre, comuna_id: b.comuna_id, total: lista.filter((c) => c.barrio_id === b.id).length })).filter((b) => b.total).sort((a, b) => b.total - a.total);
  // Reportes recibidos por semana (12 semanas)
  const semana = 7 * 86400000;
  const fin = Date.now();
  const semanas = Array.from({ length: 12 }, (_, i) => {
    const hasta = fin - (11 - i) * semana;
    const desde = hasta - semana;
    return { desde: new Date(desde).toISOString(), hasta: new Date(hasta).toISOString(), total: ctx.db.reportes.filter((r) => !r.eliminado_en && Date.parse(r.recibido_en) > desde && Date.parse(r.recibido_en) <= hasta).length };
  });
  return { por_comuna: comunas, por_barrio: barrios, por_semana: semanas };
});

// Vista 2. Mapa
ruta('GET', 'mapa/reportes', 'mapa.ver', (ctx) => {
  let lista = filtrarConsolidados(ctx, todosConsolidados(ctx), ctx.query);
  if (!ctx.query.incluir_descartados) lista = lista.filter((c) => !['rechazado', 'duplicado'].includes(c.estado));
  const conFoto = ctx.puede('mapa.ver_fotografias');
  return {
    type: 'FeatureCollection',
    features: lista.slice(0, Number(ctx.query.limite) || 2000).map((c) => ({
      type: 'Feature',
      geometry: c.ubicacion,
      properties: {
        id: c.id, estado: c.estado, estado_nombre: c.estado_nombre, severidad: c.severidad?.codigo || null, severidad_nivel: c.severidad?.nivel || null, fuente_severidad: c.fuente_severidad,
        tipo_deterioro: c.tipo_deterioro?.nombre || null, fuente_tipo: c.fuente_tipo, comuna: c.comuna, barrio: c.barrio, via_sector: c.via_sector, punto_referencia: c.punto_referencia, capturado_en: c.capturado_en,
        precision_gps_m: c.precision_gps_m, estado_atencion: c.estado_atencion, prioridad: c.prioridad?.nombre || null, intervencion: c.intervencion,
        foto: conFoto && c.foto ? { id: c.foto.id, _demo_tipo: c.foto._demo_tipo } : null, total_fotos: c.total_fotos,
      },
    })),
  };
});

ruta('GET', 'mapa/concentracion', 'mapa.ver', (ctx) => {
  const lista = todosConsolidados(ctx).filter((c) => cuentaEnIndicadores(c) && c.estado !== 'rechazado' && c.estado_atencion !== 'finalizada');
  const k = concentracion(ctx.db, lista);
  const minimo = Number(ctx.query.minimo) || 2;
  const grupos = new Map();
  for (const c of lista) {
    const g = k.grupos.get(c.id);
    if (!g) continue;
    if (!grupos.has(g)) grupos.set(g, []);
    grupos.get(g).push(c);
  }
  const features = [...grupos.entries()].filter(([, l]) => l.length >= minimo).map(([g, l]) => ({
    type: 'Feature',
    geometry: { type: 'Point', coordinates: [l.reduce((s, c) => s + c.longitud, 0) / l.length, l.reduce((s, c) => s + c.latitud, 0) / l.length] },
    properties: { grupo_id: g, total_reportes: l.length, reportes: l.map((c) => c.id), barrio: l[0].barrio, comuna: l[0].comuna, alta: l.filter((c) => c.severidad?.codigo === 'alta').length },
  })).sort((a, b) => b.properties.total_reportes - a.properties.total_reportes);
  return { type: 'FeatureCollection', radio_m: k.radio, features };
});

ruta('GET', 'fotografias/:fotografia', (ctx) => ctx.puede('reportes.ver_todos') || ctx.puede('mapa.ver_fotografias') || ctx.puede('reportes.ver_propios'), (ctx) => {
  const f = ctx.db.fotografias.find((x) => x.id === ctx.params.fotografia);
  if (!f) throw new ErrorApi(404, 'Fotografía no encontrada.');
  return f;
});

// Vista 3. Gestión de reportes
ruta('GET', 'reportes/mis-reportes', 'reportes.ver_propios', (ctx) => {
  const lista = ctx.db.reportes.filter((r) => r.usuario_id === ctx.usuario.id && !r.eliminado_en).map((r) => {
    const c = consolidar(ctx.db, r, ctx.ix);
    const historial = ctx.db.reportes_historial.filter((h) => h.reporte_id === r.id).map((h) => ({ ...h, estado_nuevo: codDe(ctx.db, 'estados_reporte', h.estado_nuevo_id) }));
    return { ...c, historial, reportante: undefined };
  }).sort((a, b) => Date.parse(b.capturado_en) - Date.parse(a.capturado_en));
  return { data: lista, total: lista.length };
});

ruta('GET', 'reportes', 'reportes.ver_todos', (ctx) => {
  const q = ctx.query;
  const base = filtrarConsolidados(ctx, todosConsolidados(ctx, { incluirCancelados: true }), { ...q, estado: undefined });
  const conteos = base.reduce((m, c) => { const k = c.cancelado_en ? 'cancelado' : c.estado; m[k] = (m[k] || 0) + 1; return m; }, {});
  let lista = q.estado === 'cancelado' ? base.filter((c) => c.cancelado_en) : base.filter((c) => !c.cancelado_en && (!q.estado || [].concat(q.estado).includes(c.estado)));
  const orden = q.orden || 'recibido_desc';
  const nivelSev = (c) => c.severidad?.nivel || 0;
  lista.sort({
    recibido_desc: (a, b) => Date.parse(b.recibido_en) - Date.parse(a.recibido_en),
    recibido_asc: (a, b) => Date.parse(a.recibido_en) - Date.parse(b.recibido_en),
    severidad_desc: (a, b) => nivelSev(b) - nivelSev(a) || Date.parse(a.recibido_en) - Date.parse(b.recibido_en),
    capturado_desc: (a, b) => Date.parse(b.capturado_en) - Date.parse(a.capturado_en),
  }[orden]);
  if (q.todos) return { data: lista, total: lista.length, conteos };
  return { ...paginar(lista, q), conteos };
});

ruta('GET', 'reportes/:reporte', (ctx) => ctx.puede('reportes.ver_todos') || ctx.puede('reportes.ver_propios'), (ctx) => {
  const r = reporteO404(ctx);
  if (!ctx.puede('reportes.ver_todos') && r.usuario_id !== ctx.usuario.id) throw new ErrorApi(403, 'Solo puedes ver tus propios reportes.');
  const c = consolidar(ctx.db, r, ctx.ix);
  const disp = r.dispositivo_id ? ctx.ix.dispositivos.get(r.dispositivo_id) : null;
  const usuario = ctx.ix.usuarios.get(r.usuario_id);
  return {
    ...c,
    dispositivo: disp,
    reportante_detalle: ctx.puede('reportes.ver_todos') && usuario ? { nombres: usuario.nombres, apellidos: usuario.apellidos, correo: usuario.correo, telefono: usuario.telefono, reportes: ctx.db.reportes.filter((x) => x.usuario_id === usuario.id).length } : null,
    umbral_ia: parametro(ctx.db, 'ia.umbral_confianza', 0.7),
    umbral_exif_m: parametro(ctx.db, 'exif.distancia_maxima_m', 50),
    principal: (() => { const x = r.reporte_principal_id && ctx.db.reportes.find((y) => y.id === r.reporte_principal_id); return x ? consolidar(ctx.db, x, ctx.ix) : null; })(),
    duplicados: ctx.db.reportes.filter((x) => x.reporte_principal_id === r.id).map((x) => ({ id: x.id, capturado_en: x.capturado_en })),
  };
});

ruta('GET', 'reportes/:reporte/fotografias', (ctx) => ctx.puede('reportes.ver_todos') || ctx.puede('reportes.ver_propios'), (ctx) => {
  const r = reporteO404(ctx);
  const fotos = ctx.db.fotografias.filter((f) => f.reporte_id === r.id).sort((a, b) => b.es_principal - a.es_principal);
  return fotos.map((f) => ({ ...f, clasificaciones: ctx.db.clasificaciones_ia.filter((c) => c.fotografia_id === f.id).sort((a, b) => Date.parse(b.procesado_en) - Date.parse(a.procesado_en)) }));
});

// (propuesta) historial de estados del reporte: reportes_historial
ruta('GET', 'reportes/:reporte/historial', (ctx) => ctx.puede('reportes.ver_todos') || ctx.puede('reportes.ver_propios'), (ctx) => {
  const r = reporteO404(ctx);
  return ctx.db.reportes_historial.filter((h) => h.reporte_id === r.id).map((h) => {
    const u = h.usuario_id ? ctx.ix.usuarios.get(h.usuario_id) : null;
    return { ...h, estado_anterior: codDe(ctx.db, 'estados_reporte', h.estado_anterior_id), estado_nuevo: codDe(ctx.db, 'estados_reporte', h.estado_nuevo_id), usuario: u ? `${u.nombres} ${u.apellidos}` : null };
  });
});

// (propuesta) reportes cercanos para sugerir duplicados
ruta('GET', 'reportes/:reporte/cercanos', 'reportes.ver_todos', (ctx) => {
  const r = reporteO404(ctx);
  return cercanos(ctx.db, r, Number(ctx.query.radio) || 40).map(({ r: x, d }) => ({ ...consolidar(ctx.db, x, ctx.ix), distancia_m: Math.round(d) }));
});

ruta('GET', 'reportes/:reporte/sincronizaciones', 'reportes.ver_todos', (ctx) => {
  const r = reporteO404(ctx);
  return ctx.db.sincronizaciones.filter((s) => s.codigo_local === r.codigo_local).sort((a, b) => Date.parse(a.intentado_en) - Date.parse(b.intentado_en));
});

ruta('POST', 'reportes/:reporte/revision', 'reportes.validar', (ctx) => {
  const r = reporteO404(ctx);
  if (codDe(ctx.db, 'estados_reporte', r.estado_reporte_id) === 'recibido') {
    cambiarEstadoReporte(ctx, r, 'en_revision');
    registrarAuditoria(ctx, 'abrir_revision', 'reportes', r.id, { estado: 'recibido' }, { estado: 'en_revision' });
    almacen.guardar();
  }
  return r;
});

ruta('POST', 'reportes/:reporte/duplicado', 'reportes.marcar_duplicado', (ctx) => {
  const r = reporteO404(ctx);
  const principal = ctx.db.reportes.find((x) => x.id === ctx.body.reporte_principal_id);
  if (!principal || principal.id === r.id) errorValidacion({ reporte_principal_id: ['Elige un reporte principal válido.'] });
  r.reporte_principal_id = principal.id;
  cambiarEstadoReporte(ctx, r, 'duplicado', 'Marcado como duplicado.');
  registrarAuditoria(ctx, 'marcar_duplicado', 'reportes', r.id, { reporte_principal_id: null }, { reporte_principal_id: principal.id });
  almacen.guardar();
  return r;
});

// Deshace un rechazo hecho por error: el reporte vuelve a "En revisión" y la validación de rechazo pasa al historial.
ruta('POST', 'reportes/:reporte/restaurar', 'reportes.rechazar', (ctx) => {
  const r = reporteO404(ctx);
  if (codDe(ctx.db, 'estados_reporte', r.estado_reporte_id) !== 'rechazado') throw new ErrorApi(409, 'Solo se pueden restaurar reportes rechazados.');
  ctx.db.validaciones.filter((v) => v.reporte_id === r.id && v.es_vigente).forEach((v) => (v.es_vigente = false));
  cambiarEstadoReporte(ctx, r, 'en_revision', 'Restaurado tras un rechazo.');
  registrarAuditoria(ctx, 'restaurar', 'reportes', r.id, { estado: 'rechazado' }, { estado: 'en_revision' });
  almacen.guardar();
  return r;
});

ruta('GET', 'reportes/:reporte/validaciones', 'reportes.ver_todos', (ctx) => {
  const r = reporteO404(ctx);
  return ctx.db.validaciones.filter((v) => v.reporte_id === r.id).sort((a, b) => Date.parse(b.validado_en) - Date.parse(a.validado_en)).map((v) => {
    const u = ctx.ix.usuarios.get(v.usuario_id);
    return { ...v, usuario: u ? `${u.nombres} ${u.apellidos}` : null, matricula: u?.matricula_profesional };
  });
});

ruta('POST', 'reportes/:reporte/validaciones', 'reportes.validar', (ctx) => {
  const r = reporteO404(ctx);
  const b = ctx.body;
  const permisoPor = { aprobado: 'reportes.aprobar', corregido: 'reportes.corregir', rechazado: 'reportes.rechazar', duplicado: 'reportes.marcar_duplicado' };
  if (!permisoPor[b.decision]) errorValidacion({ decision: ['Decisión no válida.'] });
  if (!ctx.puede(permisoPor[b.decision])) throw new ErrorApi(403, 'No tienes permiso para esta decisión.');
  const errores = {};
  if (['aprobado', 'corregido'].includes(b.decision) && !b.severidad_id) errores.severidad_id = ['La severidad es obligatoria para aprobar.'];
  if (b.decision === 'rechazado' && !b.motivo_rechazo) errores.motivo_rechazo = ['El motivo es obligatorio al rechazar.'];
  if (b.decision === 'duplicado' && !b.reporte_principal_id) errores.reporte_principal_id = ['Elige el reporte principal.'];
  if (Object.keys(errores).length) errorValidacion(errores);

  const num = (v) => (v === '' || v == null ? null : Number(v));
  const clasif = b.clasificacion_ia_id ? ctx.db.clasificaciones_ia.find((c) => c.id === b.clasificacion_ia_id) : null;
  ctx.db.validaciones.filter((v) => v.reporte_id === r.id && v.es_vigente).forEach((v) => (v.es_vigente = false));
  const largo = num(b.largo_cm), ancho = num(b.ancho_cm);
  const v = {
    id: nuevoId(), reporte_id: r.id, usuario_id: ctx.usuario.id, clasificacion_ia_id: clasif?.id ?? null, decision: b.decision,
    tipo_deterioro_id: num(b.tipo_deterioro_id), severidad_id: num(b.severidad_id), tipo_superficie_id: num(b.tipo_superficie_id),
    largo_cm: largo, ancho_cm: ancho, profundidad_cm: num(b.profundidad_cm), area_cm2: largo != null && ancho != null ? Math.round(largo * ancho * 100) / 100 : null,
    coincide_con_ia: clasif && b.tipo_deterioro_id ? clasif.tipo_deterioro_id === Number(b.tipo_deterioro_id) : null,
    motivo_rechazo: b.decision === 'rechazado' ? b.motivo_rechazo : null, observacion: b.observacion || null, es_vigente: true, validado_en: ahoraIso(),
  };
  ctx.db.validaciones.push(v);
  if (b.tipo_via_id) r.tipo_via_id = Number(b.tipo_via_id);
  if (b.decision === 'duplicado') r.reporte_principal_id = b.reporte_principal_id;
  const destino = b.decision === 'corregido' ? 'aprobado' : b.decision;
  const antes = codDe(ctx.db, 'estados_reporte', r.estado_reporte_id);
  if (antes === 'recibido') cambiarEstadoReporte(ctx, r, 'en_revision');
  cambiarEstadoReporte(ctx, r, destino, b.decision === 'corregido' ? 'Aprobado con correcciones.' : null);
  registrarAuditoria(ctx, { aprobado: 'aprobar', corregido: 'corregir', rechazado: 'rechazar', duplicado: 'marcar_duplicado' }[b.decision], 'reportes', r.id, { estado: antes }, { estado: destino, decision: b.decision });
  almacen.guardar();
  return { validacion: v, estado_reporte: ctx.db.estados_reporte.find((e) => e.id === r.estado_reporte_id) };
});

ruta('GET', 'reportes/:reporte/priorizaciones', 'priorizacion.ver', (ctx) => {
  const r = reporteO404(ctx);
  return ctx.db.priorizaciones.filter((p) => p.reporte_id === r.id).sort((a, b) => Date.parse(b.asignada_en) - Date.parse(a.asignada_en)).map((p) => {
    const u = ctx.ix.usuarios.get(p.usuario_id);
    return { ...p, prioridad: ctx.ix.prioridades.get(p.prioridad_id), usuario: u ? `${u.nombres} ${u.apellidos}` : null };
  });
});

// (propuesta) puntaje sugerido con los criterios del diccionario
ruta('GET', 'reportes/:reporte/puntaje', 'priorizacion.ver', (ctx) => {
  const r = reporteO404(ctx);
  const c = consolidar(ctx.db, r, ctx.ix);
  const activos = todosConsolidados(ctx).filter((x) => cuentaEnIndicadores(x) && x.estado !== 'rechazado');
  const k = concentracion(ctx.db, activos);
  return calcularPuntaje({ severidadNivel: c.severidad?.nivel, areaCm2: c.validacion?.area_cm2, concentracion: k.de(r.id), tipoViaNivel: c.tipo_via?.nivel });
});

ruta('POST', 'reportes/:reporte/priorizacion', 'priorizacion.asignar', (ctx) => {
  const r = reporteO404(ctx);
  if (codDe(ctx.db, 'estados_reporte', r.estado_reporte_id) !== 'aprobado') throw new ErrorApi(422, 'Solo se priorizan reportes aprobados.', { reporte: ['El reporte no está aprobado.'] });
  if (!ctx.body.prioridad_id) errorValidacion({ prioridad_id: ['Elige una prioridad.'] });
  const antes = ctx.db.priorizaciones.find((p) => p.reporte_id === r.id && p.es_vigente);
  if (antes) antes.es_vigente = false;
  const p = { id: nuevoId(), reporte_id: r.id, prioridad_id: Number(ctx.body.prioridad_id), puntaje: ctx.body.puntaje ?? null, criterios: ctx.body.criterios ?? null, justificacion: ctx.body.justificacion || null, usuario_id: ctx.usuario.id, es_vigente: true, asignada_en: ahoraIso() };
  ctx.db.priorizaciones.push(p);
  registrarAuditoria(ctx, 'priorizar', 'priorizaciones', p.id, antes ? { prioridad_id: antes.prioridad_id } : null, { prioridad_id: p.prioridad_id, puntaje: p.puntaje });
  almacen.guardar();
  return p;
});

ruta('GET', 'priorizaciones', 'priorizacion.ver', (ctx) => {
  const aprobados = todosConsolidados(ctx).filter((c) => c.estado === 'aprobado');
  const activos = todosConsolidados(ctx).filter((x) => cuentaEnIndicadores(x) && x.estado !== 'rechazado');
  const k = concentracion(ctx.db, activos);
  const con = aprobados.map((c) => ({
    ...c,
    concentracion: k.de(c.id),
    puntaje_sugerido: calcularPuntaje({ severidadNivel: c.severidad?.nivel, areaCm2: c.validacion?.area_cm2, concentracion: k.de(c.id), tipoViaNivel: c.tipo_via?.nivel }).total,
  }));
  if (ctx.query.sin_prioridad) {
    const lista = con.filter((c) => !c.priorizacion).sort((a, b) => b.puntaje_sugerido - a.puntaje_sugerido);
    return { data: lista, total: lista.length };
  }
  const lista = con.filter((c) => c.priorizacion).sort((a, b) => (b.prioridad?.nivel || 0) - (a.prioridad?.nivel || 0) || (b.priorizacion.puntaje || 0) - (a.priorizacion.puntaje || 0));
  return { data: lista, total: lista.length };
});

// Vista 4. Intervenciones
function intervencionDetalle(ctx, it) {
  const vinculos = ctx.db.intervenciones_reportes.filter((v) => v.intervencion_id === it.id);
  const reportes = vinculos.map((v) => ctx.db.reportes.find((r) => r.id === v.reporte_id)).filter(Boolean).map((r) => consolidar(ctx.db, r, ctx.ix));
  const nombre = (id) => { const u = id ? ctx.ix.usuarios.get(id) : null; return u ? `${u.nombres} ${u.apellidos}` : null; };
  const estado = codDe(ctx.db, 'estados_intervencion', it.estado_intervencion_id);
  const hoy = new Date().toISOString().slice(0, 10);
  return {
    ...it,
    estado,
    estado_nombre: ctx.ix.estados_intervencion.get(it.estado_intervencion_id)?.nombre || estado,
    tipo: ctx.ix.tipos_intervencion.get(it.tipo_intervencion_id),
    responsable: nombre(it.responsable_usuario_id),
    registrada_por: nombre(it.usuario_id),
    reportes,
    retrasada: (estado === 'en_ejecucion' && it.fecha_programada_fin && it.fecha_programada_fin < hoy) || (estado === 'programada' && it.fecha_programada_inicio && it.fecha_programada_inicio < hoy),
    prioridad_max: reportes.reduce((m, r) => (r.prioridad && (!m || r.prioridad.nivel > m.nivel) ? r.prioridad : m), null),
    evidencias: ctx.db.evidencias_intervencion.filter((e) => e.intervencion_id === it.id).length,
  };
}

ruta('GET', 'intervenciones', 'intervenciones.ver', (ctx) => {
  let lista = ctx.db.intervenciones.map((it) => intervencionDetalle(ctx, it));
  if (ctx.query.responsable === 'yo') lista = lista.filter((i) => i.responsable_usuario_id === ctx.usuario.id);
  lista.sort((a, b) => Date.parse(b.creado_en) - Date.parse(a.creado_en));
  return { data: lista, total: lista.length };
});

ruta('POST', 'intervenciones', 'intervenciones.programar', (ctx) => {
  const b = ctx.body;
  const errores = {};
  if (!b.tipo_intervencion_id) errores.tipo_intervencion_id = ['Elige el tipo de obra.'];
  if (!b.reportes?.length) errores.reportes = ['Elige al menos un reporte.'];
  if (b.fecha_programada_inicio && b.fecha_programada_fin && b.fecha_programada_fin < b.fecha_programada_inicio) errores.fecha_programada_fin = ['El fin no puede ser antes del inicio.'];
  if (Object.keys(errores).length) errorValidacion(errores);
  const n = ctx.db.intervenciones.length + 1;
  const programada = b.fecha_programada_inicio && b.fecha_programada_fin;
  const it = {
    id: nuevoId(), codigo: `INT-2026-${String(n).padStart(4, '0')}`, tipo_intervencion_id: Number(b.tipo_intervencion_id),
    estado_intervencion_id: idDe(ctx.db, 'estados_intervencion', 'pendiente'), descripcion: b.descripcion || null,
    fecha_programada_inicio: b.fecha_programada_inicio || null, fecha_programada_fin: b.fecha_programada_fin || null, fecha_inicio_real: null, fecha_fin_real: null,
    responsable_usuario_id: b.responsable_usuario_id || null, ejecutor: b.ejecutor || null, costo_estimado: b.costo_estimado === '' || b.costo_estimado == null ? null : Number(b.costo_estimado),
    costo_real: null, area_intervenida_m2: null, observaciones: null, usuario_id: ctx.usuario.id, creado_en: ahoraIso(), actualizado_en: ahoraIso(),
  };
  ctx.db.intervenciones.push(it);
  b.reportes.forEach((rid) => ctx.db.intervenciones_reportes.push({ id: nuevoId(), intervencion_id: it.id, reporte_id: rid }));
  const hist = (de, a) => ctx.db.intervenciones_historial.push({ id: ctx.db.intervenciones_historial.length + 1, intervencion_id: it.id, estado_anterior_id: de ? idDe(ctx.db, 'estados_intervencion', de) : null, estado_nuevo_id: idDe(ctx.db, 'estados_intervencion', a), usuario_id: ctx.usuario.id, comentario: de ? null : 'Intervención registrada.', cambiado_en: ahoraIso() });
  hist(null, 'pendiente');
  if (programada) { it.estado_intervencion_id = idDe(ctx.db, 'estados_intervencion', 'programada'); hist('pendiente', 'programada'); }
  registrarAuditoria(ctx, 'crear', 'intervenciones', it.id, null, { codigo: it.codigo, reportes: b.reportes.length });
  almacen.guardar();
  return intervencionDetalle(ctx, it);
});

function intervencionO404(ctx) {
  const it = ctx.db.intervenciones.find((x) => x.id === ctx.params.intervencion);
  if (!it) throw new ErrorApi(404, 'Intervención no encontrada.');
  return it;
}

ruta('GET', 'intervenciones/:intervencion', 'intervenciones.ver', (ctx) => {
  const it = intervencionO404(ctx);
  const d = intervencionDetalle(ctx, it);
  const nombre = (id) => { const u = id ? ctx.ix.usuarios.get(id) : null; return u ? `${u.nombres} ${u.apellidos}` : null; };
  d.historial = ctx.db.intervenciones_historial.filter((h) => h.intervencion_id === it.id).map((h) => ({ ...h, estado_anterior: codDe(ctx.db, 'estados_intervencion', h.estado_anterior_id), estado_nuevo: codDe(ctx.db, 'estados_intervencion', h.estado_nuevo_id), usuario: nombre(h.usuario_id) }));
  d.evidencias_lista = ctx.db.evidencias_intervencion.filter((e) => e.intervencion_id === it.id).map((e) => ({ ...e, usuario: nombre(e.usuario_id) }));
  d.transiciones = TRANSICIONES[d.estado];
  return d;
});

ruta('PATCH', 'intervenciones/:intervencion', 'intervenciones.programar', (ctx) => {
  const it = intervencionO404(ctx);
  const permitidos = ['tipo_intervencion_id', 'descripcion', 'fecha_programada_inicio', 'fecha_programada_fin', 'responsable_usuario_id', 'ejecutor', 'costo_estimado', 'observaciones'];
  const antes = {};
  for (const k of permitidos) if (k in ctx.body) { antes[k] = it[k]; it[k] = ctx.body[k] === '' ? null : ctx.body[k]; }
  if (it.costo_estimado != null) it.costo_estimado = Number(it.costo_estimado);
  it.actualizado_en = ahoraIso();
  registrarAuditoria(ctx, 'actualizar', 'intervenciones', it.id, antes, Object.fromEntries(Object.keys(antes).map((k) => [k, it[k]])));
  almacen.guardar();
  return intervencionDetalle(ctx, it);
});

ruta('POST', 'intervenciones/:intervencion/estado', 'intervenciones.actualizar_estado', (ctx) => {
  const it = intervencionO404(ctx);
  const actual = codDe(ctx.db, 'estados_intervencion', it.estado_intervencion_id);
  const destino = ctx.body.estado;
  if (!TRANSICIONES[actual]?.includes(destino)) throw new ErrorApi(422, `No se puede pasar de ${actual} a ${destino}.`, { estado: ['Transición no permitida.'] });
  if (destino === 'cancelada' && !ctx.puede('intervenciones.programar')) throw new ErrorApi(403, 'Solo quien programa las obras puede cancelarlas.');
  const b = ctx.body;
  for (const k of ['fecha_programada_inicio', 'fecha_programada_fin', 'fecha_inicio_real', 'fecha_fin_real', 'area_intervenida_m2', 'costo_real']) if (b[k] !== undefined && b[k] !== '') it[k] = ['area_intervenida_m2', 'costo_real'].includes(k) ? Number(b[k]) : b[k];
  if (destino === 'cancelada' || b.comentario) it.observaciones = b.comentario || it.observaciones;
  it.estado_intervencion_id = idDe(ctx.db, 'estados_intervencion', destino);
  it.actualizado_en = ahoraIso();
  ctx.db.intervenciones_historial.push({ id: ctx.db.intervenciones_historial.length + 1, intervencion_id: it.id, estado_anterior_id: idDe(ctx.db, 'estados_intervencion', actual), estado_nuevo_id: it.estado_intervencion_id, usuario_id: ctx.usuario.id, comentario: b.comentario || null, cambiado_en: ahoraIso() });
  registrarAuditoria(ctx, 'cambiar_estado', 'intervenciones', it.id, { estado: actual }, { estado: destino });
  almacen.guardar();
  return intervencionDetalle(ctx, it);
});

ruta('POST', 'intervenciones/:intervencion/reportes', 'intervenciones.programar', (ctx) => {
  const it = intervencionO404(ctx);
  const rid = ctx.body.reporte_id;
  if (!ctx.db.intervenciones_reportes.some((v) => v.intervencion_id === it.id && v.reporte_id === rid)) ctx.db.intervenciones_reportes.push({ id: nuevoId(), intervencion_id: it.id, reporte_id: rid });
  almacen.guardar();
  return intervencionDetalle(ctx, it);
});

ruta('DELETE', 'intervenciones/:intervencion/reportes/:reporte', 'intervenciones.programar', (ctx) => {
  const it = intervencionO404(ctx);
  const vinculos = ctx.db.intervenciones_reportes.filter((v) => v.intervencion_id === it.id);
  if (vinculos.length <= 1) throw new ErrorApi(422, 'Una intervención debe atender al menos un reporte.');
  if (ctx.db.evidencias_intervencion.some((e) => e.intervencion_id === it.id && e.reporte_id === ctx.params.reporte)) throw new ErrorApi(422, 'Ese reporte ya tiene evidencias cargadas; no se puede retirar.');
  ctx.db.intervenciones_reportes = ctx.db.intervenciones_reportes.filter((v) => !(v.intervencion_id === it.id && v.reporte_id === ctx.params.reporte));
  registrarAuditoria(ctx, 'retirar_reporte', 'intervenciones', it.id, { reporte_id: ctx.params.reporte }, null);
  almacen.guardar();
  return intervencionDetalle(ctx, it);
});

ruta('GET', 'intervenciones/:intervencion/evidencias', 'intervenciones.ver', (ctx) => {
  const it = intervencionO404(ctx);
  return ctx.db.evidencias_intervencion.filter((e) => e.intervencion_id === it.id);
});

ruta('POST', 'intervenciones/:intervencion/evidencias', 'intervenciones.cargar_evidencias', (ctx) => {
  const it = intervencionO404(ctx);
  const b = ctx.body;
  if (!['antes', 'durante', 'despues'].includes(b.momento)) errorValidacion({ momento: ['Elige el momento de la obra.'] });
  if (!b.nombre_archivo) errorValidacion({ archivo: ['Elige un archivo de imagen.'] });
  const e = {
    id: nuevoId(), intervencion_id: it.id, reporte_id: b.reporte_id || null, momento: b.momento, nombre_archivo: b.nombre_archivo,
    url_almacenamiento: `intervenciones/${it.codigo}/${b.momento}-${azar.hex(6)}.jpg`, hash_sha256: azar.hex(64), tamano_bytes: b.tamano_bytes || 1,
    tipo_mime: b.tipo_mime || 'image/jpeg', latitud: null, longitud: null, descripcion: b.descripcion || null, tomada_en: b.tomada_en || null,
    usuario_id: ctx.usuario.id, subida_en: ahoraIso(), _demo_tipo: b._demo_tipo || 'hueco', _demo_imagen: b._demo_imagen || null,
  };
  ctx.db.evidencias_intervencion.push(e);
  registrarAuditoria(ctx, 'cargar_evidencia', 'evidencias_intervencion', it.id, null, { momento: e.momento, codigo: it.codigo });
  almacen.guardar();
  return e;
});

// Recepción y auditoría
ruta('GET', 'sincronizaciones', 'reportes.ver_todos', (ctx) => {
  let lista = [...ctx.db.sincronizaciones].sort((a, b) => Date.parse(b.intentado_en) - Date.parse(a.intentado_en));
  if (ctx.query.resultado) lista = lista.filter((s) => s.resultado === ctx.query.resultado);
  const nombre = (id) => { const u = id ? ctx.ix.usuarios.get(id) : null; return u ? `${u.nombres} ${u.apellidos}` : null; };
  const conteos = ctx.db.sincronizaciones.reduce((m, s) => ((m[s.resultado] = (m[s.resultado] || 0) + 1), m), {});
  const pag = paginar(lista, ctx.query, 25);
  pag.data = pag.data.map((s) => ({ ...s, dispositivo: ctx.ix.dispositivos.get(s.dispositivo_id), usuario: nombre(s.usuario_id) }));
  return { ...pag, conteos, dispositivos: ctx.db.dispositivos.length, version_antigua: ctx.db.dispositivos.filter((d) => d.version_app === '0.9.5').length };
});

ruta('GET', 'auditoria', 'auditoria.ver', (ctx) => {
  let lista = [...ctx.db.auditoria].sort((a, b) => Date.parse(b.creado_en) - Date.parse(a.creado_en));
  const q = ctx.query;
  if (q.accion) lista = lista.filter((a) => a.accion === q.accion);
  if (q.entidad) lista = lista.filter((a) => a.entidad === q.entidad);
  if (q.usuario_id) lista = lista.filter((a) => a.usuario_id === q.usuario_id);
  const pag = paginar(lista, q, 25);
  pag.data = pag.data.map((a) => { const u = a.usuario_id ? ctx.ix.usuarios.get(a.usuario_id) : null; return { ...a, usuario: u ? `${u.nombres} ${u.apellidos}` : null }; });
  return { ...pag, acciones: [...new Set(ctx.db.auditoria.map((a) => a.accion))].sort(), entidades: [...new Set(ctx.db.auditoria.map((a) => a.entidad))].sort() };
});

// Administración de usuarios
function usuarioConRoles(ctx, u) {
  const asignaciones = ctx.db.usuarios_roles.filter((ur) => ur.usuario_id === u.id).map((ur) => ({ ...ur, rol: ctx.db.roles.find((r) => r.id === ur.rol_id) }));
  const vigentes = asignaciones.filter((a) => !a.revocado_en && a.rol);
  // Pendiente: se registró y nadie la ha aprobado (inactiva, sin roles o sin ningún ingreso).
  const pendiente = !u.activo && !u.eliminado_en && (!asignaciones.length || (!u.ultimo_acceso_en && vigentes.every((a) => a.rol.codigo === 'ciudadano')));
  return { ...u, asignaciones, roles: vigentes.map((a) => a.rol.codigo), pendiente, reportes: ctx.db.reportes.filter((r) => r.usuario_id === u.id).length };
}
ruta('GET', 'usuarios', 'usuarios.gestionar', (ctx) => {
  const lista = ctx.db.usuarios.filter((u) => !u.eliminado_en).map((u) => usuarioConRoles(ctx, u)).sort((a, b) => Number(b.pendiente) - Number(a.pendiente) || a.nombres.localeCompare(b.nombres));
  return { data: lista, total: lista.length };
});
ruta('POST', 'usuarios', 'usuarios.gestionar', (ctx) => {
  const b = ctx.body;
  const errores = {};
  if (!b.correo || !/^\S+@\S+\.\S+$/.test(b.correo)) errores.correo = ['Escribe un correo válido.'];
  if (ctx.db.usuarios.some((u) => u.correo.toLowerCase() === String(b.correo).toLowerCase())) errores.correo = ['Ya existe una cuenta con ese correo.'];
  if (!b.nombres) errores.nombres = ['Escribe los nombres.'];
  if (!b.apellidos) errores.apellidos = ['Escribe los apellidos.'];
  if (!b.roles?.length) errores.roles = ['Asigna al menos un rol.'];
  if (Object.keys(errores).length) errorValidacion(errores);
  const id = nuevoId();
  ctx.db.auth_users.push({ id, email: b.correo });
  const u = { id, tipo_documento_id: null, numero_documento: null, nombres: b.nombres, apellidos: b.apellidos, correo: b.correo, telefono: b.telefono || null, entidad: b.entidad || null, matricula_profesional: b.matricula_profesional || null, activo: true, ultimo_acceso_en: null, creado_en: ahoraIso(), actualizado_en: ahoraIso(), eliminado_en: null };
  ctx.db.usuarios.push(u);
  b.roles.forEach((codigo) => ctx.db.usuarios_roles.push({ id: nuevoId(), usuario_id: id, rol_id: idDe(ctx.db, 'roles', codigo), asignado_por_usuario_id: ctx.usuario.id, asignado_en: ahoraIso(), revocado_en: null }));
  registrarAuditoria(ctx, 'invitar_usuario', 'usuarios', id, null, { correo: b.correo, roles: b.roles });
  almacen.guardar();
  return usuarioConRoles(ctx, u);
});
ruta('PATCH', 'usuarios/:id', 'usuarios.gestionar', (ctx) => {
  const u = ctx.db.usuarios.find((x) => x.id === ctx.params.id);
  if (!u) throw new ErrorApi(404, 'Usuario no encontrado.');
  const antes = {};
  for (const k of ['nombres', 'apellidos', 'telefono', 'entidad', 'matricula_profesional', 'activo']) if (k in ctx.body) { antes[k] = u[k]; u[k] = ctx.body[k]; }
  u.actualizado_en = ahoraIso();
  registrarAuditoria(ctx, 'actualizar', 'usuarios', u.id, antes, Object.fromEntries(Object.keys(antes).map((k) => [k, u[k]])));
  almacen.guardar();
  return usuarioConRoles(ctx, u);
});
// (propuesta) aprobar una cuenta registrada desde la app
ruta('POST', 'usuarios/:id/aprobar', 'usuarios.gestionar', (ctx) => {
  const u = ctx.db.usuarios.find((x) => x.id === ctx.params.id);
  if (!u) throw new ErrorApi(404, 'Usuario no encontrado.');
  u.activo = true;
  u.actualizado_en = ahoraIso();
  if (!ctx.db.usuarios_roles.some((ur) => ur.usuario_id === u.id && !ur.revocado_en)) ctx.db.usuarios_roles.push({ id: nuevoId(), usuario_id: u.id, rol_id: idDe(ctx.db, 'roles', 'ciudadano'), asignado_por_usuario_id: ctx.usuario.id, asignado_en: ahoraIso(), revocado_en: null });
  registrarAuditoria(ctx, 'aprobar_cuenta', 'usuarios', u.id, { activo: false }, { activo: true, rol: 'ciudadano' });
  almacen.guardar();
  return usuarioConRoles(ctx, u);
});
ruta('PUT', 'usuarios/:id/roles', 'usuarios.gestionar', (ctx) => {
  const u = ctx.db.usuarios.find((x) => x.id === ctx.params.id);
  if (!u) throw new ErrorApi(404, 'Usuario no encontrado.');
  const deseados = new Set(ctx.body.roles || []);
  if (!deseados.size) errorValidacion({ roles: ['Un usuario activo necesita al menos un rol.'] });
  const vigentes = ctx.db.usuarios_roles.filter((ur) => ur.usuario_id === u.id && !ur.revocado_en);
  const antes = vigentes.map((ur) => codDe(ctx.db, 'roles', ur.rol_id));
  for (const ur of vigentes) if (!deseados.has(codDe(ctx.db, 'roles', ur.rol_id))) ur.revocado_en = ahoraIso();
  for (const codigo of deseados) if (!antes.includes(codigo)) ctx.db.usuarios_roles.push({ id: nuevoId(), usuario_id: u.id, rol_id: idDe(ctx.db, 'roles', codigo), asignado_por_usuario_id: ctx.usuario.id, asignado_en: ahoraIso(), revocado_en: null });
  registrarAuditoria(ctx, 'asignar_rol', 'usuarios', u.id, { roles: antes }, { roles: [...deseados] });
  almacen.guardar();
  return usuarioConRoles(ctx, u);
});

ruta('DELETE', 'usuarios/:id', 'usuarios.gestionar', (ctx) => {
  const u = ctx.db.usuarios.find((x) => x.id === ctx.params.id);
  if (!u) throw new ErrorApi(404, 'Usuario no encontrado.');
  if (u.id === ctx.usuario.id) throw new ErrorApi(422, 'No puede dar de baja su propia cuenta.');
  u.activo = false;
  u.eliminado_en = ahoraIso();
  registrarAuditoria(ctx, 'dar_de_baja', 'usuarios', u.id, { activo: true }, { activo: false });
  almacen.guardar();
  return null;
});

// Sugerencia de gravedad a partir de las medidas (en el backend: criterios_gravedad, POST deterioros/sugerir-gravedad)
ruta('POST', 'deterioros/sugerir-gravedad', 'reportes.validar', (ctx) => {
  const b = ctx.body;
  const tipo = codDe(ctx.db, 'tipos_deterioro', Number(b.tipo_deterioro_id));
  const prof = Number(b.profundidad_cm) * 10 || null, ancho = Number(b.ancho_cm) * 10 || null;
  const area = Number(b.largo_cm) && Number(b.ancho_cm) ? (Number(b.largo_cm) * Number(b.ancho_cm)) / 10000 : null;
  let nivel = null, criterio = null;
  if (['hueco', 'hundimiento'].includes(tipo) && prof) { nivel = prof > 50 ? 3 : prof >= 25 ? 2 : 1; criterio = 'Profundidad: menos de 25 mm baja, de 25 a 50 mm media, más de 50 mm alta.'; }
  else if (/grieta/.test(tipo || '') && ancho) { nivel = ancho > 10 ? 3 : ancho >= 3 ? 2 : 1; criterio = 'Abertura de la grieta: menos de 3 mm baja, de 3 a 10 mm media, más de 10 mm alta.'; }
  else if (area) { nivel = area > 2 ? 3 : area >= 0.5 ? 2 : 1; criterio = 'Área afectada: menos de 0,5 m² baja, de 0,5 a 2 m² media, más de 2 m² alta.'; }
  const sev = nivel ? ctx.db.severidades.find((x) => x.nivel === nivel) : null;
  return { severidad_id: sev?.id ?? null, severidad: sev ? { id: sev.id, codigo: sev.codigo, nombre: sev.nombre, nivel: sev.nivel } : null, criterios: criterio ? [{ descripcion: criterio }] : [] };
});

// Roles y permisos
ruta('PUT', 'roles/:id/permisos', 'roles.gestionar', (ctx) => {
  const rolId = Number(ctx.params.id);
  const deseados = new Set((ctx.body.permisos || []).map((c) => ctx.db.permisos.find((p) => p.codigo === c)?.id).filter(Boolean));
  const antes = ctx.db.permisos_rol.filter((pr) => pr.rol_id === rolId).map((pr) => pr.permiso_id);
  ctx.db.permisos_rol = ctx.db.permisos_rol.filter((pr) => pr.rol_id !== rolId || deseados.has(pr.permiso_id));
  for (const pid of deseados) if (!antes.includes(pid)) ctx.db.permisos_rol.push({ id: nuevoId(), rol_id: rolId, permiso_id: pid, asignado_en: ahoraIso() });
  registrarAuditoria(ctx, 'sincronizar_permisos', 'roles', rolId, { permisos: antes.length }, { permisos: deseados.size });
  almacen.guardar();
  return { rol_id: rolId, permisos: [...deseados] };
});
ruta('GET', 'permisos-rol', null, (ctx) => ctx.db.permisos_rol);

// (propuesta) parámetros del sistema
ruta('GET', 'parametros', 'parametros.gestionar', (ctx) => ctx.db.parametros_sistema.map((p) => { const u = p.actualizado_por_usuario_id ? ctx.ix.usuarios.get(p.actualizado_por_usuario_id) : null; return { ...p, actualizado_por: u ? `${u.nombres} ${u.apellidos}` : null }; }));
ruta('PUT', 'parametros/:id', 'parametros.gestionar', (ctx) => {
  const p = ctx.db.parametros_sistema.find((x) => String(x.id) === ctx.params.id);
  if (!p) throw new ErrorApi(404, 'Parámetro no encontrado.');
  const antes = p.valor;
  p.valor = String(ctx.body.valor);
  p.actualizado_por_usuario_id = ctx.usuario.id;
  p.actualizado_en = ahoraIso();
  registrarAuditoria(ctx, 'actualizar', 'parametros_sistema', p.id, { valor: antes }, { valor: p.valor });
  almacen.guardar();
  return p;
});

// Informes (agregados para la vista 5)
ruta('GET', 'informes/resumen', (ctx) => ctx.puede('dashboard.ver'), (ctx) => {
  const lista = filtrarConsolidados(ctx, todosConsolidados(ctx), ctx.query).filter(cuentaEnIndicadores);
  const hist = ctx.db.reportes_historial;
  const horas = (a, b) => (Date.parse(b) - Date.parse(a)) / 3600000;
  const tiempos = { revision: [], decision: [], atencion: [] };
  for (const c of lista) {
    const h = hist.filter((x) => x.reporte_id === c.id);
    const enRev = h.find((x) => codDe(ctx.db, 'estados_reporte', x.estado_nuevo_id) === 'en_revision');
    const fin = h.find((x) => ['aprobado', 'rechazado', 'duplicado'].includes(codDe(ctx.db, 'estados_reporte', x.estado_nuevo_id)));
    if (enRev) tiempos.revision.push(horas(c.recibido_en, enRev.cambiado_en));
    if (fin) tiempos.decision.push(horas(c.recibido_en, fin.cambiado_en));
    if (c.intervencion?.estado === 'finalizada') {
      const it = ctx.db.intervenciones.find((i) => i.id === c.intervencion.id);
      if (it?.fecha_fin_real) tiempos.atencion.push(horas(c.recibido_en, `${it.fecha_fin_real}T17:00:00-05:00`));
    }
  }
  const mediana = (a) => { if (!a.length) return null; const s = [...a].sort((x, y) => x - y); const m = Math.floor(s.length / 2); return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2; };
  const vigentes = lista.filter((c) => c.estado !== 'rechazado');
  const barriosSev = ctx.db.barrios.map((b) => {
    const de = vigentes.filter((c) => c.barrio_id === b.id);
    return { barrio_id: b.id, nombre: b.nombre, baja: de.filter((c) => c.severidad?.codigo === 'baja').length, media: de.filter((c) => c.severidad?.codigo === 'media').length, alta: de.filter((c) => c.severidad?.codigo === 'alta').length, sin: de.filter((c) => !c.severidad).length, total: de.length };
  }).filter((b) => b.total).sort((a, b) => b.total - a.total || b.alta - a.alta).slice(0, 10);
  // Vías más afectadas: se agrupa por la vía escrita en el reporte ("Calle 15 entre carreras 2 y 3" -> "Calle 15")
  const viaDe = (t) => { const m = String(t || '').match(/^(calle|carrera|avenida|diagonal|transversal|av\.?|cl\.?|cra\.?|kr\.?)\s*([0-9]+[a-z]?)/i); return m ? `${m[1][0].toUpperCase()}${m[1].slice(1).toLowerCase()} ${m[2].toUpperCase()}` : null; };
  const vias = Object.entries(vigentes.reduce((m, c) => { const v = viaDe(c.via_sector); if (v) { m[v] = m[v] || { total: 0, alta: 0 }; m[v].total++; if (c.severidad?.codigo === 'alta') m[v].alta++; } return m; }, {}))
    .map(([via, x]) => ({ via, ...x })).sort((a, b) => b.total - a.total || b.alta - a.alta).slice(0, 8);
  const tipos = ctx.db.tipos_deterioro.map((t) => ({ tipo: t.nombre, total: vigentes.filter((c) => c.tipo_deterioro_id_efectivo === t.id).length })).filter((x) => x.total).sort((a, b) => b.total - a.total);
  const meses = Array.from({ length: 6 }, (_, i) => { const d = new Date(); d.setDate(1); d.setMonth(d.getMonth() - (5 - i)); return d.toISOString().slice(0, 7); });
  const porMes = meses.map((m) => ({ mes: m, total: lista.filter((c) => String(c.recibido_en || '').slice(0, 7) === m).length }));
  const validadas = ctx.db.validaciones.filter((v) => v.es_vigente && v.coincide_con_ia != null);
  const iaPorTipo = ctx.db.tipos_deterioro.map((t) => {
    const de = validadas.filter((v) => v.tipo_deterioro_id === t.id);
    return { tipo: t.nombre, total: de.length, aciertos: de.filter((v) => v.coincide_con_ia).length };
  }).filter((x) => x.total);
  const intervs = ctx.db.intervenciones.map((it) => intervencionDetalle(ctx, it));
  const costosPorTipo = ctx.db.tipos_intervencion.map((t) => {
    const de = intervs.filter((i) => i.tipo_intervencion_id === t.id && i.estado !== 'cancelada');
    return { tipo: t.nombre, intervenciones: de.length, estimado: de.reduce((s, i) => s + (i.costo_estimado || 0), 0), real: de.filter((i) => i.costo_real != null).reduce((s, i) => s + i.costo_real, 0), finalizadas: de.filter((i) => i.estado === 'finalizada').length, estimado_finalizadas: de.filter((i) => i.estado === 'finalizada').reduce((s, i) => s + (i.costo_estimado || 0), 0), area: de.reduce((s, i) => s + (i.area_intervenida_m2 || 0), 0) };
  }).filter((x) => x.intervenciones);
  return {
    total: lista.length,
    tiempos: { revision_h: mediana(tiempos.revision), decision_h: mediana(tiempos.decision), atencion_h: mediana(tiempos.atencion), n_atencion: tiempos.atencion.length },
    barrios: barriosSev,
    vias,
    tipos,
    por_mes: porMes,
    ia: { total: validadas.length, aciertos: validadas.filter((v) => v.coincide_con_ia).length, por_tipo: iaPorTipo },
    costos: costosPorTipo,
    exportados: ctx.db.reportes.filter((r) => r.exportado_en).length,
    umbral_ia: parametro(ctx.db, 'ia.umbral_confianza', 0.7),
  };
});

// (propuesta) personas que pueden quedar a cargo de una intervención
ruta('GET', 'responsables', ['intervenciones.programar', 'intervenciones.ver'], (ctx) => {
  const roles = ctx.db.roles.filter((r) => ['responsable_mantenimiento', 'gestor_vial'].includes(r.codigo)).map((r) => r.id);
  const ids = new Set(ctx.db.usuarios_roles.filter((ur) => roles.includes(ur.rol_id) && !ur.revocado_en).map((ur) => ur.usuario_id));
  return ctx.db.usuarios.filter((u) => ids.has(u.id) && u.activo).map((u) => ({ id: u.id, nombre: `${u.nombres} ${u.apellidos}`, entidad: u.entidad, rol: ctx.db.roles.find((r) => r.id === ctx.db.usuarios_roles.find((ur) => ur.usuario_id === u.id && !ur.revocado_en)?.rol_id)?.nombre }));
});

// (propuesta) marcar reportes como exportados
ruta('POST', 'reportes/exportar', 'reportes.exportar', (ctx) => {
  const ids = new Set(ctx.body.ids || []);
  let n = 0;
  for (const r of ctx.db.reportes) if (ids.has(r.id) && !r.exportado_en) { r.exportado_en = ahoraIso(); n++; }
  registrarAuditoria(ctx, 'exportar', 'reportes', '-', null, { reportes: ids.size });
  almacen.guardar();
  return { exportados: n };
});

// Catálogos y territorio (rutas genéricas: van al final para no capturar las rutas anteriores)
// Crear y editar roles (nombre, descripción, activo) tiene su propio permiso; qué puede hacer cada rol sigue siendo roles.gestionar.
const permisoEscritura = (tabla) => (['comunas', 'barrios'].includes(tabla) ? 'territorio.gestionar' : tabla === 'roles' ? 'roles.crear_editar' : tabla === 'permisos' ? 'roles.gestionar' : 'catalogos.gestionar');
ruta('GET', ':catalogo', null, (ctx) => {
  const tabla = CATALOGO_RUTA[ctx.params.catalogo];
  if (!tabla) throw new ErrorApi(404, 'Recurso no encontrado.');
  return ctx.db[tabla].map((f) => {
    const x = { ...f };
    delete x._centro;
    if (tabla === 'comunas' || tabla === 'barrios') {
      const campo = tabla === 'comunas' ? 'comuna_id' : 'barrio_id';
      x.reportes = ctx.db.reportes.filter((r) => r[campo] === f.id && !r.eliminado_en).length;
    }
    return x;
  });
});
ruta('POST', ':catalogo', (ctx) => ctx.puede(permisoEscritura(CATALOGO_RUTA[ctx.params.catalogo])), (ctx) => {
  const tabla = CATALOGO_RUTA[ctx.params.catalogo];
  const b = ctx.body;
  if (!b.codigo || !b.nombre) errorValidacion({ codigo: !b.codigo ? ['El código es obligatorio.'] : undefined, nombre: !b.nombre ? ['El nombre es obligatorio.'] : undefined });
  if (ctx.db[tabla].some((f) => f.codigo === b.codigo)) errorValidacion({ codigo: ['Ese código ya existe; los códigos no se repiten.'] });
  if (tabla === 'roles' && !/^[a-z][a-z0-9_]{2,39}$/.test(b.codigo)) errorValidacion({ codigo: ['Usa de 3 a 40 caracteres: minúsculas, números y guion bajo, empezando por una letra.'] });
  const fila = { id: Math.max(...ctx.db[tabla].map((f) => f.id)) + 1, codigo: b.codigo, nombre: b.nombre, descripcion: b.descripcion || null, activo: true };
  if (['severidades', 'prioridades', 'tipos_via'].includes(tabla)) fila.nivel = b.nivel === '' || b.nivel == null ? null : Number(b.nivel);
  ctx.db[tabla].push(fila);
  registrarAuditoria(ctx, 'crear', tabla, fila.id, null, fila);
  almacen.guardar();
  return fila;
});
ruta('PATCH', ':catalogo/:id', (ctx) => ctx.puede(permisoEscritura(CATALOGO_RUTA[ctx.params.catalogo])), (ctx) => {
  const tabla = CATALOGO_RUTA[ctx.params.catalogo];
  const fila = ctx.db[tabla]?.find((f) => String(f.id) === ctx.params.id);
  if (!fila) throw new ErrorApi(404, 'Registro no encontrado.');
  if (tabla === 'roles') {
    if ('nombre' in ctx.body && !String(ctx.body.nombre || '').trim()) errorValidacion({ nombre: ['El nombre es obligatorio.'] });
    if (fila.codigo === 'administrador' && ctx.body.activo === false) errorValidacion({ activo: ['El rol Administrador no se puede desactivar: nadie podría volver a gestionar el sistema.'] });
  }
  const antes = {};
  for (const k of ['nombre', 'descripcion', 'nivel', 'activo', 'activa']) if (k in ctx.body) { antes[k] = fila[k]; fila[k] = ctx.body[k]; }
  registrarAuditoria(ctx, 'actualizar', tabla, fila.id, antes, Object.fromEntries(Object.keys(antes).map((k) => [k, fila[k]])));
  almacen.guardar();
  return fila;
});
