// Configuración de conexión. Los valores salen del archivo .env al compilar (VITE_*) y algunos
// se pueden cambiar desde la pantalla de inicio de sesión (se guardan en este navegador).

// Vite reemplaza import.meta.env al compilar; en Node (pruebas) no existe y se usa un objeto vacío.
const ENV = import.meta.env ?? {};

const leer = (k) => { try { return localStorage.getItem(k); } catch { return null; } };
const escribir = (k, v) => { try { if (v == null || v === '') localStorage.removeItem(k); else localStorage.setItem(k, v); } catch { /* sin almacenamiento */ } };
const sinBarra = (u) => String(u || '').trim().replace(/\/+$/, '');

export const CLAVES = {
  modo: 'observatorio-modo',
  api: 'observatorio-api-url',
  supabase: 'observatorio-supabase-url',
  supabaseClave: 'observatorio-supabase-clave',
};

export const CONFIG = {
  /** URL base de la API Laravel, terminada en /api */
  get apiUrl() { return sinBarra(leer(CLAVES.api) || ENV.VITE_API_URL || 'https://68.211.72.129/api'); },
  get apiUrlPorDefecto() { return sinBarra(ENV.VITE_API_URL || 'https://68.211.72.129/api'); },
  /** Proyecto de Supabase (Auth). La clave publicable está hecha para ir en el navegador. */
  get supabaseUrl() { return sinBarra(leer(CLAVES.supabase) || ENV.VITE_SUPABASE_URL || ''); },
  get supabaseClave() { return leer(CLAVES.supabaseClave) || ENV.VITE_SUPABASE_PUBLISHABLE_KEY || ''; },
  guardarApiUrl(url) { escribir(CLAVES.api, sinBarra(url) === this.apiUrlPorDefecto ? null : sinBarra(url)); },
};

/** Modo de datos: 'real' usa Supabase + el backend; 'demo' usa datos de prueba en el navegador. */
export const modo = {
  get actual() { return leer(CLAVES.modo) || ENV.VITE_MODO || 'real'; },
  get esReal() { return this.actual === 'real'; },
  get esDemo() { return this.actual === 'demo'; },
  cambiar(nuevo) {
    escribir(CLAVES.modo, nuevo);
    window.location.hash = '#/ingresar';
    window.location.reload();
  },
};
