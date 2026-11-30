// Regla única de severidad: qué color/nivel muestra un reporte según validación, IA y bandeja del servidor.
import test from 'node:test';
import assert from 'node:assert/strict';
import { severidadEfectiva, tipoEfectivo } from '../src/models/severidadEfectiva.js';
import { consolidar, indices } from '../src/services/vistas.js';
import { resolverSeveridadId } from '../src/services/conversiones.js';

test('la bandeja reciente gana sobre la IA y sobre una validación vieja', () => {
  const r = severidadEfectiva({ bandeja: { severidad_id: 3, validado: true }, bandejaEn: 2000, detalleEn: 1000, validacion: { severidad_id: 2 }, clasificacion: { severidad_id: 1 } });
  assert.deepEqual(r, { id: 3, fuente: 'validada' });
});

test('el detalle más reciente gana sobre una bandeja vieja', () => {
  const r = severidadEfectiva({ bandeja: { severidad_id: 1, validado: false }, bandejaEn: 1000, detalleEn: 2000, validacion: { severidad_id: 2 }, clasificacion: { severidad_id: 1 } });
  assert.deepEqual(r, { id: 2, fuente: 'validada' });
});

test('modo demo (sin bandeja): la validación manda sobre la IA', () => {
  assert.equal(severidadEfectiva({ bandeja: null, validacion: { severidad_id: 3 }, clasificacion: { severidad_id: 1 } }).id, 3);
  assert.deepEqual(severidadEfectiva({ bandeja: null, validacion: null, clasificacion: { severidad_id: 1 } }), { id: 1, fuente: 'ia' });
});

test('si la bandeja reciente no trae severidad se usa la validación local', () => {
  const r = severidadEfectiva({ bandeja: { severidad_id: null, validado: true }, bandejaEn: 2, detalleEn: 1, validacion: { severidad_id: 3 } });
  assert.deepEqual(r, { id: 3, fuente: 'validada' });
});

test('el tipo de daño cae al que indicó el ciudadano como último recurso', () => {
  assert.deepEqual(tipoEfectivo({ bandeja: null, respaldo: 7 }), { id: 7, fuente: 'ciudadano' });
  assert.deepEqual(tipoEfectivo({ bandeja: null }), { id: null, fuente: null });
});

test('la bandeja puede traer la severidad como id, objeto, código, nombre o nivel', () => {
  const cat = [{ id: 1, codigo: 'baja', nombre: 'Baja', nivel: 1 }, { id: 3, codigo: 'alta', nombre: 'Alta', nivel: 3 }];
  assert.equal(resolverSeveridadId({ severidad_id: 3 }, cat), 3);
  assert.equal(resolverSeveridadId({ severidad: { id: 1 } }, cat), 1);
  assert.equal(resolverSeveridadId({ severidad: 'ALTA' }, cat), 3);
  assert.equal(resolverSeveridadId({ severidad: { codigo: 'baja' } }, cat), 1);
  assert.equal(resolverSeveridadId({ severidad_nivel: 3 }, cat), 3);
  assert.equal(resolverSeveridadId({}, cat), null);
});

function baseDb() {
  const vacia = Object.fromEntries(['usuarios', 'comunas', 'barrios', 'tipos_superficie', 'tipos_via', 'prioridades', 'tipos_intervencion', 'estados_intervencion', 'dispositivos', 'intervenciones', 'priorizaciones', 'intervenciones_reportes', 'parametros_sistema', 'validaciones'].map((k) => [k, []]));
  return {
    ...vacia,
    tipos_dano: [{ id: 1, nombre: 'Hueco' }],
    severidades: [{ id: 1, codigo: 'baja', nombre: 'Baja', nivel: 1 }, { id: 2, codigo: 'media', nombre: 'Media', nivel: 2 }, { id: 3, codigo: 'alta', nombre: 'Alta', nivel: 3 }],
    estados_reporte: [{ id: 3, codigo: 'aprobado' }],
    fotografias: [{ id: 'f1', reporte_id: 'r1', es_principal: true }],
    clasificaciones_ia: [{ id: 'c1', reporte_id: 'r1', fotografia_id: 'f1', tipo_dano_id: 1, severidad_id: 1, confianza: 0.9, procesado_en: '2026-11-01T10:00:00Z' }],
  };
}

test('consolidar: IA baja pero validado alto -> el mapa recibe nivel 3', () => {
  const db = baseDb();
  const r = { id: 'r1', estado_reporte_id: 3, _efectivo: { severidad_id: 3, tipo_dano_id: 1, validado: true }, _efectivo_en: 2000, _detalle_en: 1000 };
  db.reportes = [r];
  const c = consolidar(db, r, indices(db));
  assert.equal(c.severidad.nivel, 3);
  assert.equal(c.fuente_severidad, 'validada');
});

test('consolidar: catálogo sin "nivel" lo deduce del código', () => {
  const db = baseDb();
  db.severidades = db.severidades.map(({ nivel, ...x }) => x);
  const r = { id: 'r1', estado_reporte_id: 3, _efectivo: { severidad_id: 2, validado: true }, _efectivo_en: 2, _detalle_en: 1 };
  db.reportes = [r];
  assert.equal(consolidar(db, r, indices(db)).severidad.nivel, 2);
});
