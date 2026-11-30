import { useEffect, useRef, useState } from 'react';
import { NavLink, Outlet, useLocation, useNavigate } from 'react-router-dom';
import {
  LayoutDashboard, Map, ClipboardList, RefreshCw, ListOrdered, HardHat, FileBarChart, Smartphone, Users, ShieldCheck, Tags, MapPinned, SlidersHorizontal, History, Menu, X, Search, LogOut, RotateCcw, UserRound, ChevronDown,
} from 'lucide-react';
import { useSesion } from '../../controllers/useSesion.jsx';
import { useConsulta } from '../../controllers/useConsulta.js';
import { almacen } from '../../services/almacen.js';
import { CONFIG, modo } from '../../config.js';
import { cx, Iniciales, useAvisos } from '../ui/ui.jsx';
import logoUniversidad from '../../assets/logo_universidad.png';
import escudo from '../../assets/escudo_girardot.png';

export const NAVEGACION = [
  { grupo: null, items: [
    { a: '/panorama', texto: 'Panorama', icono: LayoutDashboard, permiso: 'dashboard.ver' },
    { a: '/mapa', texto: 'Mapa de daños', icono: Map, permiso: 'mapa.ver' },
    { a: '/reportes', texto: 'Reportes', icono: ClipboardList, permiso: 'reportes.ver_todos', contador: 'pendientes' },
    { a: '/priorizacion', texto: 'Priorización', icono: ListOrdered, permiso: 'priorizacion.ver' },
    { a: '/intervenciones', texto: 'Intervenciones', icono: HardHat, permiso: 'intervenciones.ver' },
    { a: '/informes', texto: 'Informes', icono: FileBarChart, permiso: 'dashboard.ver' },
    { a: '/recepcion', texto: 'Recepción desde la app', icono: RefreshCw, permiso: 'reportes.ver_todos' },
    { a: '/mis-reportes', texto: 'Mis reportes', icono: Smartphone, permiso: 'reportes.ver_propios' },
  ] },
  { grupo: 'Administración', items: [
    { a: '/admin/usuarios', texto: 'Usuarios', icono: Users, permiso: 'usuarios.gestionar' },
    { a: '/admin/roles', texto: 'Roles y permisos', icono: ShieldCheck, permiso: ['roles.gestionar', 'roles.crear_editar'] },
    { a: '/admin/catalogos', texto: 'Catálogos', icono: Tags, permiso: 'catalogos.gestionar' },
    { a: '/admin/territorio', texto: 'Barrios', icono: MapPinned, permiso: 'territorio.gestionar' },
    { a: '/admin/parametros', texto: 'Parámetros', icono: SlidersHorizontal, permiso: 'parametros.gestionar' },
    { a: '/admin/auditoria', texto: 'Auditoría', icono: History, permiso: 'auditoria.ver' },
  ] },
];

function Marca({ compacta }) {
  return (
    <div className="flex items-center gap-3">
      <svg width="34" height="34" viewBox="0 0 34 34" aria-hidden className="shrink-0">
        <rect x="5" y="5" width="24" height="24" rx="3" transform="rotate(45 17 17)" fill="#f2b300" />
        <rect x="7.6" y="7.6" width="18.8" height="18.8" rx="2" transform="rotate(45 17 17)" fill="none" stroke="#24292e" strokeWidth="1.6" />
        <path d="M17 10.5v13" stroke="#24292e" strokeWidth="2.2" strokeDasharray="3 2.4" />
      </svg>
      {!compacta && (
        <div className="min-w-0 pr-8 leading-tight lg:pr-0">
          <p className="text-[15px] font-extrabold text-white">Observatorio de Movilidad</p>
          <p className="text-sm text-asfalto-texto">Girardot 2026</p>
        </div>
      )}
    </div>
  );
}

function BarraLateral({ alNavegar }) {
  const { puede } = useSesion();
  const { datos: pend } = useConsulta('reportes', { estado: ['recibido', 'en_revision'], per_page: 1 }, { activo: puede('reportes.ver_todos') });
  const contadores = { pendientes: pend?.total };
  return (
    <div className="asfalto flex h-full flex-col text-asfalto-texto">
      <div className="px-5 pb-5 pt-5"><Marca /></div>
      <nav aria-label="Principal" className="relative flex-1 overflow-y-auto pb-4">
        {/* línea de carril que recorre la navegación */}
        <span className="carril pointer-events-none absolute bottom-3 left-[22px] top-1 w-[3px]" aria-hidden />
        {NAVEGACION.map(({ grupo, items }) => {
          const visibles = items.filter((i) => [].concat(i.permiso).some(puede));
          if (!visibles.length) return null;
          return (
            <div key={grupo || 'principal'} className={grupo ? 'mt-5' : ''}>
              {grupo && <p className="mb-1 pl-[44px] text-sm font-semibold text-[#8f989f]">{grupo}</p>}
              <ul>
                {visibles.map(({ a, texto, icono: Icono, contador }) => (
                  <li key={a}>
                    <NavLink
                      to={a}
                      onClick={alNavegar}
                      className={({ isActive }) => cx(
                        'group relative flex items-center gap-3 py-2 pl-[44px] pr-4 text-[15px] transition-colors',
                        isActive ? 'bg-white/[.07] font-bold text-white' : 'text-asfalto-texto hover:bg-white/[.04] hover:text-white',
                      )}
                    >
                      {({ isActive }) => (
                        <>
                          {isActive && <span className="absolute bottom-0 left-[20.5px] top-0 w-[6px] rounded-[1px] bg-demarcacion" aria-hidden />}
                          <Icono className={cx('h-[18px] w-[18px] shrink-0', isActive ? 'text-white' : 'text-[#9aa3aa]')} aria-hidden />
                          <span className="flex-1 truncate">{texto}</span>
                          {contador && contadores[contador] > 0 && (
                            <span className="num rounded-full bg-demarcacion px-1.5 text-xs font-bold text-asfalto" title="Reportes pendientes de revisión">{contadores[contador]}</span>
                          )}
                        </>
                      )}
                    </NavLink>
                  </li>
                ))}
              </ul>
            </div>
          );
        })}
      </nav>
      <div className="mx-4 mb-4 flex items-center justify-center gap-3 rounded-panel bg-white px-3 py-2">
        <img src={logoUniversidad} alt="Universidad Piloto de Colombia, Seccional del Alto Magdalena" className="h-10 w-auto" />
        <span className="h-8 w-px bg-linea" aria-hidden />
        <img src={escudo} alt="Escudo de Girardot" className="h-10 w-auto" />
      </div>
    </div>
  );
}

function MenuUsuario() {
  const { perfil, cerrar } = useSesion();
  const avisar = useAvisos();
  const navegar = useNavigate();
  const [abierto, setAbierto] = useState(false);
  const ref = useRef(null);
  useEffect(() => {
    const fuera = (e) => ref.current && !ref.current.contains(e.target) && setAbierto(false);
    const esc = (e) => e.key === 'Escape' && setAbierto(false);
    document.addEventListener('mousedown', fuera);
    document.addEventListener('keydown', esc);
    return () => { document.removeEventListener('mousedown', fuera); document.removeEventListener('keydown', esc); };
  }, []);
  const nombre = `${perfil.nombres} ${perfil.apellidos}`;
  return (
    <div className="relative" ref={ref}>
      <button onClick={() => setAbierto((v) => !v)} aria-expanded={abierto} className="flex items-center gap-2 rounded-control px-1.5 py-1 hover:bg-black/5">
        <Iniciales nombre={nombre} />
        <span className="hidden text-left leading-tight md:block">
          <span className="block text-sm font-semibold">{perfil.nombres.split(' ')[0]} {perfil.apellidos.split(' ')[0]}</span>
          <span className="block text-xs text-tinta-3">{perfil.roles_nombres.join(', ')}</span>
        </span>
        <ChevronDown className="h-4 w-4 text-tinta-3" aria-hidden />
      </button>
      {abierto && (
        <div className="absolute right-0 top-full z-[900] mt-1 w-72 rounded-panel border border-linea bg-superficie p-1.5 shadow-elevado" role="menu">
          <div className="border-b border-linea px-3 pb-2.5 pt-1.5">
            <p className="font-semibold">{nombre}</p>
            <p className="text-sm text-tinta-2">{perfil.correo}</p>
            {perfil.entidad && <p className="text-sm text-tinta-3">{perfil.entidad}</p>}
          </div>
          {modo.esDemo && (
            <>
              <button role="menuitem" className="flex w-full items-center gap-2 rounded-control px-3 py-2 text-left hover:bg-black/5" onClick={async () => { await cerrar(); navegar('/ingresar'); }}>
                <UserRound className="h-4 w-4 text-tinta-2" aria-hidden />Entrar con otra cuenta de prueba
              </button>
              <button role="menuitem" className="flex w-full items-center gap-2 rounded-control px-3 py-2 text-left hover:bg-black/5" onClick={() => { almacen.restablecer(); setAbierto(false); avisar('Datos de prueba restablecidos'); }}>
                <RotateCcw className="h-4 w-4 text-tinta-2" aria-hidden />Restablecer datos de prueba
              </button>
            </>
          )}
          <button role="menuitem" className="flex w-full items-center gap-2 rounded-control px-3 py-2 text-left text-[#9e2424] hover:bg-[#fbe9e9]" onClick={async () => { await cerrar(); navegar('/ingresar'); }}>
            <LogOut className="h-4 w-4" aria-hidden />Cerrar sesión
          </button>
        </div>
      )}
    </div>
  );
}

function Busqueda() {
  const { puede } = useSesion();
  const navegar = useNavigate();
  const [q, setQ] = useState('');
  if (!puede('reportes.ver_todos')) return <div className="flex-1" />;
  return (
    <form className="relative max-w-md flex-1" role="search" onSubmit={(e) => { e.preventDefault(); navegar(`/reportes?q=${encodeURIComponent(q.trim())}`); }}>
      <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-tinta-3" aria-hidden />
      <input value={q} onChange={(e) => setQ(e.target.value)} className="control !py-1.5 pl-9" placeholder="Buscar reporte por código, vía o barrio" aria-label="Buscar reportes" />
    </form>
  );
}

export default function Shell() {
  const [menu, setMenu] = useState(false);
  const { pathname } = useLocation();
  useEffect(() => setMenu(false), [pathname]);
  return (
    <div className="min-h-screen lg:pl-[264px]">
      <aside className="fixed inset-y-0 left-0 z-40 hidden w-[264px] lg:block"><BarraLateral /></aside>
      {menu && (
        <div className="fixed inset-0 z-[950] lg:hidden">
          <div className="absolute inset-0 bg-black/40" onClick={() => setMenu(false)} aria-hidden />
          <aside className="absolute inset-y-0 left-0 w-[280px] max-w-[85vw]">
            <button className="absolute right-2 top-3 z-10 rounded-control p-1.5 text-white hover:bg-white/10" onClick={() => setMenu(false)} aria-label="Cerrar menú"><X className="h-5 w-5" /></button>
            <BarraLateral alNavegar={() => setMenu(false)} />
          </aside>
        </div>
      )}
      <header className="sticky top-0 z-30 flex h-14 items-center gap-3 border-b border-linea bg-superficie/95 px-4 backdrop-blur lg:px-6">
        <button className="rounded-control p-1.5 hover:bg-black/5 lg:hidden" onClick={() => setMenu(true)} aria-label="Abrir menú"><Menu className="h-5 w-5" /></button>
        <div className="lg:hidden"><span className="font-extrabold">Observatorio</span></div>
        <Busqueda />
        {modo.esDemo ? (
          <span className="hidden rounded-full border border-[#efd38a] bg-[#fff4d6] px-2.5 py-0.5 text-xs font-semibold text-[#6b4800] sm:inline" title="Esta versión no está conectada al servidor: usa datos de prueba guardados en este navegador.">
            Datos de prueba, sin servidor
          </span>
        ) : (
          <span className="hidden items-center gap-1.5 rounded-full border border-[#b7e0b7] bg-[#e3f4e3] px-2.5 py-0.5 text-xs font-semibold text-[#0b5d0b] sm:inline-flex" title={`Datos del backend: ${CONFIG.apiUrl}`}>
            <span className="h-1.5 w-1.5 rounded-full bg-[#0b7a0b]" aria-hidden />Conectado al backend
          </span>
        )}
        <MenuUsuario />
      </header>
      <main className="mx-auto w-full max-w-[1400px] px-4 py-5 lg:px-6 lg:py-6">
        <Outlet />
      </main>
    </div>
  );
}
