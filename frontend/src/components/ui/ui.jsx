import { createContext, useCallback, useContext, useEffect, useId, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  Inbox, ScanSearch, CheckCircle2, XCircle, Copy, Ban, Clock, CalendarClock, HardHat, CircleDashed, X, AlertTriangle, Info, Loader2, ChevronLeft, ChevronRight,
} from 'lucide-react';

const cx = (...c) => c.filter(Boolean).join(' ');
export { cx };

// ---------- Botones ----------
const VARIANTES = {
  primario: 'bg-senal text-white hover:bg-senal-oscura border border-senal',
  secundario: 'bg-superficie text-tinta border border-linea-fuerte hover:bg-[#f4f6f5]',
  fantasma: 'bg-transparent text-tinta-2 border border-transparent hover:bg-black/5',
  peligro: 'bg-superficie text-[#9e2424] border border-[#e9b4b4] hover:bg-[#fbe9e9]',
  exito: 'bg-[#0b7a0b] text-white border border-[#0b7a0b] hover:bg-[#096409]',
};
export function Boton({ variante = 'secundario', tam = 'md', icono: Icono, cargando, className, children, ...props }) {
  return (
    <button
      type="button"
      {...props}
      disabled={props.disabled || cargando}
      className={cx(
        'inline-flex items-center justify-center gap-2 rounded-control font-semibold transition-colors disabled:opacity-55 disabled:cursor-not-allowed whitespace-nowrap',
        tam === 'sm' ? 'px-2.5 py-1 text-sm' : 'px-3.5 py-2 text-base',
        VARIANTES[variante],
        className,
      )}
    >
      {cargando ? <Loader2 className="h-4 w-4 animate-spin" aria-hidden /> : Icono ? <Icono className="h-4 w-4" aria-hidden /> : null}
      {children}
    </button>
  );
}
export function BotonEnlace({ to, variante = 'secundario', icono: Icono, className, children, tam = 'md' }) {
  return (
    <Link to={to} className={cx('inline-flex items-center justify-center gap-2 rounded-control font-semibold transition-colors whitespace-nowrap', tam === 'sm' ? 'px-2.5 py-1 text-sm' : 'px-3.5 py-2 text-base', VARIANTES[variante], className)}>
      {Icono && <Icono className="h-4 w-4" aria-hidden />}
      {children}
    </Link>
  );
}

// ---------- Chips de estado (icono + texto, nunca solo color) ----------
const TONOS = {
  info: 'bg-senal-suave text-senal-oscura border-senal-borde',
  aviso: 'bg-[#fff4d6] text-[#6b4800] border-[#efd38a]',
  ok: 'bg-[#e3f4e3] text-[#0b5d0b] border-[#b7e0b7]',
  critico: 'bg-[#fbe4e4] text-[#9e2424] border-[#f1bdbd]',
  neutro: 'bg-[#eef0f1] text-tinta-2 border-linea',
};
export function Chip({ tono = 'neutro', icono: Icono, children, className, title }) {
  return (
    <span title={title} className={cx('inline-flex items-center gap-1 rounded-full border px-2 py-0.5 text-xs font-semibold whitespace-nowrap', TONOS[tono], className)}>
      {Icono && <Icono className="h-3.5 w-3.5 shrink-0" aria-hidden />}
      {children}
    </span>
  );
}

const ESTADO_REPORTE = {
  recibido: ['info', Inbox, 'Recibido'],
  en_revision: ['aviso', ScanSearch, 'En revisión'],
  aprobado: ['ok', CheckCircle2, 'Aprobado'],
  rechazado: ['critico', XCircle, 'Rechazado'],
  duplicado: ['neutro', Copy, 'Duplicado'],
  cancelado: ['neutro', Ban, 'Cancelado'],
};
export function EstadoReporte({ estado, cancelado }) {
  const [tono, icono, texto] = ESTADO_REPORTE[cancelado ? 'cancelado' : estado] || ESTADO_REPORTE.recibido;
  return <Chip tono={tono} icono={icono}>{texto}</Chip>;
}

const ESTADO_INTERVENCION = {
  sin_intervencion: ['critico', CircleDashed, 'Sin intervención'],
  pendiente: ['neutro', Clock, 'Pendiente'],
  programada: ['info', CalendarClock, 'Programada'],
  en_ejecucion: ['aviso', HardHat, 'En ejecución'],
  finalizada: ['ok', CheckCircle2, 'Finalizada'],
  cancelada: ['neutro', Ban, 'Cancelada'],
};
export function EstadoIntervencion({ estado }) {
  if (!estado) return <span className="text-tinta-3">—</span>;
  const [tono, icono, texto] = ESTADO_INTERVENCION[estado];
  return <Chip tono={tono} icono={icono}>{texto}</Chip>;
}
export const NOMBRE_ESTADO_INTERVENCION = Object.fromEntries(Object.entries(ESTADO_INTERVENCION).map(([k, v]) => [k, v[2]]));
export const ICONO_ESTADO_INTERVENCION = Object.fromEntries(Object.entries(ESTADO_INTERVENCION).map(([k, v]) => [k, v[1]]));

// ---------- Severidad: rombo de señal preventiva con su nivel ----------
const SEV_FONDO = { 1: 'bg-sev-1 text-tinta', 2: 'bg-sev-2 text-white', 3: 'bg-sev-3 text-white' };
export function Rombo({ nivel, tam = 18 }) {
  return (
    <span className="relative inline-grid shrink-0 place-items-center" style={{ width: tam, height: tam }} aria-hidden>
      <span className={cx('absolute rotate-45 rounded-[3px]', nivel ? SEV_FONDO[nivel] : 'border-[1.5px] border-dashed border-tinta-3 bg-superficie')} style={{ inset: tam * 0.15 }} />
      <span className={cx('relative font-extrabold leading-none', nivel ? (nivel === 1 ? 'text-tinta' : 'text-white') : 'text-tinta-3')} style={{ fontSize: tam * 0.52, marginTop: 1 }}>
        {nivel || '–'}
      </span>
    </span>
  );
}
export function Severidad({ severidad, fuente, tam = 18, soloRombo }) {
  if (!severidad) return <span className="inline-flex items-center gap-1.5 text-tinta-3"><Rombo tam={tam} />{!soloRombo && 'Sin clasificar'}</span>;
  return (
    <span className="inline-flex items-center gap-1.5" title={`Severidad ${severidad.nombre.toLowerCase()}${fuente === 'ia' ? ' (sugerida por IA)' : ''}`}>
      <Rombo nivel={severidad.nivel} tam={tam} />
      {!soloRombo && <span>{severidad.nombre}</span>}
      {fuente === 'ia' && !soloRombo && <span className="rounded bg-[#eef0f1] px-1 text-[11px] font-semibold text-tinta-2">IA</span>}
    </span>
  );
}

// ---------- Prioridad: barras como las del nivel de una señal ----------
export function Prioridad({ prioridad }) {
  if (!prioridad) return <span className="text-tinta-3">Sin prioridad</span>;
  return (
    <span className="inline-flex items-center gap-1.5" title={`Prioridad ${prioridad.nombre.toLowerCase()}`}>
      <span className="flex items-end gap-[2px]" aria-hidden>
        {[1, 2, 3, 4].map((n) => (
          <span key={n} className={cx('w-[4px] rounded-[1px]', n <= prioridad.nivel ? (prioridad.nivel === 4 ? 'bg-[#9e2424]' : 'bg-tinta') : 'bg-linea-fuerte')} style={{ height: 4 + n * 3 }} />
        ))}
      </span>
      <span className={cx(prioridad.nivel === 4 && 'font-semibold text-[#9e2424]')}>{prioridad.nombre}</span>
    </span>
  );
}

// ---------- Formularios ----------
export function Campo({ etiqueta, ayuda, error, children, className, opcional }) {
  const id = useId();
  const hijo = typeof children === 'function' ? children({ id, 'aria-invalid': error ? 'true' : undefined, 'aria-describedby': error || ayuda ? `${id}-d` : undefined }) : children;
  return (
    <div className={className}>
      {etiqueta && (
        <label htmlFor={id} className="etiqueta-campo">
          {etiqueta} {opcional && <span className="font-normal text-tinta-3">(opcional)</span>}
        </label>
      )}
      {hijo}
      {(error || ayuda) && (
        <p id={`${id}-d`} className={cx('mt-1 text-sm', error ? 'text-[#9e2424]' : 'text-tinta-3')}>
          {error || ayuda}
        </p>
      )}
    </div>
  );
}

export function Selector({ valor, onCambio, opciones, vacio, ...props }) {
  return (
    <select className="control" value={valor ?? ''} onChange={(e) => onCambio(e.target.value)} {...props}>
      {vacio !== undefined && <option value="">{vacio}</option>}
      {opciones.map((o) => (
        <option key={o.valor} value={o.valor}>{o.texto}</option>
      ))}
    </select>
  );
}

// ---------- Estados de carga, vacío y aviso ----------
export function Esqueleto({ className }) {
  return <div className={cx('animate-pulse rounded-control bg-[#e2e5e4]', className)} />;
}
export function Cargando({ filas = 4 }) {
  return (
    <div className="space-y-3 p-4" aria-busy="true" aria-label="Cargando">
      {Array.from({ length: filas }, (_, i) => <Esqueleto key={i} className="h-10" />)}
    </div>
  );
}
export function Vacio({ icono: Icono = Info, titulo, children, accion }) {
  return (
    <div className="flex flex-col items-center px-6 py-12 text-center">
      <Icono className="mb-3 h-8 w-8 text-tinta-3" aria-hidden />
      <p className="text-md font-semibold">{titulo}</p>
      {children && <p className="mt-1 max-w-md text-tinta-2">{children}</p>}
      {accion && <div className="mt-4">{accion}</div>}
    </div>
  );
}
export function Aviso({ tono = 'info', titulo, children, className, icono }) {
  const Icono = icono || (tono === 'critico' || tono === 'aviso' ? AlertTriangle : Info);
  return (
    <div role={tono === 'critico' ? 'alert' : 'status'} className={cx('flex gap-3 rounded-panel border px-4 py-3', TONOS[tono], className)}>
      <Icono className="mt-0.5 h-4 w-4 shrink-0" aria-hidden />
      <div className="text-sm">
        {titulo && <p className="font-semibold">{titulo}</p>}
        {children && <div className={cx(titulo && 'mt-0.5', 'font-normal')}>{children}</div>}
      </div>
    </div>
  );
}
export function ErrorCarga({ error, alReintentar }) {
  return (
    <Aviso tono="critico" titulo={error?.estado === 403 ? 'No tienes acceso a esta información' : 'No se pudo cargar la información'} className="m-4">
      {error?.message}
      {alReintentar && error?.estado !== 403 && (
        <button className="ml-2 font-semibold underline" onClick={alReintentar}>Intentar de nuevo</button>
      )}
    </Aviso>
  );
}

// ---------- Encabezado de página ----------
export function Encabezado({ titulo, descripcion, acciones, volver }) {
  return (
    <div className="mb-5 flex flex-wrap items-end justify-between gap-3">
      <div className="min-w-0">
        {volver && (
          <Link to={volver.to} className="mb-1 inline-flex items-center gap-1 text-sm font-semibold text-senal hover:underline">
            <ChevronLeft className="h-4 w-4" aria-hidden />{volver.texto}
          </Link>
        )}
        <h1 className="text-xl font-bold">{titulo}</h1>
        {descripcion && <p className="mt-1 max-w-3xl text-tinta-2">{descripcion}</p>}
      </div>
      {acciones && <div className="flex flex-wrap items-center gap-2">{acciones}</div>}
    </div>
  );
}

// ---------- Pestañas ----------
export function Pestanas({ opciones, valor, onCambio, etiqueta }) {
  return (
    <div role="tablist" aria-label={etiqueta} className="flex gap-1 overflow-x-auto border-b border-linea">
      {opciones.map((o) => (
        <button
          key={o.valor}
          role="tab"
          aria-selected={valor === o.valor}
          onClick={() => onCambio(o.valor)}
          className={cx(
            '-mb-px flex items-center gap-2 whitespace-nowrap border-b-2 px-3 py-2 text-base font-semibold transition-colors',
            valor === o.valor ? 'border-senal text-tinta' : 'border-transparent text-tinta-2 hover:text-tinta',
          )}
        >
          {o.texto}
          {o.cuenta != null && (
            <span className={cx('num rounded-full px-1.5 text-xs', valor === o.valor ? 'bg-senal text-white' : 'bg-[#e4e7e6] text-tinta-2')}>{o.cuenta}</span>
          )}
        </button>
      ))}
    </div>
  );
}

export function Paginacion({ pagina, ultima, total, alCambiar, unidad = 'reportes' }) {
  if (!total) return null;
  return (
    <div className="flex items-center justify-between gap-3 border-t border-linea px-4 py-2.5 text-sm text-tinta-2">
      <span className="num">{total} {unidad}</span>
      <div className="flex items-center gap-2">
        <Boton tam="sm" variante="fantasma" icono={ChevronLeft} disabled={pagina <= 1} onClick={() => alCambiar(pagina - 1)} aria-label="Página anterior" />
        <span className="num">Página {pagina} de {ultima}</span>
        <Boton tam="sm" variante="fantasma" icono={ChevronRight} disabled={pagina >= ultima} onClick={() => alCambiar(pagina + 1)} aria-label="Página siguiente" />
      </div>
    </div>
  );
}

// ---------- Panel lateral (formularios) ----------
export function PanelLateral({ abierto, alCerrar, titulo, descripcion, children, pie, ancho = 'max-w-lg' }) {
  const ref = useRef(null);
  useEffect(() => {
    if (!abierto) return;
    const previo = document.activeElement;
    // El foco va al primer campo editable (no al botón Cerrar, que va primero en el DOM: un espacio ahí cerraba el panel).
    const t = setTimeout(() => (ref.current?.querySelector('input:not([disabled]):not([type="hidden"]), select:not([disabled]), textarea:not([disabled])') || ref.current?.querySelector('button'))?.focus(), 30);
    const tecla = (e) => e.key === 'Escape' && alCerrar();
    document.addEventListener('keydown', tecla);
    return () => { clearTimeout(t); document.removeEventListener('keydown', tecla); previo?.focus?.(); };
  }, [abierto, alCerrar]);
  if (!abierto) return null;
  return (
    <div className="fixed inset-0 z-[1000] flex justify-end">
      <div className="absolute inset-0 bg-[#1e2328]/40" onClick={alCerrar} aria-hidden />
      <section ref={ref} role="dialog" aria-modal="true" aria-label={titulo} className={cx('relative flex h-full w-full flex-col bg-superficie shadow-elevado', ancho)}>
        <header className="flex items-start justify-between gap-3 border-b border-linea px-5 py-4">
          <div>
            <h2 className="text-lg font-bold">{titulo}</h2>
            {descripcion && <p className="mt-0.5 text-sm text-tinta-2">{descripcion}</p>}
          </div>
          <Boton variante="fantasma" tam="sm" icono={X} onClick={alCerrar} aria-label="Cerrar" />
        </header>
        <div className="flex-1 overflow-y-auto px-5 py-4">{children}</div>
        {pie && <footer className="flex flex-wrap justify-end gap-2 border-t border-linea px-5 py-3">{pie}</footer>}
      </section>
    </div>
  );
}

// ---------- Notificaciones ----------
const ContextoAvisos = createContext(() => {});
export function ProveedorAvisos({ children }) {
  const [lista, setLista] = useState([]);
  const avisar = useCallback((texto, tono = 'ok') => {
    const id = Math.random();
    setLista((l) => [...l, { id, texto, tono }]);
    setTimeout(() => setLista((l) => l.filter((x) => x.id !== id)), 4200);
  }, []);
  return (
    <ContextoAvisos.Provider value={avisar}>
      {children}
      <div aria-live="polite" className="pointer-events-none fixed bottom-4 left-1/2 z-[1100] flex -translate-x-1/2 flex-col items-center gap-2">
        {lista.map((a) => (
          <div key={a.id} className={cx('pointer-events-auto flex items-center gap-2 rounded-control px-4 py-2.5 text-sm font-semibold text-white shadow-elevado', a.tono === 'error' ? 'bg-[#9e2424]' : 'bg-tinta')}>
            {a.tono === 'error' ? <AlertTriangle className="h-4 w-4" aria-hidden /> : <CheckCircle2 className="h-4 w-4 text-[#7fd67f]" aria-hidden />}
            {a.texto}
          </div>
        ))}
      </div>
    </ContextoAvisos.Provider>
  );
}
export const useAvisos = () => useContext(ContextoAvisos);

// ---------- Otros ----------
export function Iniciales({ nombre, tam = 32 }) {
  const ini = (nombre || '?').split(/\s+/).filter(Boolean).slice(0, 2).map((p) => p[0]).join('').toUpperCase();
  return (
    <span className="inline-grid shrink-0 place-items-center rounded-full bg-[#dfe6ee] font-bold text-senal-oscura" style={{ width: tam, height: tam, fontSize: tam * 0.38 }} aria-hidden>
      {ini}
    </span>
  );
}

export function Medidor({ valor, umbral, etiqueta }) {
  const pct = Math.round((valor || 0) * 100);
  const bajo = umbral != null && valor < umbral;
  return (
    <div>
      <div className="mb-1 flex items-baseline justify-between text-sm">
        <span className="text-tinta-2">{etiqueta}</span>
        <span className="num font-semibold">{pct} %</span>
      </div>
      <div className="relative h-2 rounded-full bg-senal-suave" role="meter" aria-valuenow={pct} aria-valuemin={0} aria-valuemax={100} aria-label={etiqueta}>
        <div className={cx('h-2 rounded-full', bajo ? 'bg-[#c98500]' : 'bg-senal')} style={{ width: `${pct}%` }} />
        {umbral != null && <div className="absolute -top-1 h-4 w-[2px] bg-tinta" style={{ left: `${umbral * 100}%` }} title={`Umbral ${Math.round(umbral * 100)} %`} />}
      </div>
      {bajo && <p className="mt-1 text-xs text-[#6b4800]">Por debajo del umbral de {Math.round(umbral * 100)} %: exige revisión humana.</p>}
    </div>
  );
}

export function Dato({ etiqueta, children, className }) {
  return (
    <div className={className}>
      <dt className="text-sm text-tinta-3">{etiqueta}</dt>
      <dd className="mt-0.5 text-base">{children ?? <span className="text-tinta-3">—</span>}</dd>
    </div>
  );
}
