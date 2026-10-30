// Cliente mínimo de Supabase Auth (GoTrue) con fetch. Usa los mismos endpoints que los curl del
// equipo backend: /auth/v1/signup y /auth/v1/token?grant_type=password, más refresh, recover,
// user y logout. La sesión se guarda en este navegador y el access_token se renueva solo.

import { CONFIG } from '../config.js';
import { ErrorApi } from './error.js';

const CLAVE = 'observatorio-supabase-sesion';
let enMemoria = null;
let renovando = null;

function leerSesion() {
  try { const t = localStorage.getItem(CLAVE); if (t) return JSON.parse(t); } catch { /* sin almacenamiento */ }
  return enMemoria;
}
function guardarSesion(s) {
  enMemoria = s;
  try { if (s) localStorage.setItem(CLAVE, JSON.stringify(s)); else localStorage.removeItem(CLAVE); } catch { /* solo memoria */ }
}

const MENSAJES = {
  invalid_credentials: 'El correo o la contraseña no coinciden.',
  email_not_confirmed: 'Todavía no confirmas tu correo. Abre el enlace que te llegó al registrarte.',
  user_already_exists: 'Ya existe una cuenta con ese correo. Inicia sesión o recupera la contraseña.',
  email_exists: 'Ya existe una cuenta con ese correo. Inicia sesión o recupera la contraseña.',
  weak_password: 'La contraseña es muy débil. Usa al menos 8 caracteres y mezcla letras y números.',
  over_email_send_rate_limit: 'Se enviaron demasiados correos seguidos. Espera unos minutos e intenta de nuevo.',
  over_request_rate_limit: 'Demasiados intentos seguidos. Espera un momento e intenta de nuevo.',
  signup_disabled: 'El registro de cuentas está desactivado en Supabase.',
  email_address_invalid: 'Ese correo no es válido.',
  validation_failed: 'Revisa el correo y la contraseña.',
  same_password: 'La nueva contraseña debe ser distinta de la anterior.',
  session_not_found: 'La sesión ya no es válida. Vuelve a iniciar sesión.',
  refresh_token_not_found: 'La sesión ya no es válida. Vuelve a iniciar sesión.',
};

function traducir(d, estado) {
  const codigo = d?.error_code || d?.code;
  if (codigo && MENSAJES[codigo]) return MENSAJES[codigo];
  const texto = d?.msg || d?.error_description || d?.message || d?.error || '';
  if (/invalid login/i.test(texto)) return MENSAJES.invalid_credentials;
  if (/not confirmed/i.test(texto)) return MENSAJES.email_not_confirmed;
  if (/already registered|already exists/i.test(texto)) return MENSAJES.user_already_exists;
  if (/password should be|weak/i.test(texto)) return MENSAJES.weak_password;
  if (estado === 429) return MENSAJES.over_request_rate_limit;
  return texto || `Supabase respondió con un error (${estado}).`;
}

async function gotrue(ruta, { metodo = 'POST', cuerpo, token, query } = {}) {
  if (!CONFIG.supabaseUrl || !CONFIG.supabaseClave) {
    throw new ErrorApi(0, 'Falta configurar Supabase: VITE_SUPABASE_URL y VITE_SUPABASE_PUBLISHABLE_KEY en el archivo .env.');
  }
  const qs = query ? `?${new URLSearchParams(query)}` : '';
  let res;
  try {
    res = await fetch(`${CONFIG.supabaseUrl}/auth/v1/${ruta}${qs}`, {
      method: metodo,
      headers: { apikey: CONFIG.supabaseClave, 'Content-Type': 'application/json', ...(token ? { Authorization: `Bearer ${token}` } : {}) },
      body: cuerpo ? JSON.stringify(cuerpo) : undefined,
    });
  } catch {
    throw new ErrorApi(0, 'No se pudo conectar con Supabase. Revisa tu conexión a internet.');
  }
  const texto = await res.text();
  let datos = null;
  try { datos = texto ? JSON.parse(texto) : null; } catch { datos = null; }
  if (!res.ok) throw new ErrorApi(res.status, traducir(datos, res.status), null, datos?.error_code || datos?.code || null);
  return datos;
}

function aSesion(d) {
  if (!d?.access_token) return null;
  const ahora = Math.floor(Date.now() / 1000);
  return {
    access_token: d.access_token,
    refresh_token: d.refresh_token,
    expires_at: Number(d.expires_at) || ahora + (Number(d.expires_in) || 3600),
    user: d.user ? { id: d.user.id, email: d.user.email, nombres: d.user.user_metadata?.nombres || null } : null,
  };
}

/** A dónde vuelven los enlaces de correo (confirmación, recuperación, invitación). */
function redireccion() {
  const { protocol, origin, pathname } = window.location;
  return protocol === 'http:' || protocol === 'https:' ? `${origin}${pathname}` : null;
}
const conRedireccion = () => { const r = redireccion(); return r ? { redirect_to: r } : undefined; };

export const supabaseAuth = {
  sesion: leerSesion,
  usuarioId: () => leerSesion()?.user?.id || (leerSesion() ? 'sesion' : null),

  /** Devuelve un access_token vigente; lo renueva si vence en menos de un minuto. */
  async token() {
    const s = leerSesion();
    if (!s) return null;
    if (s.expires_at * 1000 - Date.now() > 60000) return s.access_token;
    if (!renovando) {
      renovando = gotrue('token', { query: { grant_type: 'refresh_token' }, cuerpo: { refresh_token: s.refresh_token } })
        .then((d) => { const n = aSesion(d); guardarSesion(n ? { ...n, user: n.user || s.user } : null); return n?.access_token || null; })
        .catch(() => { guardarSesion(null); return null; })
        .finally(() => { renovando = null; });
    }
    return renovando;
  },

  async iniciarSesion(correo, contrasena) {
    const d = await gotrue('token', { query: { grant_type: 'password' }, cuerpo: { email: String(correo).trim(), password: contrasena } });
    guardarSesion(aSesion(d));
    return leerSesion();
  },

  /** Registro con nombres y apellidos en user_metadata (el trigger de la base crea la fila en usuarios). */
  async registrar({ correo, contrasena, nombres, apellidos }) {
    const d = await gotrue('signup', {
      query: conRedireccion(),
      cuerpo: { email: String(correo).trim(), password: contrasena, data: { nombres: nombres.trim(), apellidos: apellidos.trim() } },
    });
    const sesion = aSesion(d);
    if (sesion) { guardarSesion(sesion); return { conSesion: true }; }
    const usuario = d?.user || d;
    // Con confirmación de correo activa, Supabase no revela si el correo ya existía: devuelve un usuario sin identidades.
    if (Array.isArray(usuario?.identities) && usuario.identities.length === 0) throw new ErrorApi(422, MENSAJES.user_already_exists, null, 'user_already_exists');
    return { conSesion: false };
  },

  async recuperar(correo) {
    await gotrue('recover', { query: conRedireccion(), cuerpo: { email: String(correo).trim() } });
  },

  async cambiarContrasena(contrasena) {
    const token = await this.token();
    if (!token) throw new ErrorApi(401, 'El enlace venció. Pide uno nuevo desde "Olvidé mi contraseña".');
    await gotrue('user', { metodo: 'PUT', token, cuerpo: { password: contrasena } });
  },

  async cerrarSesion() {
    const s = leerSesion();
    guardarSesion(null);
    if (s?.access_token) { try { await gotrue('logout', { token: s.access_token }); } catch { /* ya no importa */ } }
  },

  /**
   * Procesa el regreso desde un enlace de correo de Supabase (#access_token=...&type=...).
   * Se llama antes de montar la aplicación, porque el enrutador también usa el "#".
   * Devuelve { tipo, error } o null si la URL no viene de un enlace de correo.
   */
  procesarRetorno() {
    const h = (window.location.hash || '').replace(/^#\/?/, '');
    if (!/^(access_token|error|error_code|error_description)=/.test(h)) return null;
    const p = new URLSearchParams(h);
    if (p.get('error') || p.get('error_description')) {
      window.history.replaceState(null, '', `${window.location.pathname}${window.location.search}#/ingresar`);
      const vencido = p.get('error_code') === 'otp_expired';
      return { tipo: 'error', error: vencido ? 'El enlace del correo venció o ya se usó. Pide uno nuevo.' : (p.get('error_description') || 'El enlace del correo no es válido.').replace(/\+/g, ' ') };
    }
    const tipo = p.get('type') || 'signup';
    guardarSesion(aSesion({ access_token: p.get('access_token'), refresh_token: p.get('refresh_token'), expires_in: p.get('expires_in'), expires_at: p.get('expires_at') }));
    const destino = tipo === 'recovery' || tipo === 'invite' ? '#/nueva-contrasena' : '#/';
    window.history.replaceState(null, '', `${window.location.pathname}${window.location.search}${destino}`);
    return { tipo, error: null };
  },
};
