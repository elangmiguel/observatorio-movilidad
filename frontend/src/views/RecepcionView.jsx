import { useState } from 'react';
import { Link } from 'react-router-dom';
import { RefreshCw } from 'lucide-react';
import { useConsulta } from '../controllers/useConsulta.js';
import { Encabezado, Pestanas, Chip, Paginacion, Cargando, ErrorCarga, Vacio } from '../components/ui/ui.jsx';
import { fechaHora, idCorto, entero } from '../models/formato.js';

const RESULTADO = { exitoso: ['ok', 'Registrado'], error: ['critico', 'Error'], duplicado: ['neutro', 'Ya existía'] };

// Bitácora de sincronizaciones: cada intento de envío desde la app móvil.
export default function RecepcionView() {
  const [resultado, setResultado] = useState('');
  const [pagina, setPagina] = useState(1);
  const { datos, error, cargando } = useConsulta('sincronizaciones', { resultado: resultado || undefined, page: pagina });
  const c = datos?.conteos || {};
  return (
    <div>
      <Encabezado titulo="Recepción desde la app" descripcion="Cada intento de envío de la app móvil queda registrado. Sirve para dar soporte cuando un ciudadano dice que su reporte no llegó." />
      {datos && (
        <dl className="panel mb-4 grid grid-cols-2 divide-linea sm:grid-cols-4 sm:divide-x">
          {[['Envíos registrados', c.exitoso], ['Envíos con error', c.error], ['Reintentos ignorados', c.duplicado], ['Celulares con la app 0.9.5', datos.version_antigua]].map(([e, v]) => (
            <div key={e} className="px-5 py-4"><dt className="text-sm text-tinta-2">{e}</dt><dd className="mt-1 text-xl font-bold">{entero(v || 0)}</dd></div>
          ))}
        </dl>
      )}
      <Pestanas etiqueta="Resultado" valor={resultado} onCambio={(v) => { setResultado(v); setPagina(1); }} opciones={[{ valor: '', texto: 'Todos' }, { valor: 'error', texto: 'Con error', cuenta: c.error }, { valor: 'duplicado', texto: 'Reintentos', cuenta: c.duplicado }, { valor: 'exitoso', texto: 'Registrados', cuenta: c.exitoso }]} />
      <div className="panel mt-4">
        {error ? <ErrorCarga error={error} /> : cargando ? <Cargando filas={8} /> : !datos.data.length ? <Vacio icono={RefreshCw} titulo="Sin intentos con este resultado" /> : (
          <>
            <div className="overflow-x-auto">
              <table className="tabla min-w-[980px]">
                <thead><tr><th>Intento</th><th>Resultado</th><th>Código en el celular</th><th>Reporte</th><th>Ciudadano</th><th>Celular</th><th>Detalle</th></tr></thead>
                <tbody>
                  {datos.data.map((s) => (
                    <tr key={s.id}>
                      <td className="whitespace-nowrap">{fechaHora(s.intentado_en)}<span className="block text-xs text-tinta-3">Intento {s.numero_intento}</span></td>
                      <td><Chip tono={RESULTADO[s.resultado][0]}>{RESULTADO[s.resultado][1]}</Chip></td>
                      <td className="num text-sm">{s.codigo_local}</td>
                      <td>{s.reporte_id ? <Link className="num font-semibold text-senal hover:underline" to={`/reportes/${s.reporte_id}`}>{idCorto(s.reporte_id)}</Link> : <span className="text-tinta-3">No se creó</span>}</td>
                      <td className="text-sm">{s.usuario || '—'}</td>
                      <td className="text-sm">{s.dispositivo?.modelo}<span className="block text-xs text-tinta-3">{s.dispositivo?.plataforma === 'ios' ? 'iOS' : 'Android'}, app {s.dispositivo?.version_app}</span></td>
                      <td className="max-w-[320px] text-sm">{s.codigo_error && <span className="num font-semibold">{s.codigo_error}</span>} <span className="text-tinta-2">{s.mensaje_error}</span></td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <Paginacion pagina={datos.current_page} ultima={datos.last_page} total={datos.total} alCambiar={setPagina} unidad="intentos" />
          </>
        )}
      </div>
    </div>
  );
}
