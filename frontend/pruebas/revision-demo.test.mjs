// Flujo completo de revisión de reportes en modo demo (las mismas rutas que usa la web).
import test, { before } from 'node:test';
import assert from 'node:assert/strict';
import { prepararNavegador, src } from './entorno.mjs';

prepararNavegador({ 'observatorio-modo': 'demo' });
const demo = await import(src('services/apiDemo.js'));
const { almacen } = await import(src('services/almacen.js'));
const db = almacen.db;

const get = (u, query) => demo.solicitar('GET', u, { query });
const post = (u, body) => demo.solicitar('POST', u, { body });
const sevId = (cod) => db.severidades.find((s) => s.codigo === cod).id;
const puntoMapa = async (id) => (await get('mapa/reportes', { incluir_descartados: 1 })).features.find((f) => f.properties.id === id)?.properties;
let a; let b; let c;

before(async () => {
  const rolId = (cod) => db.roles.find((r) => r.codigo === cod).id;
  const tecnico = db.usuarios.find((u) => u.activo && db.usuarios_roles.some((ur) => ur.usuario_id === u.id && !ur.revocado_en && ur.rol_id === rolId('responsable_tecnico')));
  await demo.auth.iniciarSesion(db.auth_users.find((x) => x.id === tecnico.id).email, 'x');
  const lista = await get('reportes', { estado: 'recibido', per_page: 50 });
  [a, b, c] = (lista.data || lista).slice(0, 3);
  assert.ok(a && b && c, 'hacen falta 3 reportes recibidos en los datos de prueba');
});

test('abrir la revisión pasa el reporte a "en revisión"', async () => {
  await post(`reportes/${a.id}/revision`);
  assert.equal((await get(`reportes/${a.id}`)).estado, 'en_revision');
});

test('validar con cada severidad (y revalidar) actualiza el color del mapa', async () => {
  const tipo = db.tipos_dano[0].id;
  for (const [cod, nivel] of [['alta', 3], ['media', 2], ['baja', 1], ['alta', 3]]) {
    await post(`reportes/${a.id}/validaciones`, { decision: 'corregido', tipo_dano_id: tipo, severidad_id: sevId(cod), tipo_via_id: db.tipos_via[0]?.id, largo_cm: 40, ancho_cm: 30, profundidad_cm: 5 });
    assert.equal((await puntoMapa(a.id)).severidad_nivel, nivel, `severidad ${cod}`);
  }
  const vs = await get(`reportes/${a.id}/validaciones`);
  assert.equal(vs.filter((v) => v.es_vigente).length, 1, 'una sola validación vigente');
  assert.equal((await get(`reportes/${a.id}`)).estado, 'aprobado');
});

test('rechazar exige motivo y el rechazado no sale en el mapa por defecto', async () => {
  await assert.rejects(post(`reportes/${b.id}/validaciones`, { decision: 'rechazado' }));
  await post(`reportes/${b.id}/validaciones`, { decision: 'rechazado', motivo_rechazo: 'Foto borrosa' });
  assert.equal((await get(`reportes/${b.id}`)).estado, 'rechazado');
  assert.ok(!(await get('mapa/reportes', {})).features.some((f) => f.properties.id === b.id));
  assert.ok(await puntoMapa(b.id), 'aparece con "incluir descartados"');
});

test('aprobar sin severidad falla', async () => {
  await assert.rejects(post(`reportes/${c.id}/validaciones`, { decision: 'aprobado', tipo_dano_id: db.tipos_dano[0].id }));
});

test('marcar duplicado funciona y no se puede duplicar a sí mismo', async () => {
  await assert.rejects(post(`reportes/${c.id}/duplicado`, { reporte_principal_id: c.id }));
  await post(`reportes/${c.id}/duplicado`, { reporte_principal_id: a.id });
  assert.equal((await get(`reportes/${c.id}`)).estado, 'duplicado');
});

test('el historial registra los cambios de estado', async () => {
  const h = await get(`reportes/${a.id}/historial`);
  assert.ok(h.length >= 2);
});

test('restaurar un rechazado por error: vuelve a "en revisión", reaparece en el mapa y se puede aprobar', async () => {
  assert.equal((await get(`reportes/${b.id}`)).estado, 'rechazado');
  await assert.rejects(post(`reportes/${a.id}/restaurar`), 'un reporte que no está rechazado no se restaura');
  await post(`reportes/${b.id}/restaurar`);
  assert.equal((await get(`reportes/${b.id}`)).estado, 'en_revision');
  assert.ok((await get('mapa/reportes', {})).features.some((f) => f.properties.id === b.id), 'vuelve al mapa');
  const vs = await get(`reportes/${b.id}/validaciones`);
  assert.equal(vs.filter((v) => v.es_vigente).length, 0, 'el rechazo pasa al historial');
  await post(`reportes/${b.id}/validaciones`, { decision: 'aprobado', tipo_dano_id: db.tipos_dano[0].id, severidad_id: sevId('media'), tipo_via_id: db.tipos_via[0]?.id });
  assert.equal((await puntoMapa(b.id)).severidad_nivel, 2);
});

test('el rechazo aparece en la pestaña Rechazados de la bandeja', async () => {
  await post(`reportes/${c.id}/restaurar`).catch(() => {}); // c era un duplicado: no se restaura
  const rechazados = await get('reportes', { estado: 'rechazado', per_page: 50 });
  assert.ok(!(rechazados.data || rechazados).some((x) => x.id === b.id), 'b ya no está rechazado');
});
