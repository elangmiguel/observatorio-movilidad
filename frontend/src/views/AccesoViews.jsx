import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { UserPlus, MailCheck, KeyRound, Send, WifiOff, RefreshCw, FlaskConical, Smartphone } from 'lucide-react';
import { useSesion } from '../controllers/useSesion.jsx';
import { modo } from '../config.js';
import { Boton, Campo, Aviso } from '../components/ui/ui.jsx';
import { MarcoAcceso } from './LoginView.jsx';

const correoValido = (c) => /^\S+@\S+\.\S+$/.test(String(c).trim());

function Volver() {
  return <p className="mt-6 text-sm text-tinta-2">¿Ya tienes cuenta? <Link to="/ingresar" className="font-semibold text-senal underline-offset-2 hover:underline">Inicia sesión</Link></p>;
}

export function RegistroView() {
  const { registrar } = useSesion();
  const [f, setF] = useState({ nombres: '', apellidos: '', correo: '', contrasena: '', confirmar: '' });
  const [errores, setErrores] = useState({});
  const [error, setError] = useState(null);
  const [enviando, setEnviando] = useState(false);
  const [listo, setListo] = useState(false);
  const set = (k) => (e) => setF((x) => ({ ...x, [k]: e.target.value }));

  const enviar = async (e) => {
    e.preventDefault();
    const err = {};
    if (f.nombres.trim().length < 2) err.nombres = 'Escribe tus nombres.';
    if (f.apellidos.trim().length < 2) err.apellidos = 'Escribe tus apellidos.';
    if (!correoValido(f.correo)) err.correo = 'Escribe un correo válido.';
    if (f.contrasena.length < 8) err.contrasena = 'Usa al menos 8 caracteres.';
    if (f.confirmar !== f.contrasena) err.confirmar = 'Las contraseñas no coinciden.';
    setErrores(err);
    if (Object.keys(err).length) return;
    setError(null);
    setEnviando(true);
    try {
      const r = await registrar({ correo: f.correo, contrasena: f.contrasena, nombres: f.nombres, apellidos: f.apellidos });
      if (!r?.conSesion) setListo(true);
    } catch (ex) {
      setError(ex.message);
    } finally {
      setEnviando(false);
    }
  };

  if (listo) {
    return (
      <MarcoAcceso>
        <MailCheck className="h-9 w-9 text-senal" aria-hidden />
        <h2 className="mt-3 text-xl font-bold">Revisa tu correo</h2>
        <p className="mt-2 text-tinta-2">Te enviamos un enlace a <span className="font-semibold text-tinta">{f.correo.trim()}</span>. Ábrelo para confirmar la cuenta.</p>
        <p className="mt-2 text-tinta-2">Después, un administrador del observatorio aprueba la cuenta. Mientras tanto verás un aviso de cuenta pendiente al entrar.</p>
        <Aviso tono="info" className="mt-5" icono={Smartphone}>Los daños se reportan con foto desde la app móvil, con esta misma cuenta.</Aviso>
        <Volver />
      </MarcoAcceso>
    );
  }

  return (
    <MarcoAcceso>
      <h2 className="text-xl font-bold">Crear cuenta</h2>
      <p className="mt-1 text-tinta-2">La misma cuenta sirve en la app móvil y en esta página.</p>
      <form className="mt-6 space-y-4" onSubmit={enviar} noValidate>
        <div className="grid gap-4 sm:grid-cols-2">
          <Campo etiqueta="Nombres" error={errores.nombres}>{(p) => <input {...p} autoComplete="given-name" className="control" value={f.nombres} onChange={set('nombres')} />}</Campo>
          <Campo etiqueta="Apellidos" error={errores.apellidos}>{(p) => <input {...p} autoComplete="family-name" className="control" value={f.apellidos} onChange={set('apellidos')} />}</Campo>
        </div>
        <Campo etiqueta="Correo" error={errores.correo}>{(p) => <input {...p} type="email" autoComplete="email" className="control" value={f.correo} onChange={set('correo')} />}</Campo>
        <Campo etiqueta="Contraseña" error={errores.contrasena} ayuda={!errores.contrasena ? 'Mínimo 8 caracteres.' : undefined}>{(p) => <input {...p} type="password" autoComplete="new-password" className="control" value={f.contrasena} onChange={set('contrasena')} />}</Campo>
        <Campo etiqueta="Repite la contraseña" error={errores.confirmar}>{(p) => <input {...p} type="password" autoComplete="new-password" className="control" value={f.confirmar} onChange={set('confirmar')} />}</Campo>
        {error && <Aviso tono="critico">{error}</Aviso>}
        <Boton type="submit" variante="primario" className="w-full" icono={UserPlus} cargando={enviando}>Crear cuenta</Boton>
      </form>
      <Volver />
    </MarcoAcceso>
  );
}

export function RecuperarView() {
  const { recuperar } = useSesion();
  const [correo, setCorreo] = useState('');
  const [error, setError] = useState(null);
  const [enviando, setEnviando] = useState(false);
  const [listo, setListo] = useState(false);

  const enviar = async (e) => {
    e.preventDefault();
    if (!correoValido(correo)) { setError('Escribe un correo válido.'); return; }
    setError(null);
    setEnviando(true);
    try { await recuperar(correo); setListo(true); } catch (ex) { setError(ex.message); } finally { setEnviando(false); }
  };

  return (
    <MarcoAcceso>
      <h2 className="text-xl font-bold">Recuperar contraseña</h2>
      {listo ? (
        <>
          <p className="mt-2 text-tinta-2">Si <span className="font-semibold text-tinta">{correo.trim()}</span> tiene una cuenta, te llegó un enlace para crear una contraseña nueva. Revisa también la carpeta de spam.</p>
          <Volver />
        </>
      ) : (
        <>
          <p className="mt-1 text-tinta-2">Te enviamos un enlace al correo de tu cuenta.</p>
          <form className="mt-6 space-y-4" onSubmit={enviar} noValidate>
            <Campo etiqueta="Correo">{(p) => <input {...p} type="email" autoComplete="email" className="control" value={correo} onChange={(e) => setCorreo(e.target.value)} />}</Campo>
            {error && <Aviso tono="critico">{error}</Aviso>}
            <Boton type="submit" variante="primario" className="w-full" icono={Send} cargando={enviando}>Enviar enlace</Boton>
          </form>
          <Volver />
        </>
      )}
    </MarcoAcceso>
  );
}

/** Llega aquí desde el enlace de recuperación o de invitación (la sesión ya viene en el enlace). */
export function NuevaContrasenaView() {
  const { cambiarContrasena, reintentar, retorno } = useSesion();
  const navegar = useNavigate();
  const [c, setC] = useState('');
  const [c2, setC2] = useState('');
  const [error, setError] = useState(null);
  const [enviando, setEnviando] = useState(false);

  const enviar = async (e) => {
    e.preventDefault();
    if (c.length < 8) { setError('Usa al menos 8 caracteres.'); return; }
    if (c !== c2) { setError('Las contraseñas no coinciden.'); return; }
    setError(null);
    setEnviando(true);
    try { await cambiarContrasena(c); reintentar(); navegar('/', { replace: true }); } catch (ex) { setError(ex.message); } finally { setEnviando(false); }
  };

  return (
    <MarcoAcceso>
      <KeyRound className="h-8 w-8 text-senal" aria-hidden />
      <h2 className="mt-3 text-xl font-bold">{retorno?.tipo === 'invite' ? 'Crea tu contraseña' : 'Contraseña nueva'}</h2>
      <p className="mt-1 text-tinta-2">{retorno?.tipo === 'invite' ? 'Te invitaron al observatorio. Elige la contraseña con la que vas a entrar.' : 'Escríbela dos veces para confirmar.'}</p>
      <form className="mt-6 space-y-4" onSubmit={enviar} noValidate>
        <Campo etiqueta="Contraseña" ayuda="Mínimo 8 caracteres.">{(p) => <input {...p} type="password" autoComplete="new-password" className="control" value={c} onChange={(e) => setC(e.target.value)} />}</Campo>
        <Campo etiqueta="Repite la contraseña">{(p) => <input {...p} type="password" autoComplete="new-password" className="control" value={c2} onChange={(e) => setC2(e.target.value)} />}</Campo>
        {error && <Aviso tono="critico">{error}</Aviso>}
        <Boton type="submit" variante="primario" className="w-full" icono={KeyRound} cargando={enviando}>Guardar contraseña</Boton>
      </form>
    </MarcoAcceso>
  );
}

export function SinConexionView() {
  const { aviso, reintentar, cerrar } = useSesion();
  return (
    <div className="grid min-h-screen place-items-center px-4">
      <div className="panel max-w-lg p-8">
        <WifiOff className="h-9 w-9 text-[#9e2424]" aria-hidden />
        <h1 className="mt-4 text-xl font-bold">No hay conexión con el backend</h1>
        <p className="mt-2 text-tinta-2">{aviso}</p>
        <div className="mt-6 flex flex-wrap gap-2">
          <Boton variante="primario" icono={RefreshCw} onClick={reintentar}>Intentar de nuevo</Boton>
          <Boton onClick={cerrar}>Cambiar la dirección del servidor</Boton>
          <Boton variante="fantasma" icono={FlaskConical} onClick={() => modo.cambiar('demo')}>Ver con datos de prueba</Boton>
        </div>
      </div>
    </div>
  );
}
