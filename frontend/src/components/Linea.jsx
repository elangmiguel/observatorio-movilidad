import { cx } from './ui/ui.jsx';
import { fechaHora } from '../models/formato.js';

/** Línea de tiempo vertical: cada evento con su hora, quién lo hizo y un detalle. */
export default function Linea({ eventos }) {
  return (
    <ol className="relative ml-2 border-l-2 border-linea">
      {eventos.map((e, i) => (
        <li key={e.clave || i} className="relative pb-5 pl-5 last:pb-0">
          <span className={cx('absolute -left-[7px] top-1 h-3 w-3 rounded-full border-2 border-superficie', e.color || 'bg-tinta-3')} aria-hidden />
          <p className="text-sm text-tinta-3">{fechaHora(e.cuando)}</p>
          <p className="font-semibold">{e.titulo}</p>
          {e.detalle && <p className="text-sm text-tinta-2">{e.detalle}</p>}
        </li>
      ))}
    </ol>
  );
}
