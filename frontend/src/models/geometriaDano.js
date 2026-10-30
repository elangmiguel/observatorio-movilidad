import { crearAzar } from '../data/util.js';

// Las "fotografías" de esta demo se dibujan por código: no hay archivos de imagen reales.
// Esta función produce la geometría del daño en un lienzo de 400 x 300 a partir de una semilla.
// El generador de datos la usa para llenar clasificaciones_ia.resultado_segmentacion,
// así que el contorno que "detecta la IA" coincide con lo que se ve en la foto.

export const LIENZO = { W: 400, H: 300 };

export function semillaDe(texto) {
  let h = 2166136261;
  for (let i = 0; i < texto.length; i++) {
    h ^= texto.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

function contornoIrregular(az, cx, cy, rx, ry, puntos = 16, ruido = 0.22) {
  const out = [];
  for (let i = 0; i < puntos; i++) {
    const a = (i / puntos) * Math.PI * 2;
    const k = 1 + az.entre(-ruido, ruido);
    out.push([cx + Math.cos(a) * rx * k, cy + Math.sin(a) * ry * k]);
  }
  return out;
}

function trazoQuebrado(az, x0, y0, x1, y1, pasos, desvio) {
  const pts = [];
  for (let i = 0; i <= pasos; i++) {
    const t = i / pasos;
    const dx = y1 - y0, dy = -(x1 - x0);
    const len = Math.hypot(dx, dy) || 1;
    const off = i === 0 || i === pasos ? 0 : az.entre(-desvio, desvio);
    pts.push([x0 + (x1 - x0) * t + (dx / len) * off, y0 + (y1 - y0) * t + (dy / len) * off]);
  }
  return pts;
}

function cajaContorno(pts, margen = 8) {
  const xs = pts.map((p) => p[0]);
  const ys = pts.map((p) => p[1]);
  const x0 = Math.min(...xs) - margen, x1 = Math.max(...xs) + margen;
  const y0 = Math.min(...ys) - margen, y1 = Math.max(...ys) + margen;
  return [[x0, y0], [x1, y0], [x1, y1], [x0, y1]];
}

export function geometriaDano(tipo, semilla) {
  const az = crearAzar(semilla);
  const { W, H } = LIENZO;
  const base = {
    tipo,
    tono: az.entre(0, 1),
    linea: az.prob(0.65)
      ? { x: az.entre(40, 360), amarilla: az.prob(0.55), discontinua: az.prob(0.6), inclinacion: az.entre(-18, 18) }
      : null,
    bordillo: az.prob(0.35) ? { lado: az.prob(0.5) ? 'abajo' : 'izquierda', ancho: az.entre(26, 46) } : null,
    charco: false,
    trazos: [],
    puntos: [],
  };
  const cx = az.entre(140, 260);
  const cy = az.entre(110, 200);

  switch (tipo) {
    case 'hueco': {
      const rx = az.entre(48, 92), ry = rx * az.entre(0.55, 0.8);
      const contorno = contornoIrregular(az, cx, cy, rx, ry, 18, 0.2);
      const interior = contornoIrregular(az, cx + az.entre(-6, 6), cy + az.entre(-4, 4), rx * 0.62, ry * 0.58, 14, 0.18);
      const puntos = Array.from({ length: az.entero(10, 22) }, () => {
        const a = az.entre(0, Math.PI * 2), r = az.entre(1.05, 1.6);
        return [cx + Math.cos(a) * rx * r, cy + Math.sin(a) * ry * r, az.entre(1.2, 3.2)];
      });
      return { ...base, contorno, interior, puntos, charco: az.prob(0.35), segmento: contorno };
    }
    case 'grieta_longitudinal': {
      const x = az.entre(120, 280);
      const principal = trazoQuebrado(az, x + az.entre(-30, 30), -10, x + az.entre(-30, 30), H + 10, 16, 9);
      const ramas = Array.from({ length: az.entero(2, 4) }, () => {
        const p = principal[az.entero(3, 12)];
        return trazoQuebrado(az, p[0], p[1], p[0] + az.entre(-60, 60), p[1] + az.entre(-40, 40), 5, 5);
      });
      return { ...base, trazos: [{ pts: principal, grosor: az.entre(2.6, 4.2) }, ...ramas.map((pts) => ({ pts, grosor: 1.6 }))], segmento: cajaContorno(principal, 14) };
    }
    case 'grieta_transversal': {
      const y = az.entre(100, 210);
      const principal = trazoQuebrado(az, -10, y + az.entre(-25, 25), W + 10, y + az.entre(-25, 25), 18, 8);
      const ramas = Array.from({ length: az.entero(1, 3) }, () => {
        const p = principal[az.entero(3, 14)];
        return trazoQuebrado(az, p[0], p[1], p[0] + az.entre(-40, 40), p[1] + az.entre(-50, 50), 5, 5);
      });
      return { ...base, trazos: [{ pts: principal, grosor: az.entre(2.4, 4) }, ...ramas.map((pts) => ({ pts, grosor: 1.5 }))], segmento: cajaContorno(principal, 14) };
    }
    case 'piel_de_cocodrilo': {
      const rx = az.entre(95, 140), ry = az.entre(65, 95);
      const contorno = contornoIrregular(az, cx, cy, rx, ry, 18, 0.12);
      const nodos = [];
      const paso = 22;
      for (let gx = cx - rx; gx <= cx + rx; gx += paso) {
        for (let gy = cy - ry; gy <= cy + ry; gy += paso) {
          const dx = (gx - cx) / rx, dy = (gy - cy) / ry;
          if (dx * dx + dy * dy <= 1) nodos.push([gx + az.entre(-7, 7), gy + az.entre(-7, 7)]);
        }
      }
      const trazos = [];
      for (const a of nodos) {
        for (const b of nodos) {
          const d = Math.hypot(a[0] - b[0], a[1] - b[1]);
          if (a !== b && a[0] <= b[0] && d < paso * 1.35 && az.prob(0.7)) {
            trazos.push({ pts: trazoQuebrado(az, a[0], a[1], b[0], b[1], 3, 2.5), grosor: az.entre(1.2, 2.2) });
          }
        }
      }
      return { ...base, contorno, trazos, segmento: contorno, region: true };
    }
    case 'hundimiento': {
      const rx = az.entre(90, 135), ry = rx * az.entre(0.5, 0.7);
      const contorno = contornoIrregular(az, cx, cy, rx, ry, 16, 0.1);
      return { ...base, contorno, centro: [cx, cy], rx, ry, charco: az.prob(0.6), segmento: contorno };
    }
    case 'desprendimiento': {
      const rx = az.entre(80, 125), ry = az.entre(55, 85);
      const contorno = contornoIrregular(az, cx, cy, rx, ry, 16, 0.25);
      const puntos = Array.from({ length: 140 }, () => {
        const a = az.entre(0, Math.PI * 2), r = Math.sqrt(az.num());
        return [cx + Math.cos(a) * rx * r, cy + Math.sin(a) * ry * r, az.entre(1.2, 4.2)];
      });
      return { ...base, contorno, puntos, segmento: contorno };
    }
    case 'parche_deteriorado': {
      const w = az.entre(130, 210), h = az.entre(90, 140), ang = az.entre(-12, 12) * (Math.PI / 180);
      const esquinas = [[-w / 2, -h / 2], [w / 2, -h / 2], [w / 2, h / 2], [-w / 2, h / 2]].map(([x, y]) => [
        cx + x * Math.cos(ang) - y * Math.sin(ang) + az.entre(-5, 5),
        cy + x * Math.sin(ang) + y * Math.cos(ang) + az.entre(-5, 5),
      ]);
      const trazos = esquinas.map((p, i) => {
        const q = esquinas[(i + 1) % 4];
        return { pts: trazoQuebrado(az, p[0], p[1], q[0], q[1], 8, 3), grosor: az.entre(1.6, 2.8) };
      });
      const interior = contornoIrregular(az, cx + az.entre(-20, 20), cy + az.entre(-10, 10), w * 0.18, h * 0.2, 12, 0.3);
      return { ...base, contorno: esquinas, trazos, interior, segmento: esquinas };
    }
    default: {
      const contorno = contornoIrregular(az, cx, cy, az.entre(40, 70), az.entre(30, 50), 14, 0.3);
      const t = trazoQuebrado(az, cx - 90, cy + az.entre(-20, 20), cx + 90, cy + az.entre(-20, 20), 10, 7);
      return { ...base, contorno, trazos: [{ pts: t, grosor: 2 }], segmento: contorno };
    }
  }
}

/** Segmentación normalizada (0..1) como la guardaría el servicio de IA en resultado_segmentacion. */
export function segmentacionNormalizada(tipo, semilla) {
  const g = geometriaDano(tipo, semilla);
  return {
    formato: 'poligono_normalizado',
    poligonos: [g.segmento.map(([x, y]) => [Math.round((x / LIENZO.W) * 1000) / 1000, Math.round((y / LIENZO.H) * 1000) / 1000])],
  };
}
