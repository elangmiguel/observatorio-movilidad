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

/** Ejecuta una acción de escritura y expone su estado y los errores de validación (422). */
export function useAccion() {
  const [enviando, setEnviando] = useState(false);
  const [error, setError] = useState(null);
  const ejecutar = useCallback(async (fn) => {
    setEnviando(true);
    setError(null);
    try {
      return await fn(api);
    } catch (e) {
      setError(e);
      throw e;
    } finally {
      setEnviando(false);
    }
  }, []);
  const erroresCampo = error?.errores ? Object.fromEntries(Object.entries(error.errores).filter(([, v]) => v).map(([k, v]) => [k, [].concat(v)[0]])) : {};
  return { ejecutar, enviando, error, erroresCampo, limpiar: () => setError(null) };
}

/** Catálogos usados en formularios y filtros (se piden una vez y se actualizan con los cambios). */
export function useCatalogos() {
  const tablas = ['tipos-dano', 'severidades', 'tipos-superficie', 'tipos-via', 'prioridades', 'tipos-intervencion', 'estados-reporte', 'estados-intervencion', 'comunas', 'barrios', 'roles'];
  const [cat, setCat] = useState(null);
  const cargar = useCallback(async () => {
    const res = await Promise.all(tablas.map((t) => api.get(t)));
    setCat(Object.fromEntries(tablas.map((t, i) => [t.replace(/-/g, '_'), res[i]])));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  useEffect(() => { cargar().catch(() => {}); }, [cargar]);
  useEffect(() => almacen.suscribir(() => cargar().catch(() => {})), [cargar]);
  return cat;
}
