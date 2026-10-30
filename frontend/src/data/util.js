// Utilidades sin dependencias: azar con semilla, UUID, geografía y fechas.

/** Generador pseudoaleatorio con semilla (mulberry32): los mismos datos en cada carga. */
export function crearAzar(semilla) {
  let a = semilla >>> 0;
  const siguiente = () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
  const azar = {
    num: siguiente,
    entre: (min, max) => min + siguiente() * (max - min),
    entero: (min, max) => Math.floor(min + siguiente() * (max - min + 1)),
    elegir: (lista) => lista[Math.floor(siguiente() * lista.length)],
    prob: (p) => siguiente() < p,
    ponderado(opciones) {
      // opciones: [[valor, peso], ...]
      const total = opciones.reduce((s, [, p]) => s + p, 0);
      let r = siguiente() * total;
      for (const [valor, peso] of opciones) {
        r -= peso;
        if (r <= 0) return valor;
      }
      return opciones[opciones.length - 1][0];
    },
    uuid() {
      const h = () => Math.floor(siguiente() * 16).toString(16);
      let s = '';
      for (let i = 0; i < 32; i++) s += h();
      const v = '89ab'[Math.floor(siguiente() * 4)];
      return `${s.slice(0, 8)}-${s.slice(8, 12)}-4${s.slice(13, 16)}-${v}${s.slice(17, 20)}-${s.slice(20, 32)}`;
    },
    hex(n) {
      let s = '';
      for (let i = 0; i < n; i++) s += Math.floor(siguiente() * 16).toString(16);
      return s;
    },
  };
  return azar;
}

/** Distancia en metros entre dos puntos (haversine). */
export function distanciaM(lat1, lon1, lat2, lon2) {
  const R = 6371000;
  const rad = (g) => (g * Math.PI) / 180;
  const dLat = rad(lat2 - lat1);
  const dLon = rad(lon2 - lon1);
  const a = Math.sin(dLat / 2) ** 2 + Math.cos(rad(lat1)) * Math.cos(rad(lat2)) * Math.sin(dLon / 2) ** 2;
  return 2 * R * Math.asin(Math.sqrt(a));
}

/** Punto dentro de polígono (ray casting). anillo: [[lon, lat], ...] */
export function puntoEnPoligono(lon, lat, anillo) {
  let dentro = false;
  for (let i = 0, j = anillo.length - 1; i < anillo.length; j = i++) {
    const [xi, yi] = anillo[i];
    const [xj, yj] = anillo[j];
    const cruza = yi > lat !== yj > lat && lon < ((xj - xi) * (lat - yi)) / (yj - yi) + xi;
    if (cruza) dentro = !dentro;
  }
  return dentro;
}

export function centroide(anillo) {
  let x = 0, y = 0, a = 0;
  for (let i = 0, j = anillo.length - 1; i < anillo.length; j = i++) {
    const [x0, y0] = anillo[j];
    const [x1, y1] = anillo[i];
    const f = x0 * y1 - x1 * y0;
    a += f;
    x += (x0 + x1) * f;
    y += (y0 + y1) * f;
  }
  a *= 0.5;
  return [x / (6 * a), y / (6 * a)];
}

export function cajaDe(anillo) {
  const xs = anillo.map((p) => p[0]);
  const ys = anillo.map((p) => p[1]);
  return { minX: Math.min(...xs), maxX: Math.max(...xs), minY: Math.min(...ys), maxY: Math.max(...ys) };
}

/** Desplaza un punto `m` metros en un rumbo aleatorio. */
export function desplazar(lat, lon, metros, angulo) {
  const dLat = (metros * Math.cos(angulo)) / 111320;
  const dLon = (metros * Math.sin(angulo)) / (111320 * Math.cos((lat * Math.PI) / 180));
  return [lat + dLat, lon + dLon];
}

/**
 * Agrupa puntos cercanos como ST_ClusterDBSCAN (eps en metros, minimo de puntos).
 * puntos: [{id, lat, lon}] -> devuelve Map id -> grupoId (o null si queda suelto)
 */
export function agruparDBSCAN(puntos, eps = 30, minimo = 2) {
  const grupo = new Map();
  let siguiente = 0;
  const vecinos = (p) => puntos.filter((q) => q !== p && distanciaM(p.lat, p.lon, q.lat, q.lon) <= eps);
  const visitado = new Set();
  for (const p of puntos) {
    if (visitado.has(p.id)) continue;
    visitado.add(p.id);
    const vs = vecinos(p);
    if (vs.length + 1 < minimo) continue;
    const id = `g${++siguiente}`;
    grupo.set(p.id, id);
    const cola = [...vs];
    while (cola.length) {
      const q = cola.shift();
      if (!visitado.has(q.id)) {
        visitado.add(q.id);
        const vq = vecinos(q);
        if (vq.length + 1 >= minimo) cola.push(...vq);
      }
      if (!grupo.has(q.id)) grupo.set(q.id, id);
    }
  }
  return grupo;
}

export const DIA = 86400000;
export const HORA = 3600000;
export const MINUTO = 60000;

export const iso = (ms) => new Date(ms).toISOString();
export const soloFecha = (ms) => new Date(ms).toISOString().slice(0, 10);

export function redondear(n, d = 2) {
  const f = 10 ** d;
  return Math.round(n * f) / f;
}
