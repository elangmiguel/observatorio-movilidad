import { useCallback, useEffect, useRef, useState } from 'react';
import { api } from '../services/api.js';
import { almacen } from '../services/almacen.js';

/**
 * Pide una ruta de la API y vuelve a pedirla cuando cambian los datos (otra acción guardó algo).
 * Devuelve { datos, cargando, error, recargar }.
 */
export function useConsulta(ruta, query, { activo = true } = {}) {
  const [datos, setDatos] = useState(null);
  const [cargando, setCargando] = useState(true);
  const [error, setError] = useState(null);
  const clave = JSON.stringify([ruta, query]);
  const turno = useRef(0);

  const cargar = useCallback(async (silencioso = false) => {
    if (!activo || !ruta) return;
    const mio = ++turno.current;
    if (!silencioso) setCargando(true);
    try {
      const r = await api.get(ruta, query);
      if (mio === turno.current) { setDatos(r); setError(null); }
    } catch (e) {
      if (mio === turno.current) setError(e);
    } finally {
      if (mio === turno.current) setCargando(false);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [clave, activo]);

  useEffect(() => { cargar(); }, [cargar]);
  useEffect(() => almacen.suscribir(() => cargar(true)), [cargar]);

  return { datos, cargando: cargando && !datos, recargando: cargando, error, recargar: cargar };
}

/**
 * Ejecuta una acción de escritura y expone su estado y los errores de validación (422).
 * - Ignora un segundo envío mientras el primero sigue en curso (doble clic).
 * - `camposVisibles`: claves que el formulario muestra junto a cada campo. Si el servidor rechaza por otro motivo
 *   (por ejemplo "deterioros.0.severidad_id"), `errorGeneral` trae el mensaje para mostrarlo arriba del botón.
 */
export function useAccion(camposVisibles = []) {
  const [enviando, setEnviando] = useState(false);
  const [error, setError] = useState(null);
  const enCurso = useRef(false);
  const ejecutar = useCallback(async (fn) => {
    if (enCurso.current) return new Promise(() => {}); // envío duplicado: no hace nada
    enCurso.current = true;
    setEnviando(true);
    setError(null);
    try {
      return await fn(api);
    } catch (e) {
      setError(e);
      throw e;
    } finally {
      enCurso.current = false;
      setEnviando(false);
    }
  }, []);
  const erroresCampo = error?.errores ? Object.fromEntries(Object.entries(error.errores).filter(([, v]) => v).map(([k, v]) => [k, [].concat(v)[0]])) : {};
  const tieneErrorDeCampo = Object.keys(erroresCampo).some((k) => camposVisibles.includes(k));
  const errorGeneral = error && !tieneErrorDeCampo ? error : null;
  return { ejecutar, enviando, error, errorGeneral, erroresCampo, limpiar: () => setError(null) };
}

/**
 * Avisa al cerrar o recargar la pestaña si el formulario tiene cambios sin guardar.
 * Devuelve `soltar()`: llámalo después de guardar para que no pregunte.
 */
export function useCambiosSinGuardar(valor) {
  const inicial = useRef(JSON.stringify(valor));
  const guardado = useRef(false);
  const sucio = !guardado.current && JSON.stringify(valor) !== inicial.current;
  useEffect(() => {
    if (!sucio) return undefined;
    const avisar = (e) => { e.preventDefault(); e.returnValue = ''; };
    window.addEventListener('beforeunload', avisar);
    return () => window.removeEventListener('beforeunload', avisar);
  }, [sucio]);
  return () => { guardado.current = true; };
}

/*
 * Catálogos compartidos por toda la aplicación.
 * Se piden con una sola petición a /catalogos y el resultado se comparte entre
 * todos los componentes que usan el hook: montar diez formularios no repite la
 * petición, y si ya hay una en curso, se espera esa misma.
 */
let catalogosCache = null;
let catalogosPeticion = null;
const oyentesCatalogos = new Set();

/** Convierte las claves del backend ("tipos-deterioro") al formato del frontend ("tipos_deterioro"). */
function normalizarCatalogos(respuesta) {
  return Object.fromEntries(
    Object.entries(respuesta).map(([clave, lista]) => [clave.replace(/-/g, '_'), lista]),
  );
}

function pedirCatalogos() {
  catalogosPeticion ??= api
    .get('catalogos')
    .then((respuesta) => {
      catalogosCache = normalizarCatalogos(respuesta);
      oyentesCatalogos.forEach((avisar) => avisar(catalogosCache));
      return catalogosCache;
    })
    .finally(() => {
      catalogosPeticion = null;
    });
  return catalogosPeticion;
}

/** Vuelve a pedir los catálogos (por ejemplo, después de editar uno en la administración). */
export function recargarCatalogos() {
  return pedirCatalogos();
}

/** Descarta los catálogos en memoria. Llamar al cerrar sesión. */
export function olvidarCatalogos() {
  catalogosCache = null;
}

/** Catálogos usados en formularios y filtros (se leen de la copia local y se actualizan con los cambios). */
const CATALOGOS_LOCALES = {
  tipos_deterioro: 'tipos-deterioro', severidades: 'severidades', tipos_superficie: 'tipos-superficie', tipos_via: 'tipos-via',
  prioridades: 'prioridades', tipos_intervencion: 'tipos-intervencion', estados_reporte: 'estados-reporte',
  estados_intervencion: 'estados-intervencion', comunas: 'comunas', barrios: 'barrios', roles: 'roles',
};

export function useCatalogos() {
  const [cat, setCat] = useState(null);
  const cargar = useCallback(async () => {
    const claves = Object.keys(CATALOGOS_LOCALES);
    const res = await Promise.all(claves.map((c) => api.get(CATALOGOS_LOCALES[c])));
    setCat(Object.fromEntries(claves.map((c, i) => [c, res[i]])));
  }, []);
  useEffect(() => { cargar().catch(() => {}); }, [cargar]);
  useEffect(() => almacen.suscribir(() => cargar().catch(() => {})), [cargar]);
  return cat;
}

// Cuando una acción guarda algo, los catálogos se vuelven a pedir una sola vez
// para toda la aplicación (no una vez por componente montado).
almacen.suscribir(() => {
  if (catalogosCache) pedirCatalogos().catch(() => {});
});
