// Permiso roles.crear_editar: crear y editar roles es independiente de cambiar los permisos de cada rol (roles.gestionar).
import test, { before } from 'node:test';
import assert from 'node:assert/strict';
import { prepararNavegador, src } from './entorno.mjs';

prepararNavegador({ 'observatorio-modo': 'demo' });
const demo = await import(src('services/apiDemo.js'));
const { almacen } = await import(src('services/almacen.js'));
const db = almacen.db;

const get = (u) => demo.solicitar('GET', u);
const post = (u, body) => demo.solicitar('POST', u, { body });
const patch = (u, body) => demo.solicitar('PATCH', u, { body });
const put = (u, body) => demo.solicitar('PUT', u, { body });
const rol = (cod) => db.roles.find((r) => r.codigo === cod);
const entrar = async (codigoRol) => {
  const u = db.usuarios.find((x) => x.activo && db.usuarios_roles.some((ur) => ur.usuario_id === x.id && !ur.revocado_en && ur.rol_id === rol(codigoRol).id));
  await demo.auth.iniciarSesion(db.auth_users.find((x) => x.id === u.id).email, 'x');
};
const rechazado = async (promesa, estado) => { await assert.rejects(promesa, (e) => (estado ? e.estado === estado : true)); };

before(() => assert.ok(db.permisos.some((p) => p.codigo === 'roles.crear_editar'), 'el permiso existe en el catálogo'));

test('el administrador tiene el permiso nuevo y los demás roles no', () => {
  const quienes = db.permisos_rol.filter((pr) => pr.permiso_id === db.permisos.find((p) => p.codigo === 'roles.crear_editar').id).map((pr) => db.roles.find((r) => r.id === pr.rol_id).codigo);
  assert.deepEqual(quienes, ['administrador']);
});

test('quien no tiene el permiso no puede crear ni editar roles', async () => {
  await entrar('gestor_vial');
  await rechazado(post('roles', { codigo: 'supervisor', nombre: 'Supervisor' }), 403);
  await rechazado(patch(`roles/${rol('consulta').id}`, { nombre: 'Otro' }), 403);
});

test('el administrador crea un rol nuevo, sin permisos y activo', async () => {
  await entrar('administrador');
  const nuevo = await post('roles', { codigo: 'supervisor_obra', nombre: 'Supervisor de obra', descripcion: 'Acompaña las obras en campo.' });
  assert.equal(nuevo.activo, true);
  const lista = await get('roles');
  assert.ok(lista.some((r) => r.codigo === 'supervisor_obra'));
  assert.equal((await get('permisos-rol')).filter((pr) => pr.rol_id === nuevo.id).length, 0);
});

test('no deja repetir códigos ni usar códigos inválidos, ni dejar el nombre vacío', async () => {
  await rechazado(post('roles', { codigo: 'supervisor_obra', nombre: 'Repetido' }), 422);
  await rechazado(post('roles', { codigo: 'Con Espacios', nombre: 'Malo' }), 422);
  await rechazado(post('roles', { codigo: 'ab', nombre: 'Muy corto' }), 422);
  await rechazado(post('roles', { codigo: 'sin_nombre', nombre: '' }), 422);
  await rechazado(patch(`roles/${rol('supervisor_obra').id}`, { nombre: '  ' }), 422);
});

test('se edita nombre y descripción; el código no cambia', async () => {
  const r = rol('supervisor_obra');
  await patch(`roles/${r.id}`, { nombre: 'Supervisor de obras', descripcion: 'Nueva descripción', codigo: 'otro_codigo' });
  const despues = (await get('roles')).find((x) => x.id === r.id);
  assert.equal(despues.nombre, 'Supervisor de obras');
  assert.equal(despues.descripcion, 'Nueva descripción');
  assert.equal(despues.codigo, 'supervisor_obra');
});

test('el rol Administrador no se puede desactivar', async () => {
  await rechazado(patch(`roles/${rol('administrador').id}`, { activo: false }), 422);
  assert.equal(rol('administrador').activo, true);
});

test('un rol nuevo recibe permisos con roles.gestionar y luego los da a sus usuarios', async () => {
  const r = rol('supervisor_obra');
  await put(`roles/${r.id}/permisos`, { permisos: ['mapa.ver', 'dashboard.ver'] });
  assert.equal((await get('permisos-rol')).filter((pr) => pr.rol_id === r.id).length, 2);
});

test('crear_editar no basta para cambiar los permisos de un rol (eso es roles.gestionar)', async () => {
  // se le da solo el permiso nuevo al rol "consulta" y se prueba con un usuario de ese rol
  const pid = db.permisos.find((p) => p.codigo === 'roles.crear_editar').id;
  db.permisos_rol.push({ id: 99999, rol_id: rol('consulta').id, permiso_id: pid, asignado_en: new Date().toISOString() });
  await entrar('consulta');
  const creado = await post('roles', { codigo: 'solo_crear', nombre: 'Solo crear' });
  assert.ok(creado.id);
  await rechazado(put(`roles/${creado.id}/permisos`, { permisos: ['mapa.ver'] }), 403);
});

test('un rol desactivado deja de dar permisos', async () => {
  await entrar('administrador');
  const r = rol('consulta');
  const usuario = db.usuarios.find((x) => x.activo && db.usuarios_roles.some((ur) => ur.usuario_id === x.id && !ur.revocado_en && ur.rol_id === r.id));
  await patch(`roles/${r.id}`, { activo: false });
  const { permisosDe } = demo;
  assert.equal(permisosDe(db, usuario.id).permisos.has('mapa.ver'), false);
  await patch(`roles/${r.id}`, { activo: true });
  assert.equal(permisosDe(db, usuario.id).permisos.has('mapa.ver'), true);
});
