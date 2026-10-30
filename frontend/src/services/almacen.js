// "Base de datos" en memoria del navegador. Se guarda en localStorage para que los cambios
// sobrevivan a una recarga; si el navegador no lo permite, la demo sigue funcionando solo en memoria.

import { generarDatos, VERSION_DATOS } from '../data/semilla.js';

const CLAVE_DATOS = 'observatorio-movilidad-demo';
const CLAVE_SESION = 'observatorio-movilidad-sesion';

function leer(clave) {
  try { return localStorage.getItem(clave); } catch { return null; }
}
function escribir(clave, valor) {
  try {
    if (valor == null) localStorage.removeItem(clave);
    else localStorage.setItem(clave, valor);
  } catch { /* sin almacenamiento: solo memoria */ }
}

function cargar() {
  const texto = leer(CLAVE_DATOS);
  if (texto) {
    try {
      const d = JSON.parse(texto);
      if (d?._meta?.version === VERSION_DATOS) return d;
    } catch { /* datos dañados: se regeneran */ }
  }
  return generarDatos();
}

let db = cargar();
let version = 0;
let sesionEnMemoria = null; // respaldo si el navegador bloquea localStorage
const oyentes = new Set();

export const almacen = {
  get db() { return db; },
  get version() { return version; },
  suscribir(fn) { oyentes.add(fn); return () => oyentes.delete(fn); },
  guardar() {
    version++;
    escribir(CLAVE_DATOS, JSON.stringify(db));
    oyentes.forEach((fn) => fn(version));
  },
  /** Avisa a las vistas que los datos cambiaron sin guardar nada (lo usa el modo real). */
  notificar() {
    version++;
    oyentes.forEach((fn) => fn(version));
  },
  restablecer() {
    db = generarDatos();
    this.guardar();
  },
  sesion: {
    leer: () => leer(CLAVE_SESION) ?? sesionEnMemoria,
    escribir: (uid) => {
      sesionEnMemoria = uid;
      escribir(CLAVE_SESION, uid);
    },
  },
};
