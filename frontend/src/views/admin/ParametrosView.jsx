import { useState } from 'react';
import { Save } from 'lucide-react';
import { useConsulta, useAccion } from '../../controllers/useConsulta.js';
import { Encabezado, Boton, Chip, Cargando, ErrorCarga, Aviso, useAvisos } from '../../components/ui/ui.jsx';
import { modo } from '../../config.js';
import { validarParametro } from '../../models/reglas.js';
import { fechaHora } from '../../models/formato.js';

function Fila({ p }) {
  const avisar = useAvisos();
  const { ejecutar, enviando } = useAccion();
  const [valor, setValor] = useState(p.valor);
  const error = validarParametro(p.tipo_dato, valor);
  const cambio = valor !== p.valor;
  const porDefinir = /por definir/i.test(p.descripcion || '');
  return (
    <li className="grid gap-3 px-4 py-4 md:grid-cols-[1fr_260px] md:items-start">
      <div>
        <p className="num font-bold">{p.codigo}</p>
        <p className="mt-0.5 text-tinta-2">{p.descripcion}</p>
        <p className="mt-1 text-sm text-tinta-3">{p.actualizado_por ? `Cambiado por ${p.actualizado_por}, ${fechaHora(p.actualizado_en)}` : 'Valor inicial'}{porDefinir && <span className="ml-2"><Chip tono="aviso">Valor de prueba</Chip></span>}</p>
      </div>
      <div>
        <div className="flex items-center gap-2">
          <input className="control num" value={valor} onChange={(e) => setValor(e.target.value)} aria-label={`Valor de ${p.codigo}`} aria-invalid={error ? 'true' : undefined} />
          {p.unidad && <span className="text-tinta-2">{p.unidad}</span>}
          <Boton variante="primario" tam="sm" icono={Save} disabled={!cambio || !!error} cargando={enviando} onClick={async () => { await ejecutar((a) => a.put(`parametros/${p.id}`, { valor: valor.trim() })); avisar(`${p.codigo} actualizado`); }} aria-label="Guardar" />
        </div>
        {error ? <p className="mt-1 text-sm text-[#9e2424]">{error}</p> : <p className="mt-1 text-sm text-tinta-3">Tipo: {p.tipo_dato}</p>}
      </div>
    </li>
  );
}

export default function ParametrosView() {
  const { datos, error, cargando } = useConsulta('parametros');
  return (
    <div className="max-w-4xl">
      <Encabezado titulo="Parámetros del sistema" descripcion="Umbrales que usan la API, el mapa y los procesos automáticos. Cada cambio queda en la auditoría." />
      {modo.esReal && <Aviso tono="aviso" className="mb-4" titulo="Solo en este navegador">El backend todavía no tiene la tabla parametros_sistema ni sus rutas. Estos valores se guardan aquí y los usa esta página (umbral de la IA, distancia GPS-EXIF, radio de agrupación), pero no cambian nada en el servidor.</Aviso>}
      {error ? <ErrorCarga error={error} /> : cargando ? <Cargando /> : (
        <ul className="panel divide-y divide-linea">{datos.map((p) => <Fila key={`${p.id}-${p.valor}`} p={p} />)}</ul>
      )}
    </div>
  );
}
