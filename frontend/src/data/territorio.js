// Comunas de Girardot con polígonos DE PRUEBA (esquemáticos). Los nombres de comunas y barrios son reales;
// los límites no lo son: el diccionario pide cargar los polígonos oficiales antes de producción.
// Coordenadas en [longitud, latitud] (SRID 4326), como GeoJSON.

const A = [-74.818, 4.326], B = [-74.803, 4.330], C = [-74.784, 4.327];
const D = [-74.822, 4.309], E = [-74.801, 4.311], F = [-74.776, 4.310];
const G = [-74.817, 4.297], H = [-74.797, 4.298], I = [-74.774, 4.295];
const J = [-74.811, 4.285], K = [-74.790, 4.284];
const m1 = [-74.811, 4.308], m2 = [-74.800, 4.304], m3 = [-74.806, 4.2955];
const m4 = [-74.789, 4.312], m5 = [-74.786, 4.2985], m6 = [-74.8035, 4.320];

export const COMUNAS_BASE = [
  {
    codigo: '01',
    nombre: 'Comuna 1 Centro',
    corto: 'Centro',
    anillo: [D, m1, E, m2, H, m3, G, [-74.8205, 4.303]],
    peso: 30,
    barrios: ['San Miguel', 'Centro', 'Granada', 'Sucre', 'Murillo Toro', 'Santander', 'Bogotá', 'Los Almendros', 'Miraflores'],
  },
  {
    codigo: '02',
    nombre: 'Comuna 2 Sur',
    corto: 'Sur',
    anillo: [G, m3, H, m5, I, [-74.779, 4.288], K, [-74.801, 4.2835], J, [-74.8155, 4.29]],
    peso: 20,
    barrios: ['Puerto Montero', 'Puerto Cabrera', '20 de Julio', 'Santa Mónica', 'El Divino Niño', 'Bocas del Bogotá', 'Acacias', 'Alto de la Cruz'],
  },
  {
    codigo: '03',
    nombre: 'Comuna 3 Occidente',
    corto: 'Occidente',
    anillo: [A, [-74.811, 4.3295], B, m6, E, m1, D, [-74.821, 4.318]],
    peso: 18,
    barrios: ['La Esperanza', 'Buenos Aires', 'San Luis', 'Santa Helena', 'Villa Alexander', 'Cámbulos', 'La Estación', 'Gaitán', 'El Nogal'],
  },
  {
    codigo: '04',
    nombre: 'Comuna 4 Norte',
    corto: 'Norte',
    anillo: [B, [-74.793, 4.3305], C, [-74.779, 4.318], F, m4, E, m6],
    peso: 17,
    barrios: ['Rosa Blanca', 'Los Rosales', 'Santa Rita', 'Alicante', 'Diamante', 'Esmeralda', 'Portachuelo', 'Bello Horizonte'],
  },
  {
    codigo: '05',
    nombre: 'Comuna 5 Oriente',
    corto: 'Oriente',
    anillo: [E, m4, F, [-74.773, 4.302], I, m5, H, m2],
    peso: 15,
    barrios: ['Brisas del Bogotá', 'Obrero', 'San Jorge', 'La Magdalena', 'La Victoria', 'El Triunfo', 'Kennedy', 'El Peñón'],
  },
];

export const CENTRO_GIRARDOT = [4.3036, -74.8039];

export const CALLES = {
  // Para direcciones de prueba con la nomenclatura urbana colombiana.
  calles: [9, 10, 11, 12, 13, 14, 15, 16, 17, 18, 19, 20, 21, 22, 23, 24, 25, 26, 28, 30, 32, 35],
  carreras: [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14, 15, 17, 19, 21, 23],
};
