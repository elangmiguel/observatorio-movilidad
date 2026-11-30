// Rechazar desde la web: el reporte debe quedar en "Rechazados" aunque haya una lectura vieja de la
// bandeja todavía en vuelo, y si el servidor no cambia el estado la web lo dice en vez de aparentar éxito.
import test from 'node:test';
import assert from 'node:assert/strict';
import { prepararNavegador, src } from './entorno.mjs';

prepararNavegador({
  'observatorio-modo': 'real',
  'observatorio-supabase-sesion': JSON.stringify({ access_token: 't', refresh_token: 'r', expires_at: Math.floor(Date.now() / 1000) + 99999, user: { id: 'u1', email: 'a@b.c' } }),
});

const estados = [{ id: 1, codigo: 'recibido', nombre: 'Recibido' }, { id: 2, codigo: 'en_revision', nombre: 'En revisión' }, { id: 4, codigo: 'rechazado', nombre: 'Rechazado' }, { id: 3, codigo: 'aprobado', nombre: 'Aprobado' }];
const catalogos = { 'tipos-deterioro': [], severidades: [], prioridades: [], 'tipos-superficie': [], 'tipos-intervencion': [], 'estados-reporte': estados, 'estados-intervencion': [], 'tipos-documento': [], comunas: [], barrios: [], roles: [], permisos: [] };

const servidor = { estado: 2, guardaEstado: true, retrasoLista: 0 };
const base = () => ({ id: 'r1', codigo_local: 'L1', latitud: 4.3, longitud: -74.8, fecha_captura: '2026-11-20T09:00:00Z', recibido_en: '2026-11-20T09:01:00Z', estado_reporte_id: servidor.estado });
const json = (o) => new Response(JSON.stringify(o), { status: 200, headers: { 'Content-Type': 'application/json' } });
const espera = (ms) => new Promise((r) => setTimeout(r, ms));

globalThis.fetch = async (url, { method = 'GET' } = {}) => {
  const ruta = new URL(url).pathname.replace(/^\/api\//, '');
  if (ruta === 'me') return json({ usuario: { id: 'u1', nombres: 'T', apellidos: 'N', correo: 'a@b.c', activo: true }, roles: ['x'], permisos: ['reportes.ver_todos', 'reportes.validar', 'reportes.rechazar', 'dashboard.ver'] });
  if (catalogos[ruta]) return json(catalogos[ruta]);
  if (ruta === 'reportes') { const foto = [{ ...base() }]; await espera(servidor.retrasoLista); return json({ data: foto, current_page: 1, last_page: 1 }); } // la respuesta refleja el estado de CUANDO se pidió
  if (ruta === 'reportes/r1' && method === 'GET') return json({ ...base(), intervenciones: [] });
  if (ruta === 'reportes/r1/fotografias' || ruta === 'reportes/r1/validaciones' || ruta === 'reportes/r1/priorizaciones') return json([]);
  if (ruta === 'reportes/r1/validaciones' && method === 'POST') return json({});
  if (ruta === 'intervenciones') return json({ data: [], current_page: 1, last_page: 1 });
  throw new Error(`ruta no simulada: ${method} ${ruta}`);
};
// POST validaciones (se sobreescribe para poder simular un backend que no cambia el estado)
const fetchBase = globalThis.fetch;
globalThis.fetch = async (url, opciones = {}) => {
  const ruta = new URL(url).pathname.replace(/^\/api\//, '');
  if (ruta === 'reportes/r1/validaciones' && opciones.method === 'POST') {
    if (servidor.guardaEstado) servidor.estado = JSON.parse(opciones.body).decision === 'rechazado' ? 4 : 3;
    return json({ validacion: { id: 'v1' } });
  }
  return fetchBase(url, opciones);
};

const { api } = await import(src('services/api.js'));
const estadoEnLista = async (estado) => (await api.get('reportes', { estado, todos: 1 })).data.map((c) => c.id);

test('rechazar pasa el reporte a Rechazados aunque haya una lectura vieja en vuelo', async () => {
  assert.deepEqual(await estadoEnLista('en_revision'), ['r1']);
  servidor.retrasoLista = 80;
  const vieja = api.get('reportes', { todos: 1 }).catch(() => null); // lectura que empieza ANTES del rechazo y termina después
  servidor.retrasoLista = 0;
  await espera(5);
  const r = await api.post('reportes/r1/validaciones', { decision: 'rechazado', motivo_rechazo: 'Foto borrosa' });
  assert.equal(r._estado_servidor, 'rechazado');
  await vieja; await espera(150);
  assert.deepEqual(await estadoEnLista('rechazado'), ['r1']);
  assert.deepEqual(await estadoEnLista('en_revision'), []);
});

test('si el servidor no cambia el estado, la respuesta lo dice', async () => {
  servidor.estado = 2; servidor.guardaEstado = false;
  const r = await api.post('reportes/r1/validaciones', { decision: 'rechazado', motivo_rechazo: 'Foto borrosa' });
  assert.equal(r._estado_servidor, 'en_revision');
});

test('si el servidor tarda en reflejar el rechazo, la web espera y lo confirma', async () => {
  const { _ajustes } = await import(src('services/apiReal.js'));
  _ajustes.esperas = [0, 40, 80, 120];
  servidor.estado = 2; servidor.guardaEstado = false;
  setTimeout(() => { servidor.estado = 4; }, 60); // el servidor aplica el cambio con retraso
  const r = await api.post('reportes/r1/validaciones', { decision: 'rechazado', motivo_rechazo: 'Foto borrosa' });
  assert.equal(r._estado_servidor, 'rechazado');
  assert.deepEqual(await estadoEnLista('rechazado'), ['r1']);
});
