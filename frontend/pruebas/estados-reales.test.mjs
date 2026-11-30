// El backend real puede mandar el estado del reporte en formatos distintos al del simulador.
// Antes, si no venía como código exacto ("rechazado") el cambio se perdía y el reporte seguía "En revisión".
import test from 'node:test';
import assert from 'node:assert/strict';
import { prepararNavegador, src } from './entorno.mjs';

prepararNavegador({
  'observatorio-modo': 'real',
  'observatorio-supabase-sesion': JSON.stringify({ access_token: 't', refresh_token: 'r', expires_at: Math.floor(Date.now() / 1000) + 99999, user: { id: 'u1', email: 'a@b.c' } }),
});

const estados = [
  { id: 1, codigo: 'RECIBIDO', nombre: 'Recibido' }, { id: 2, codigo: 'EN_REVISION', nombre: 'En revisión' }, { id: 3, codigo: 'APROBADO', nombre: 'Aprobado' },
  { id: 4, codigo: 'RECHAZADO', nombre: 'Rechazado' }, { id: 5, codigo: 'DUPLICADO', nombre: 'Duplicado' }, { id: 6, codigo: 'CANCELADO', nombre: 'Cancelado' },
];
const catalogos = { 'tipos-deterioro': [], severidades: [], prioridades: [], 'tipos-superficie': [], 'tipos-intervencion': [], 'estados-reporte': estados, 'estados-intervencion': [], 'tipos-documento': [], comunas: [], barrios: [], roles: [], permisos: [] };

// Cada reporte llega con el estado en un formato distinto
const filas = [
  { id: 'a', estado_reporte: { id: 4, codigo: 'rechazado', nombre: 'Rechazado' } },   // objeto, sin estado_reporte_id
  { id: 'b', estado_reporte: 'En revisión' },                                          // nombre con tilde y espacio
  { id: 'c', estado_reporte: 'DUPLICADO' },                                            // mayúsculas
  { id: 'd', estado_reporte: 'cancelada' },                                            // femenino
  { id: 'e', estado_reporte_id: 3 },                                                   // solo id
  { id: 'f', estado_reporte_id: 2, cancelado_en: '2026-11-20T10:00:00Z' },             // cancelado por fecha
].map((f) => ({ codigo_local: f.id, latitud: 4.3, longitud: -74.8, fecha_captura: '2026-11-20T09:00:00Z', recibido_en: '2026-11-20T09:01:00Z', ...f }));

const json = (o, estado = 200) => new Response(JSON.stringify(o), { status: estado, headers: { 'Content-Type': 'application/json' } });
globalThis.fetch = async (url, { method = 'GET' } = {}) => {
  const ruta = new URL(url).pathname.replace(/^\/api\//, '');
  if (ruta === 'me') return json({ usuario: { id: 'u1', nombres: 'T', apellidos: 'N', correo: 'a@b.c', activo: true }, roles: ['x'], permisos: ['reportes.ver_todos', 'dashboard.ver'] });
  if (catalogos[ruta]) return json(catalogos[ruta]);
  if (ruta === 'reportes') return json({ data: filas, current_page: 1, last_page: 1, total: filas.length });
  if (ruta === 'intervenciones') return json({ data: [], current_page: 1, last_page: 1 });
  throw new Error(`ruta no simulada: ${method} ${ruta}`);
};

const { api } = await import(src('services/api.js'));

test('la bandeja reconoce el estado venga como id, objeto, nombre o código', async () => {
  const r = await api.get('reportes', { todos: 1 });
  const porId = Object.fromEntries(r.data.map((c) => [c.id, c]));
  assert.equal(porId.a.estado, 'rechazado');
  assert.equal(porId.b.estado, 'en_revision');
  assert.equal(porId.c.estado, 'duplicado');
  assert.equal(porId.e.estado, 'aprobado');
});

test('los cancelados cuentan en su pestaña y salen de las demás', async () => {
  const r = await api.get('reportes', { todos: 1 });
  assert.equal(r.conteos.cancelado, 2); // d (estado "cancelada") y f (cancelado_en)
  const canc = await api.get('reportes', { estado: 'cancelado', todos: 1 });
  assert.deepEqual(canc.data.map((c) => c.id).sort(), ['d', 'f']);
  const rev = await api.get('reportes', { estado: 'en_revision', todos: 1 });
  assert.deepEqual(rev.data.map((c) => c.id), ['b']);
});
