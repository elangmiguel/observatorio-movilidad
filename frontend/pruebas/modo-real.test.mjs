// Modo REAL contra un backend Laravel simulado (fetch falso).
// Reproduce el caso del mapa: abrir el detalle (guarda la IA), validar con otra severidad y mirar el mapa.
import test from 'node:test';
import assert from 'node:assert/strict';
import { prepararNavegador, src } from './entorno.mjs';

prepararNavegador({
  'observatorio-modo': 'real',
  'observatorio-supabase-sesion': JSON.stringify({ access_token: 't', refresh_token: 'r', expires_at: Math.floor(Date.now() / 1000) + 99999, user: { id: 'u1', email: 'a@b.c' } }),
});

const sev = [{ id: 1, codigo: 'baja', nombre: 'Baja', nivel: 1, activo: true }, { id: 2, codigo: 'media', nombre: 'Media', nivel: 2, activo: true }, { id: 3, codigo: 'alta', nombre: 'Alta', nivel: 3, activo: true }];
const estados = [{ id: 1, codigo: 'recibido', nombre: 'Recibido' }, { id: 2, codigo: 'en_revision', nombre: 'En revisión' }, { id: 3, codigo: 'aprobado', nombre: 'Aprobado' }, { id: 4, codigo: 'rechazado', nombre: 'Rechazado' }, { id: 5, codigo: 'duplicado', nombre: 'Duplicado' }];
const catalogos = { 'tipos-deterioro': [{ id: 1, nombre: 'Hueco', activo: true }], severidades: sev, prioridades: [{ id: 1, nombre: 'Baja', nivel: 1 }], 'tipos-superficie': [], 'tipos-intervencion': [], 'estados-reporte': estados, 'estados-intervencion': [], 'tipos-documento': [], comunas: [], barrios: [{ id: 1, nombre: 'Centro', activo: true }], roles: [], permisos: [] };

// Estado del "servidor": el reporte r1 llega con la IA diciendo severidad baja
const servidor = { estado: 2, validacion: null, severidad: 1, falloSql: false };
const ia = { id: 'c1', reporte_id: 'r1', fotografia_id: 'f1', tipo_deterioro_id: 1, severidad_id: 1, confianza: 0.9, confianza_severidad: 0.9, procesado_en: '2026-11-20T10:00:00Z' };
const reporteBase = () => ({ id: 'r1', codigo_local: 'L1', latitud: 4.3, longitud: -74.8, fecha_captura: '2026-11-20T09:00:00Z', recibido_en: '2026-11-20T09:01:00Z', barrio_id: 1, estado_reporte_id: servidor.estado });
const filaLista = () => ({
  ...reporteBase(), estado_reporte: estados.find((e) => e.id === servidor.estado).codigo, fotografia_id: 'f1', clasificacion_ia_id: 'c1', tipo_deterioro_id: 1,
  severidad_id: servidor.severidad, validacion_id: servidor.validacion ? 'v1' : null, decision_validacion: servidor.validacion?.decision ?? null, confianza_ia: 0.9,
});
const json = (o, estado = 200) => new Response(JSON.stringify(o), { status: estado, headers: { 'Content-Type': 'application/json' } });

globalThis.fetch = async (url, { method = 'GET', body } = {}) => {
  const ruta = new URL(url).pathname.replace(/^\/api\//, '');
  if (ruta === 'me') return json({ usuario: { id: 'u1', nombres: 'Téc', apellidos: 'Nico', correo: 'a@b.c', activo: true }, roles: ['responsable_tecnico'], permisos: ['reportes.ver_todos', 'reportes.validar', 'reportes.aprobar', 'reportes.corregir', 'reportes.rechazar', 'mapa.ver', 'mapa.ver_fotografias', 'dashboard.ver', 'priorizacion.ver'] });
  if (catalogos[ruta]) return json(catalogos[ruta]);
  if (ruta === 'reportes') return json({ data: [filaLista()], current_page: 1, last_page: 1, total: 1 });
  if (ruta === 'reportes/r1') return json({ ...reporteBase(), ultima_clasificacion_ia: ia, validacion_vigente: servidor.validacion, intervenciones: [] });
  if (ruta === 'reportes/r1/fotografias') return json([{ id: 'f1', reporte_id: 'r1', es_principal: true }]);
  if (ruta === 'reportes/r1/validaciones' && method === 'GET') return json(servidor.validacion ? [{ ...servidor.validacion, es_vigente: true }] : []);
  if (ruta === 'reportes/r1/validaciones' && method === 'POST') {
    if (servidor.falloSql) return json({ message: 'SQLSTATE[23505]: Unique violation: 7 ERROR: duplicate key value violates unique constraint "validaciones_vigente_unica_idx" (Connection: pgsql, Host: aws-1-us-west-2.pooler.supabase.com, Port: 5432)' }, 500);
    const b = JSON.parse(body); const d = b.deterioros?.[0] || {};
    const rechazo = b.decision === 'rechazado';
    servidor.validacion = { id: 'v1', reporte_id: 'r1', decision: b.decision, tipo_deterioro_id: d.tipo_deterioro_id, severidad_id: d.severidad_id, motivo_rechazo: b.motivo_rechazo ?? null, validado_en: new Date().toISOString(), es_vigente: true };
    if (!rechazo) servidor.severidad = d.severidad_id;
    servidor.estado = rechazo ? 4 : 3;
    return json({ validacion: servidor.validacion });
  }
  if (ruta === 'reportes/r1/restaurar' && method === 'POST') {
    if (servidor.estado !== 4) return json({ message: 'Solo se pueden restaurar reportes rechazados.' }, 409);
    servidor.validacion = null; servidor.estado = 2;
    return json({ id: 'r1' });
  }
  if (ruta === 'reportes/r1/priorizaciones') return json([]);
  if (ruta === 'intervenciones') return json({ data: [], current_page: 1, last_page: 1 });
  throw new Error(`ruta no simulada en la prueba: ${method} ${ruta}`);
};

const { api } = await import(src('services/api.js'));
const esperar = (ms = 20) => new Promise((r) => setTimeout(r, ms));
const puntoMapa = async () => (await api.get('mapa/reportes', { incluir_descartados: 1 })).features[0].properties;

test('el mapa arranca con la severidad de la IA', async () => {
  assert.equal((await puntoMapa()).severidad_nivel, 1);
});

test('validar con otra severidad cambia el color del mapa (alta, media, baja, alta)', async () => {
  await api.get('reportes/r1'); // el técnico abre el detalle: se guarda la clasificación de IA
  for (const [id, nombre] of [[3, 'alta'], [2, 'media'], [1, 'baja'], [3, 'alta']]) {
    servidor.estado = 2; // el servidor permite revalidar
    await api.get('reportes/r1');
    await api.post('reportes/r1/validaciones', { decision: 'corregido', clasificacion_ia_id: 'c1', tipo_dano_id: 1, severidad_id: id, tipo_via_id: 1, largo_cm: 40, ancho_cm: 30, profundidad_cm: 5 });
    await esperar(); // deja correr el refresco que dispara la escritura
    const p = await puntoMapa();
    assert.equal(p.severidad_nivel, id, `validar ${nombre}`);
    assert.equal(p.fuente_severidad, 'validada');
  }
});

test('rechazar saca el reporte del mapa y restaurarlo lo devuelve', async () => {
  servidor.estado = 2; servidor.validacion = null; servidor.severidad = 1;
  await api.get('reportes/r1');
  await api.post('reportes/r1/validaciones', { decision: 'rechazado', motivo_rechazo: 'La fotografía no muestra la vía.' });
  await esperar();
  assert.equal((await api.get('mapa/reportes', {})).features.length, 0, 'el rechazado no sale en el mapa');
  assert.equal((await api.get('reportes/r1')).estado, 'rechazado');
  const rechazados = await api.get('reportes', { estado: 'rechazado' });
  assert.equal((rechazados.data || rechazados).length, 1, 'aparece en Rechazados');

  await api.post('reportes/r1/restaurar');
  await esperar();
  assert.equal((await api.get('reportes/r1')).estado, 'en_revision');
  assert.equal((await api.get('mapa/reportes', {})).features.length, 1, 'vuelve al mapa');
});

test('un error de base de datos no muestra el SQL ni el servidor de conexión', async () => {
  servidor.estado = 2; servidor.falloSql = true;
  await api.get('reportes/r1');
  await assert.rejects(
    api.post('reportes/r1/validaciones', { decision: 'rechazado', motivo_rechazo: 'x' }),
    (e) => /validación anterior/.test(e.message) && !/supabase|SQLSTATE|Host:/i.test(e.message),
  );
  servidor.falloSql = false;
});
