import { Hourglass } from 'lucide-react';
import { useNavigate } from 'react-router-dom';
import { useSesion } from '../controllers/useSesion.jsx';
import { Boton } from '../components/ui/ui.jsx';

// La API responde 403 a una cuenta registrada que aún no aprueba un administrador.
export default function CuentaPendienteView() {
  const { cerrar } = useSesion();
  const navegar = useNavigate();
  return (
    <div className="grid min-h-screen place-items-center px-4">
      <div className="panel max-w-md p-8 text-center">
        <Hourglass className="mx-auto h-9 w-9 text-[#c98500]" aria-hidden />
        <h1 className="mt-4 text-xl font-bold">Tu cuenta espera aprobación</h1>
        <p className="mt-2 text-tinta-2">
          Tu correo ya está confirmado. Un administrador del observatorio debe aprobar la cuenta antes de que puedas entrar. Mientras tanto puedes reportar daños desde la app móvil.
        </p>
        <Boton className="mt-6" onClick={async () => { await cerrar(); navegar('/ingresar'); }}>Volver al inicio de sesión</Boton>
      </div>
    </div>
  );
}
