import { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { LogIn, Smartphone, Server, FlaskConical, PlugZap, CheckCircle2, AlertTriangle } from 'lucide-react';
import { useSesion } from '../controllers/useSesion.jsx';
import { almacen } from '../services/almacen.js';
import { CONFIG, modo } from '../config.js';
import { Boton, Campo, Aviso } from '../components/ui/ui.jsx';
import logoUniversidad from '../assets/logo_universidad.png';
import escudo from '../assets/escudo_girardot.png';

const ORDEN = ['responsable_tecnico', 'gestor_vial', 'responsable_mantenimiento', 'administrador', 'consulta', 'ciudadano'];
const QUE_HACE = {
  responsable_tecnico: 'Revisa la bandeja y valida los reportes.',
  gestor_vial: 'Asigna prioridades y programa obras.',
  responsable_mantenimiento: 'Actualiza obras y carga evidencias.',
  administrador: 'Gestiona usuarios, roles y catálogos.',
  consulta: 'Ve indicadores y el mapa, sin editar.',
  ciudadano: 'Sigue el estado de sus reportes.',
};

function cuentasDePrueba() {
  const db = almacen.db;
  const cuentas = ORDEN.map((codigo) => {
    const rol = db.roles.find((r) => r.codigo === codigo);
    const ur = db.usuarios_roles.find((x) => x.rol_id === rol.id && !x.revocado_en);
    const u = db.usuarios.find((x) => x.id === ur.usuario_id);
    return { rol: rol.nombre, codigo, u };
  });
  const pendiente = db.usuarios.find((u) => !u.activo && !db.usuarios_roles.some((ur) => ur.usuario_id === u.id));
  if (pendiente) cuentas.push({ rol: 'Cuenta sin aprobar', codigo: 'pendiente', u: pendiente });
  return cuentas;
}

export function Marca({ claro = true }) {
  return (
    <div className="flex items-center gap-3">
      <svg width="38" height="38" viewBox="0 0 34 34" aria-hidden>
        <rect x="5" y="5" width="24" height="24" rx="3" transform="rotate(45 17 17)" fill="#f2b300" />
        <rect x="7.6" y="7.6" width="18.8" height="18.8" rx="2" transform="rotate(45 17 17)" fill="none" stroke="#24292e" strokeWidth="1.6" />
        <path d="M17 10.5v13" stroke="#24292e" strokeWidth="2.2" strokeDasharray="3 2.4" />
      </svg>
      <p className={`text-md font-bold ${claro ? 'text-white' : 'text-tinta'}`}>Observatorio de Movilidad</p>
    </div>
  );
}

export function Logos({ className = '' }) {
  return (
    <div className={`inline-flex items-center gap-4 rounded-panel bg-white px-4 py-2.5 ${className}`}>
      <img src={logoUniversidad} alt="Universidad Piloto de Colombia, Seccional del Alto Magdalena" className="h-12 w-auto" />
      <span className="h-9 w-px bg-linea" aria-hidden />
      <img src={escudo} alt="Escudo de Girardot" className="h-12 w-auto" />
    </div>
  );
}

/** Marco de las pantallas de acceso: panel de asfalto a la izquierda, formulario a la derecha. */
export function MarcoAcceso({ children }) {
  return (
    <div className="min-h-screen lg:grid lg:grid-cols-[minmax(0,46%)_1fr]">
      <section className="asfalto relative flex flex-col justify-between overflow-hidden px-6 py-8 text-white sm:px-10 lg:min-h-screen lg:py-10">
        <Link to="/" className="self-start rounded-control focus-visible:outline focus-visible:outline-2 focus-visible:outline-white"><Marca /></Link>
        <div className="my-10 max-w-lg lg:my-0">
          <h1 className="text-[2.1rem] font-extrabold leading-[1.08] text-white sm:text-[2.75rem]">La malla vial de Girardot, reporte a reporte.</h1>
          <p className="mt-4 max-w-md text-md text-asfalto-texto">
            Los ciudadanos reportan los daños desde la app móvil. Aquí se revisan, se priorizan y se sigue cada obra hasta que la vía queda reparada.
          </p>
        </div>
        <div>
          <div className="relative -mx-6 mb-8 h-[6px] sm:-mx-10" aria-hidden>
            <div className="absolute inset-0" style={{ backgroundImage: 'repeating-linear-gradient(to right, #f2b300 0 46px, transparent 46px 74px)' }} />
          </div>
          <Logos />
        </div>
      </section>
      <section className="flex items-start justify-center px-4 py-10 sm:px-8 lg:items-center">
        <div className="w-full max-w-[440px]">{children}</div>
      </section>
    </div>
  );
}

/** Dirección del backend y prueba rápida: sin token, /api/me debe responder 401 en JSON. */
function Conexion() {
  const [url, setUrl] = useState(CONFIG.apiUrl);
  const [prueba, setPrueba] = useState(null);
  const probar = async () => {
    setPrueba({ estado: 'probando' });
    try {
      const res = await fetch(`${url.replace(/\/+$/, '')}/me`, { headers: { Accept: 'application/json' } });
      const json = await res.json().catch(() => null);
      if (res.status === 401 && json) setPrueba({ estado: 'ok', texto: 'El backend responde y pide inicio de sesión, como debe ser.' });
      else setPrueba({ estado: 'raro', texto: `Respondió ${res.status}${json ? '' : ' sin JSON'}. Revisa que la dirección termine en /api.` });
    } catch {
      setPrueba({ estado: 'mal', texto: 'No hubo respuesta. El servidor está apagado, la dirección está mal o bloquea CORS.' });
    }
  };
  const cambiada = url.replace(/\/+$/, '') !== CONFIG.apiUrl;
  return (
    <details className="mt-6 rounded-panel border border-linea bg-superficie">
      <summary className="flex cursor-pointer items-center gap-2 px-3 py-2.5 text-sm font-semibold"><Server className="h-4 w-4 text-tinta-2" aria-hidden />Conexión con el backend</summary>
      <div className="space-y-3 border-t border-linea px-3 py-3">
        <Campo etiqueta="Dirección de la API" ayuda="Termina en /api. Se guarda solo en este navegador.">
          {(p) => <input {...p} className="control num text-sm" value={url} onChange={(e) => { setUrl(e.target.value); setPrueba(null); }} spellCheck={false} />}
        </Campo>
        <p className="text-sm text-tinta-2">Inicio de sesión: Supabase <span className="num break-all text-tinta-3">{CONFIG.supabaseUrl || 'sin configurar'}</span></p>
        <div className="flex flex-wrap gap-2">
          <Boton tam="sm" icono={PlugZap} onClick={probar} cargando={prueba?.estado === 'probando'}>Probar conexión</Boton>
          {cambiada && <Boton tam="sm" variante="primario" onClick={() => { CONFIG.guardarApiUrl(url); window.location.reload(); }}>Guardar dirección</Boton>}
        </div>
        {prueba && prueba.estado !== 'probando' && (
          <p className={`flex items-start gap-2 text-sm ${prueba.estado === 'ok' ? 'text-[#0b5d0b]' : 'text-[#9e2424]'}`}>
            {prueba.estado === 'ok' ? <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0" aria-hidden /> : <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden />}{prueba.texto}
          </p>
        )}
      </div>
    </details>
  );
}

function FormularioIngreso({ demo }) {
  const { iniciar, aviso, limpiarAviso, retorno } = useSesion();
  const [correo, setCorreo] = useState('');
  const [contrasena, setContrasena] = useState('');
  const [error, setError] = useState(null);
  const [enviando, setEnviando] = useState(null);
  const cuentas = useMemo(() => (demo ? cuentasDePrueba() : []), [demo]);

  const entrar = async (c = correo, clave = null) => {
    setError(null);
    limpiarAviso();
    setEnviando(clave || 'form');
    try {
      await iniciar(c, contrasena);
    } catch (e) {
      setError(e.message);
    } finally {
      setEnviando(null);
    }
  };

  return (
    <>
      <h2 className="text-xl font-bold">Iniciar sesión</h2>
      <p className="mt-1 text-tinta-2">{demo ? 'Versión con datos de prueba: no se conecta a ningún servidor.' : 'Entra con el correo y la contraseña de tu cuenta del observatorio.'}</p>
      {retorno?.tipo === 'signup' && !aviso && <Aviso tono="ok" className="mt-4" titulo="Correo confirmado">Ya puedes iniciar sesión. Si eres personal de la Alcaldía, un administrador debe asignarte el rol.</Aviso>}
      <form className="mt-6 space-y-4" onSubmit={(e) => { e.preventDefault(); entrar(); }}>
        <Campo etiqueta="Correo">
          {(p) => <input {...p} type="email" autoComplete="email" required className="control" value={correo} onChange={(e) => setCorreo(e.target.value)} placeholder={demo ? 'nombre@observatorio.test' : 'nombre@correo.com'} />}
        </Campo>
        <Campo etiqueta="Contraseña" ayuda={demo ? 'En esta versión de prueba cualquier contraseña funciona.' : undefined}>
          {(p) => <input {...p} type="password" autoComplete="current-password" required={!demo} className="control" value={contrasena} onChange={(e) => setContrasena(e.target.value)} />}
        </Campo>
        {(error || aviso) && <Aviso tono="critico">{error || aviso}</Aviso>}
        <Boton type="submit" variante="primario" className="w-full" icono={LogIn} cargando={enviando === 'form'}>Iniciar sesión</Boton>
      </form>

      {!demo && (
        <div className="mt-4 flex flex-wrap justify-between gap-2 text-sm">
          <Link to="/recuperar" className="font-semibold text-senal underline-offset-2 hover:underline">Olvidé mi contraseña</Link>
          <span className="text-tinta-2">¿No tienes cuenta? <Link to="/registro" className="font-semibold text-senal underline-offset-2 hover:underline">Crear cuenta</Link></span>
        </div>
      )}

      {demo && (
        <div className="mt-8">
          <h3 className="text-md font-bold">Cuentas de prueba</h3>
          <p className="text-sm text-tinta-2">Entra con un rol para ver lo que esa persona puede hacer.</p>
          <ul className="mt-3 divide-y divide-linea rounded-panel border border-linea bg-superficie">
            {cuentas.map(({ rol, codigo, u }) => (
              <li key={u.id} className="flex items-center gap-3 px-3 py-2.5">
                <div className="min-w-0 flex-1">
                  <p className="font-semibold">{rol}</p>
                  <p className="truncate text-sm text-tinta-2">{u.nombres.split(' ')[0]} {u.apellidos.split(' ')[0]}. {codigo === 'pendiente' ? 'Se registró en la app y espera aprobación.' : QUE_HACE[codigo]}</p>
                </div>
                <Boton tam="sm" cargando={enviando === u.id} onClick={() => entrar(u.correo, u.id)} aria-label={`Entrar como ${rol}`}>Entrar</Boton>
              </li>
            ))}
          </ul>
        </div>
      )}

      {!demo && <Conexion />}

      <div className="mt-6 flex flex-col gap-3 border-t border-linea pt-5">
        <p className="flex items-start gap-2 text-sm text-tinta-3">
          <Smartphone className="mt-0.5 h-4 w-4 shrink-0" aria-hidden />
          Tomar fotos y crear reportes solo se hace desde la app móvil.
        </p>
        {demo ? (
          <button type="button" className="flex items-center gap-2 self-start text-sm font-semibold text-senal hover:underline" onClick={() => modo.cambiar('real')}>
            <Server className="h-4 w-4" aria-hidden />Usar el backend real
          </button>
        ) : (
          <button type="button" className="flex items-center gap-2 self-start text-sm font-semibold text-senal hover:underline" onClick={() => modo.cambiar('demo')}>
            <FlaskConical className="h-4 w-4" aria-hidden />Ver con datos de prueba, sin servidor
          </button>
        )}
      </div>
    </>
  );
}

export default function LoginView() {
  return (
    <MarcoAcceso>
      <FormularioIngreso demo={modo.esDemo} />
    </MarcoAcceso>
  );
}
