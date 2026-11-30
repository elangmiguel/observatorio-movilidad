// Cliente HTTP del backend Laravel: token de Supabase, errores en español y recorrido de listados paginados.

import { CONFIG } from '../config.js';
import { ErrorApi } from './error.js';
import { supabaseAuth } from './supabaseAuth.js';

const limpio = (q) => Object.entries(q || {}).filter(([, v]) => v !== undefined && v !== null && v !== '');

/** Los errores de base de datos traen el SQL y el servidor de conexión: no se muestran tal cual. */
function mensajeSql(texto) {
  if (/validaciones_vigente_unica_idx/i.test(texto)) {
    return 'El servidor no pudo reemplazar la validación anterior de este reporte (ya hay una vigente). El backend debe dejarla como no vigente antes de guardar la nueva.';
  }
  if (/duplicate key|unique violation/i.test(texto)) return 'El servidor rechazó el dato porque ya existe un registro igual.';
  return 'El servidor tuvo un error al guardar en la base de datos. Revisa storage/logs/laravel.log en el backend.';
}

function mensajeLaravel(d, estado) {
  const crudo = [d?.message, ...Object.values(d?.errors || {}).flat()].filter(Boolean).join(' ');
  if (/SQLSTATE|SQL:|Connection:/i.test(crudo)) return mensajeSql(crudo);
  if (d?.errors && typeof d.errors === 'object') {
    const primero = Object.values(d.errors).flat()[0];
    if (primero) return String(primero);
  }
  if (d?.message && !/^Server Error$/i.test(d.message)) return d.message;
  if (estado === 401) return 'El backend no aceptó tu sesión (401).';
  if (estado === 403) return 'No tienes permiso para esta acción.';
  if (estado === 404) return 'No se encontró el recurso en el backend (404).';
  if (estado === 405) return 'El backend no permite esta operación (405).';
  if (estado >= 500) return `El servidor respondió con un error (${estado}). Revisa storage/logs/laravel.log en el backend.`;
  return `Error ${estado} del backend.`;
}

export async function http(metodo, ruta, { query, cuerpo, formulario } = {}) {
  const token = await supabaseAuth.token();
  if (!token) throw new ErrorApi(401, 'Tu sesión terminó. Vuelve a iniciar sesión.');
  const qs = limpio(query).length ? `?${new URLSearchParams(limpio(query))}` : '';
  const headers = { Accept: 'application/json', Authorization: `Bearer ${token}` };
  let body;
  if (formulario) body = formulario;
  else if (cuerpo !== undefined) { headers['Content-Type'] = 'application/json'; body = JSON.stringify(cuerpo); }
  let res;
  try {
    res = await fetch(`${CONFIG.apiUrl}/${ruta}${qs}`, { method: metodo, headers, body });
  } catch {
    throw new ErrorApi(0, `No se pudo conectar con el backend en ${CONFIG.apiUrl}. Revisa que el servidor esté encendido, que la dirección sea correcta y que permita CORS.`);
  }
  if (res.status === 204) return null;
  const texto = await res.text();
  let datos = null;
  try { datos = texto ? JSON.parse(texto) : null; } catch { datos = null; }
  if (!res.ok) throw new ErrorApi(res.status, mensajeLaravel(datos, res.status), datos?.errors || null);
  if (datos === null && texto && /<html/i.test(texto)) throw new ErrorApi(502, 'El backend devolvió una página HTML en lugar de JSON. Revisa que la URL termine en /api.');
  return datos;
}

export const listaDe = (r) => (Array.isArray(r) ? r : Array.isArray(r?.data) ? r.data : []);

/** Recorre un listado paginado de Laravel (paginate) hasta la última página o hasta `maximo` páginas. */
export async function todasLasPaginas(ruta, query = {}, maximo = 20) {
  const primera = await http('GET', ruta, { query: { ...query, por_pagina: 100, page: 1 } });
  if (Array.isArray(primera)) return primera;
  const filas = [...listaDe(primera)];
  const ultima = Math.min(Number(primera?.last_page) || 1, maximo);
  for (let p = 2; p <= ultima; p++) filas.push(...listaDe(await http('GET', ruta, { query: { ...query, por_pagina: 100, page: p } })));
  return filas;
}

export async function enLotes(items, tam, fn) {
  const salida = [];
  for (let i = 0; i < items.length; i += tam) salida.push(...(await Promise.all(items.slice(i, i + tam).map(fn))));
  return salida;
}
