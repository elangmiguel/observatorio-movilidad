import { BrowserRouter } from 'react-router-dom';
import { ProveedorSesion } from './controllers/useSesion.jsx';
import { ProveedorAvisos } from './components/ui/ui.jsx';
import AppRoutes from './routes/AppRoutes.jsx';

// BrowserRouter: Nginx administra las rutas
export default function App({ retorno = null }) {
  return (
    <BrowserRouter>
      <ProveedorAvisos>
        <ProveedorSesion retorno={retorno}>
          <AppRoutes />
        </ProveedorSesion>
      </ProveedorAvisos>
    </BrowserRouter>
  );
}

/*
// HashRouter: las rutas viven después de "#", así el sitio funciona abierto como archivo (sin servidor).
export default function App({ retorno = null }) {
  return (
    <HashRouter>
      <ProveedorAvisos>
        <ProveedorSesion retorno={retorno}>
          <AppRoutes />
        </ProveedorSesion>
      </ProveedorAvisos>
    </HashRouter>
  );
}
*/
