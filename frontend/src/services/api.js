// Punto único de acceso a datos para controladores y vistas.
// Modo real: Supabase Auth + backend Laravel (services/apiReal.js).
// Modo demo: API simulada con datos de prueba en el navegador (services/apiDemo.js).

import { modo } from '../config.js';
import * as demo from './apiDemo.js';
import * as real from './apiReal.js';

export { ErrorApi } from './error.js';

const solicitar = (metodo, url, opciones) => (modo.esReal ? real.solicitar(metodo, url, opciones) : demo.solicitar(metodo, url, opciones));

export const api = {
  get: (url, query) => solicitar('GET', url, { query }),
  post: (url, body) => solicitar('POST', url, { body }),
  put: (url, body) => solicitar('PUT', url, { body }),
  patch: (url, body) => solicitar('PATCH', url, { body }),
  delete: (url) => solicitar('DELETE', url),
};

/** Sesión: en modo real es Supabase Auth; en demo, las cuentas de prueba. */
export const auth = modo.esReal ? real.auth : {
  ...demo.auth,
  async registrar() { throw new Error('En el modo de datos de prueba no se crean cuentas. Entra con una cuenta de prueba.'); },
  async recuperar() { throw new Error('En el modo de datos de prueba no se envían correos.'); },
  async cambiarContrasena() { throw new Error('En el modo de datos de prueba no hay contraseñas.'); },
};
