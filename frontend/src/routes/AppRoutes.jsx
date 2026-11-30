import { Navigate, Route, Routes, useLocation } from 'react-router-dom';
import { ShieldAlert, MapPinOff, Loader2 } from 'lucide-react';
import { useSesion } from '../controllers/useSesion.jsx';
import Shell from '../components/layout/Shell.jsx';
import { Vacio, BotonEnlace } from '../components/ui/ui.jsx';
import LoginView from '../views/LoginView.jsx';
import { RegistroView, RecuperarView, NuevaContrasenaView, SinConexionView } from '../views/AccesoViews.jsx';
import InicioPublicoView from '../views/InicioPublicoView.jsx';
import CuentaPendienteView from '../views/CuentaPendienteView.jsx';
import DashboardView from '../views/DashboardView.jsx';
import MapaView from '../views/MapaView.jsx';
import ReportesView from '../views/ReportesView.jsx';
import ReporteDetalleView from '../views/ReporteDetalleView.jsx';
import PriorizacionView from '../views/PriorizacionView.jsx';
import IntervencionesView from '../views/IntervencionesView.jsx';
import IntervencionDetalleView from '../views/IntervencionDetalleView.jsx';
import InformesView from '../views/InformesView.jsx';
import RecepcionView from '../views/RecepcionView.jsx';
import MisReportesView from '../views/MisReportesView.jsx';
import UsuariosView from '../views/admin/UsuariosView.jsx';
import RolesView from '../views/admin/RolesView.jsx';
import CatalogosView from '../views/admin/CatalogosView.jsx';
import TerritorioView from '../views/admin/TerritorioView.jsx';
import ParametrosView from '../views/admin/ParametrosView.jsx';
import AuditoriaView from '../views/admin/AuditoriaView.jsx';

/** Guarda de ruta: la misma regla que el middleware 'permiso:modulo.accion' del backend. */
function Requiere({ permiso, children }) {
  const { puede } = useSesion();
  if (![].concat(permiso).some(puede)) {
    return (
      <div className="panel">
        <Vacio icono={ShieldAlert} titulo="Tu rol no tiene acceso a esta sección" accion={<BotonEnlace to="/">Ir al inicio</BotonEnlace>}>
          Pide al administrador del observatorio el permiso <code className="rounded bg-[#eef0f1] px-1">{[].concat(permiso).join(' o ')}</code> si lo necesitas.
        </Vacio>
      </div>
    );
  }
  return children;
}

function Inicio() {
  const { puede } = useSesion();
  if (puede('dashboard.ver')) return <Navigate to="/panorama" replace />;
  if (puede('reportes.ver_propios')) return <Navigate to="/mis-reportes" replace />;
  return <Navigate to="/admin/usuarios" replace />;
}

export default function AppRoutes() {
  const { estado } = useSesion();
  const ubicacion = useLocation();

  if (estado === 'cargando') {
    return <div className="grid min-h-screen place-items-center"><Loader2 className="h-6 w-6 animate-spin text-tinta-3" aria-label="Cargando" /></div>;
  }
  if (estado === 'anonimo') {
    return (
      <Routes>
        <Route path="/" element={<InicioPublicoView />} />
        <Route path="/ingresar" element={<LoginView />} />
        <Route path="/registro" element={<RegistroView />} />
        <Route path="/recuperar" element={<RecuperarView />} />
        <Route path="*" element={<Navigate to="/ingresar" replace state={{ desde: ubicacion.pathname }} />} />
      </Routes>
    );
  }
  // El enlace de recuperación o de invitación trae una sesión: primero se crea la contraseña.
  if (ubicacion.pathname === '/nueva-contrasena') return <NuevaContrasenaView />;
  if (estado === 'sin_conexion') return <SinConexionView />;
  if (estado === 'pendiente') return <CuentaPendienteView />;

  return (
    <Routes>
      <Route path="/ingresar" element={<Navigate to="/" replace />} />
      <Route path="/registro" element={<Navigate to="/" replace />} />
      <Route element={<Shell />}>
        <Route index element={<Inicio />} />
        <Route path="panorama" element={<Requiere permiso="dashboard.ver"><DashboardView /></Requiere>} />
        <Route path="mapa" element={<Requiere permiso="mapa.ver"><MapaView /></Requiere>} />
        <Route path="reportes" element={<Requiere permiso="reportes.ver_todos"><ReportesView /></Requiere>} />
        <Route path="reportes/:id" element={<Requiere permiso={['reportes.ver_todos', 'reportes.ver_propios']}><ReporteDetalleView /></Requiere>} />
        <Route path="recepcion" element={<Requiere permiso="reportes.ver_todos"><RecepcionView /></Requiere>} />
        <Route path="priorizacion" element={<Requiere permiso="priorizacion.ver"><PriorizacionView /></Requiere>} />
        <Route path="intervenciones" element={<Requiere permiso="intervenciones.ver"><IntervencionesView /></Requiere>} />
        <Route path="intervenciones/:id" element={<Requiere permiso="intervenciones.ver"><IntervencionDetalleView /></Requiere>} />
        <Route path="informes" element={<Requiere permiso="dashboard.ver"><InformesView /></Requiere>} />
        <Route path="mis-reportes" element={<Requiere permiso="reportes.ver_propios"><MisReportesView /></Requiere>} />
        <Route path="admin/usuarios" element={<Requiere permiso="usuarios.gestionar"><UsuariosView /></Requiere>} />
        <Route path="admin/roles" element={<Requiere permiso={['roles.gestionar', 'roles.crear_editar']}><RolesView /></Requiere>} />
        <Route path="admin/catalogos" element={<Requiere permiso="catalogos.gestionar"><CatalogosView /></Requiere>} />
        <Route path="admin/territorio" element={<Requiere permiso="territorio.gestionar"><TerritorioView /></Requiere>} />
        <Route path="admin/parametros" element={<Requiere permiso="parametros.gestionar"><ParametrosView /></Requiere>} />
        <Route path="admin/auditoria" element={<Requiere permiso="auditoria.ver"><AuditoriaView /></Requiere>} />
        <Route path="*" element={<div className="panel"><Vacio icono={MapPinOff} titulo="Esta página no existe" accion={<BotonEnlace to="/">Ir al inicio</BotonEnlace>}>Revisa la dirección o vuelve al inicio.</Vacio></div>} />
      </Route>
    </Routes>
  );
}
