import { useEffect, useMemo, useRef, useState } from 'react';
import { Table2, BarChart3 } from 'lucide-react';
import { cx } from '../ui/ui.jsx';
import { entero, diaMes } from '../../models/formato.js';

// Rampa secuencial azul (una sola tonalidad, claro -> oscuro), validada con el script de la guía de gráficos.
export const AZUL = { 150: '#b7d3f6', 250: '#86b6ef', 350: '#5598e7', 450: '#2a78d6', 550: '#1c5cab', 650: '#104281' };
export const SEV = { baja: '#e39a7f', media: '#c8553a', alta: '#86281a', sin_clasificar: '#c3c8c5' };
const tintaSobre = (hex) => {
  const [r, g, b] = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255);
  const l = 0.2126 * r + 0.7152 * g + 0.0722 * b;
  return l > 0.55 ? '#1e2328' : '#ffffff';
};

/** Contenedor de gráfico con vista de tabla (accesibilidad). */
export function Grafico({ titulo, descripcion, tabla, children, className, acciones }) {
  const [verTabla, setVerTabla] = useState(false);
  return (
    <section className={cx('panel p-4', className)} aria-label={titulo}>
      <header className="mb-3 flex items-start justify-between gap-2">
        <div>
          <h2 className="text-md font-bold">{titulo}</h2>
          {descripcion && <p className="text-sm text-tinta-2">{descripcion}</p>}
        </div>
        <div className="flex items-center gap-1">
          {acciones}
          {tabla && (
            <button onClick={() => setVerTabla((v) => !v)} className="rounded-control p-1.5 text-tinta-2 hover:bg-black/5" aria-pressed={verTabla} title={verTabla ? 'Ver gráfico' : 'Ver como tabla'}>
              {verTabla ? <BarChart3 className="h-4 w-4" aria-hidden /> : <Table2 className="h-4 w-4" aria-hidden />}
              <span className="sr-only">{verTabla ? 'Ver gráfico' : 'Ver como tabla'}</span>
            </button>
          )}
        </div>
      </header>
      {verTabla && tabla ? (
        <table className="tabla">
          <thead><tr>{tabla.columnas.map((c) => <th key={c}>{c}</th>)}</tr></thead>
          <tbody>{tabla.filas.map((f, i) => <tr key={i}>{f.map((v, j) => <td key={j} className={j ? 'num text-right' : ''}>{v}</td>)}</tr>)}</tbody>
        </table>
      ) : children}
    </section>
  );
}

/** Barras horizontales: una barra por categoría, valor en la punta. */
export function BarrasH({ datos, color = AZUL[450], max: maxFijo, ancho = 132, alSeleccionar, seleccion }) {
  const max = maxFijo || Math.max(1, ...datos.map((d) => d.valor));
  return (
    <ul className="space-y-2">
      {datos.map((d) => {
        const pct = (d.valor / max) * 100;
        const activo = seleccion === d.clave;
        const contenido = (
          <>
            <span className="flex shrink-0 items-center gap-1.5 truncate text-sm text-tinta-2" style={{ width: ancho }}>
              {d.icono}
              <span className="truncate">{d.etiqueta}</span>
            </span>
            <span className="relative flex h-[14px] flex-1 items-center">
              <span className="block h-full rounded-r-[4px]" style={{ width: `${Math.max(pct, d.valor ? 1.5 : 0)}%`, background: d.color || color, minWidth: d.valor ? 3 : 0 }} />
              <span className="num ml-2 text-sm font-semibold text-tinta">{entero(d.valor)}</span>
            </span>
          </>
        );
        return (
          <li key={d.clave || d.etiqueta} title={`${d.etiqueta}: ${entero(d.valor)}`}>
            {alSeleccionar ? (
              <button className={cx('flex w-full items-center gap-3 rounded-control px-1 py-0.5 text-left hover:bg-black/[.04]', activo && 'bg-senal-suave')} onClick={() => alSeleccionar(d.clave)} aria-pressed={activo}>
                {contenido}
              </button>
            ) : (
              <div className="flex items-center gap-3 px-1 py-0.5">{contenido}</div>
            )}
          </li>
        );
      })}
    </ul>
  );
}

/** Mide el ancho real del contenedor para dibujar el SVG a escala 1:1 (el texto no se encoge). */
function useAncho(inicial = 360) {
  const ref = useRef(null);
  const [ancho, setAncho] = useState(inicial);
  useEffect(() => {
    if (!ref.current) return;
    const ro = new ResizeObserver(([e]) => setAncho(Math.max(220, Math.round(e.contentRect.width))));
    ro.observe(ref.current);
    return () => ro.disconnect();
  }, []);
  return [ref, ancho];
}

/** Columnas por semana con eje y retícula tenue; etiqueta solo en la última y la máxima. */
export function Columnas({ datos, alto = 170 }) {
  const [hover, setHover] = useState(null);
  const [ref, W] = useAncho();
  const H = alto, pad = { t: 18, r: 8, b: 26, l: 30 };
  const max = Math.max(4, ...datos.map((d) => d.valor));
  const paso = Math.ceil(max / 4 / 5) * 5 || 1;
  const tope = paso * 4;
  const iw = W - pad.l - pad.r, ih = H - pad.t - pad.b;
  const bw = Math.min(24, iw / datos.length - 6);
  const x = (i) => pad.l + (iw / datos.length) * i + (iw / datos.length - bw) / 2;
  const y = (v) => pad.t + ih - (v / tope) * ih;
  const iMax = datos.reduce((m, d, i) => (d.valor > datos[m].valor ? i : m), 0);
  return (
    <div className="relative" ref={ref}>
      <svg viewBox={`0 0 ${W} ${H}`} width={W} height={H} className="block" role="img" aria-label={`Reportes recibidos; último periodo ${datos.at(-1)?.valor}`}>
        {[0, 1, 2, 3, 4].map((k) => (
          <g key={k}>
            <line x1={pad.l} x2={W - pad.r} y1={y(k * paso)} y2={y(k * paso)} stroke={k ? '#e1e4e2' : '#c3c8c5'} strokeWidth="1" />
            <text x={pad.l - 6} y={y(k * paso) + 4} textAnchor="end" className="num" fontSize="11" fill="#737c83">{k * paso}</text>
          </g>
        ))}
        {datos.map((d, i) => {
          const h = Math.max(0, y(0) - y(d.valor));
          const r = Math.min(4, h);
          const x0 = x(i), y0 = y(d.valor);
          const path = h ? `M${x0},${y(0)} V${y0 + r} Q${x0},${y0} ${x0 + r},${y0} H${x0 + bw - r} Q${x0 + bw},${y0} ${x0 + bw},${y0 + r} V${y(0)} Z` : '';
          const ultimo = i === datos.length - 1;
          return (
            <g key={i} onMouseEnter={() => setHover(i)} onMouseLeave={() => setHover(null)}>
              <rect x={x0 - 4} y={pad.t} width={bw + 8} height={ih} fill="transparent" />
              {path && <path d={path} fill={ultimo ? AZUL[550] : hover === i ? AZUL[450] : AZUL[350]} />}
              {(ultimo || i === iMax) && <text x={x0 + bw / 2} y={y0 - 5} textAnchor="middle" fontSize="11.5" fontWeight="700" fill="#1e2328" className="num">{d.valor}</text>}
              {d.etiqueta
                ? <text x={x0 + bw / 2} y={H - 8} textAnchor="middle" fontSize="11.5" fill="#737c83">{d.etiqueta}</text>
                : ((W < 420 ? i % 4 === 3 : i % 3 === 2) && i < datos.length - 2 || ultimo) && <text x={x0 + bw / 2} y={H - 8} textAnchor={ultimo ? 'end' : 'middle'} fontSize="11.5" fill="#737c83">{ultimo ? 'Esta semana' : diaMes(d.hasta)}</text>}
            </g>
          );
        })}
      </svg>
      {hover != null && (
        <div className="pointer-events-none absolute -translate-x-1/2 rounded-control bg-tinta px-2 py-1 text-xs text-white shadow-elevado" style={{ left: `${((x(hover) + bw / 2) / W) * 100}%`, top: 0 }}>
          <span className="num font-bold">{datos[hover].valor}</span> reportes, {datos[hover].etiqueta || `semana al ${diaMes(datos[hover].hasta)}`}
        </div>
      )}
    </div>
  );
}

/** Barra segmentada alta: un todo dividido en partes, con leyenda de nombres. */
export function BarraSegmentada({ partes }) {
  const total = partes.reduce((s, p) => s + p.valor, 0) || 1;
  return (
    <div>
      <div className="flex h-7 w-full gap-[2px]" role="img" aria-label={partes.map((p) => `${p.etiqueta}: ${p.valor}`).join(', ')}>
        {partes.filter((p) => p.valor > 0).map((p) => {
          const pct = (p.valor / total) * 100;
          return (
            <div key={p.clave} className="flex h-full items-center overflow-hidden rounded-[4px] px-1.5 text-xs font-bold" style={{ width: `${pct}%`, background: p.color, color: tintaSobre(p.color) }} title={`${p.etiqueta}: ${p.valor} (${Math.round(pct)} %)`}>
              {pct >= 9 && <span className="num">{p.valor}</span>}
            </div>
          );
        })}
      </div>
      <ul className="mt-3 flex flex-wrap gap-x-4 gap-y-1.5 text-sm text-tinta-2">
        {partes.map((p) => (
          <li key={p.clave} className="flex items-center gap-1.5">
            <span className="h-2.5 w-2.5 rounded-[2px]" style={{ background: p.color }} aria-hidden />
            {p.etiqueta}
          </li>
        ))}
      </ul>
    </div>
  );
}
