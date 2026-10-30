import { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import { api, auth, ErrorApi } from '../services/api.js';
import { almacen } from '../services/almacen.js';
import { modo } from '../config.js';

// Controlador de sesión: Supabase Auth (o las cuentas de prueba en modo demo) + GET /api/me.
const ContextoSesion = createContext(null);

function explicar(e) {
  if (!(e instanceof ErrorApi)) return e?.message || 'No se pudo cargar tu perfil.';
  if (e.estado === 401 && modo.esReal) return 'Supabase aceptó tu correo y contraseña, pero el backend rechazó el token (401). Revisa en el servidor SUPABASE_URL en el .env y que tu cuenta exista en la tabla usuarios.';
  return e.message;
}

export function ProveedorSesion({ children, retorno = null }) {
  const [perfil, setPerfil] = useState(null);
  const [estado, setEstado] = useState('cargando'); // cargando | anonimo | pendiente | activo
  const [aviso, setAviso] = useState(retorno?.error || null);

  const cargarPerfil = useCallback(async () => {
    if (!auth.usuarioId()) { setPerfil(null); setEstado('anonimo'); return; }
    try {
      const me = await api.get('me');
      setPerfil(me);
      setEstado('activo');
    } catch (e) {
      if (e instanceof ErrorApi && e.estado === 403) { setPerfil(null); setEstado('pendiente'); return; }
      if (e instanceof ErrorApi && e.estado === 0) { setAviso(e.message); setPerfil(null); setEstado('sin_conexion'); return; }
      setAviso(explicar(e));
      await auth.cerrarSesion();
      setPerfil(null);
      setEstado('anonimo');
    }
  }, []);

  useEffect(() => { cargarPerfil(); }, [cargarPerfil]);
  // Si un administrador cambia roles o permisos, el perfil se vuelve a pedir
  useEffect(() => almacen.suscribir(() => { if (auth.usuarioId()) cargarPerfil(); }), [cargarPerfil]);

  const valor = useMemo(() => ({
    perfil,
    estado,
    aviso,
    retorno,
    limpiarAviso: () => setAviso(null),
    modo: modo.actual,
    puede: (permiso) => !!perfil?.permisos.includes(permiso),
    tieneRol: (rol) => !!perfil?.roles.includes(rol),
    async iniciar(correo, contrasena) {
      setAviso(null);
      await auth.iniciarSesion(correo, contrasena);
      setEstado('cargando');
      await cargarPerfil();
    },
    registrar: (datos) => auth.registrar(datos),
    recuperar: (correo) => auth.recuperar(correo),
    cambiarContrasena: (c) => auth.cambiarContrasena(c),
    reintentar: () => { setEstado('cargando'); cargarPerfil(); },
    async cerrar() {
      await auth.cerrarSesion();
      setPerfil(null);
      setEstado('anonimo');
    },
  }), [perfil, estado, aviso, retorno, cargarPerfil]);

  return <ContextoSesion.Provider value={valor}>{children}</ContextoSesion.Provider>;
}

export const useSesion = () => useContext(ContextoSesion);
