import { useEffect, useId, useMemo, useState } from 'react';
import { ImageOff } from 'lucide-react';
import { modo } from '../config.js';
import { urlFotografia } from '../services/apiReal.js';
import { geometriaDano, semillaDe, LIENZO } from '../models/geometriaDano.js';

// "Fotografía" de prueba dibujada por código. En producción se reemplaza por <img src={url firmada de Storage}>.
// variante: 'reporte' | 'antes' | 'durante' | 'despues'
const puntos = (pts) => pts.map(([x, y]) => `${x.toFixed(1)},${y.toFixed(1)}`).join(' ');

/** Modo real: la foto viene del Storage del backend con una URL temporal (GET /api/fotografias/{id}). */
function FotoReal({ id, className = '', titulo }) {
  const [url, setUrl] = useState(null);
  const [fallo, setFallo] = useState(false);
  useEffect(() => {
    let vivo = true;
    setUrl(null);
    setFallo(false);
    urlFotografia(id).then((u) => { if (vivo) { if (u) setUrl(u); else setFallo(true); } }).catch(() => vivo && setFallo(true));
    return () => { vivo = false; };
  }, [id]);
  if (fallo) return <div className={`grid h-full w-full place-items-center bg-[#cfd3d1] text-xs text-tinta-3 ${className}`} title="No se pudo cargar la fotografía"><ImageOff className="h-5 w-5" aria-label="Sin foto" /></div>;
  if (!url) return <div className={`h-full w-full animate-pulse bg-[#cfd3d1] ${className}`} aria-hidden />;
  return <img src={url} alt={titulo || 'Fotografía del daño'} loading="lazy" className={`block h-full w-full object-cover ${className}`} onError={() => setFallo(true)} />;
}

export default function FotoDano(props) {
  if (modo.esReal && !props.imagen && props.id) return <FotoReal id={props.id} className={props.className} titulo={props.titulo} />;
  return <FotoPrueba {...props} />;
}

function FotoPrueba({ id, tipo = 'hueco', variante = 'reporte', segmentacion = null, className = '', titulo, imagen }) {
  const uid = useId().replace(/:/g, '');
  const g = useMemo(() => geometriaDano(tipo || 'otro', semillaDe(id || 'x')), [tipo, id]);
  const { W, H } = LIENZO;
  const gris = 92 + Math.round(g.tono * 22);
  const base = `rgb(${gris},${gris + 3},${gris + 6})`;
  const etiqueta = titulo || `Fotografía de prueba: ${String(tipo).replace(/_/g, ' ')}`;

  if (imagen) {
    return <img src={imagen} alt={etiqueta} className={`block h-full w-full object-cover ${className}`} />;
  }

  const lineaColor = g.linea?.amarilla ? '#e2b52a' : '#e9e9e2';
  return (
    <svg viewBox={`0 0 ${W} ${H}`} className={`block h-full w-full ${className}`} role="img" aria-label={etiqueta} preserveAspectRatio="xMidYMid slice">
      <defs>
        <filter id={`grano-${uid}`} x="0" y="0" width="100%" height="100%">
          <feTurbulence type="fractalNoise" baseFrequency="0.85" numOctaves="3" seed={semillaDe(id || 'x') % 97} />
          <feColorMatrix values="0 0 0 0 0  0 0 0 0 0  0 0 0 0 0  0 0 0 0.9 -0.28" />
        </filter>
        <filter id={`grano2-${uid}`} x="0" y="0" width="100%" height="100%">
          <feTurbulence type="fractalNoise" baseFrequency="0.035" numOctaves="2" seed={(semillaDe(id || 'x') % 53) + 3} />
          <feColorMatrix values="0 0 0 0 0  0 0 0 0 0  0 0 0 0 0  0 0 0 0.5 -0.1" />
        </filter>
        <radialGradient id={`luz-${uid}`} cx="0.35" cy="0.25" r="0.9">
          <stop offset="0" stopColor="#fff" stopOpacity="0.16" />
          <stop offset="1" stopColor="#000" stopOpacity="0.28" />
        </radialGradient>
        <radialGradient id={`hueco-${uid}`} cx="0.5" cy="0.45" r="0.6">
          <stop offset="0" stopColor="#141618" />
          <stop offset="0.75" stopColor="#2a2d30" />
          <stop offset="1" stopColor="#4a4e52" />
        </radialGradient>
        <radialGradient id={`hund-${uid}`} cx="0.5" cy="0.5" r="0.5">
          <stop offset="0" stopColor="#000" stopOpacity="0.42" />
          <stop offset="0.7" stopColor="#000" stopOpacity="0.18" />
          <stop offset="1" stopColor="#000" stopOpacity="0" />
        </radialGradient>
        <linearGradient id={`agua-${uid}`} x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stopColor="#8fa2ad" stopOpacity="0.75" />
          <stop offset="1" stopColor="#3d4b54" stopOpacity="0.85" />
        </linearGradient>
      </defs>

      <rect width={W} height={H} fill={base} />
      <rect width={W} height={H} filter={`url(#grano2-${uid})`} />

      {g.bordillo && (g.bordillo.lado === 'abajo'
        ? <g><rect x="0" y={H - g.bordillo.ancho} width={W} height={g.bordillo.ancho} fill="#b9b6ac" /><rect x="0" y={H - g.bordillo.ancho} width={W} height="5" fill="#d9d6cc" /></g>
        : <g><rect x="0" y="0" width={g.bordillo.ancho} height={H} fill="#b9b6ac" /><rect x={g.bordillo.ancho - 5} y="0" width="5" height={H} fill="#d9d6cc" /></g>)}

      {g.linea && (
        <g transform={`rotate(${g.linea.inclinacion} ${g.linea.x} ${H / 2})`} opacity="0.88">
          {g.linea.discontinua
            ? [-1, 0, 1, 2, 3].map((k) => <rect key={k} x={g.linea.x - 7} y={k * 90 - 20} width="14" height="56" fill={lineaColor} rx="1" />)
            : <rect x={g.linea.x - 7} y="-40" width="14" height={H + 80} fill={lineaColor} />}
        </g>
      )}

      {variante === 'despues' ? (
        <Reparado g={g} />
      ) : (
        <>
          <Dano g={g} uid={uid} />
          {variante === 'durante' && <Obra g={g} />}
        </>
      )}

      <rect width={W} height={H} filter={`url(#grano-${uid})`} />
      <rect width={W} height={H} fill={`url(#luz-${uid})`} />

      {segmentacion?.poligonos?.map((p, i) => (
        <polygon key={i} points={puntos(p.map(([x, y]) => [x * W, y * H]))} fill="rgba(242,179,0,0.16)" stroke="#f2b300" strokeWidth="2.5" strokeDasharray="8 5" strokeLinejoin="round" />
      ))}
    </svg>
  );
}

function Dano({ g, uid }) {
  switch (g.tipo) {
    case 'hueco':
      return (
        <g>
          <polygon points={puntos(g.contorno)} fill="#5e6165" stroke="#7d8084" strokeWidth="3" strokeLinejoin="round" />
          <polygon points={puntos(g.contorno)} fill={`url(#hueco-${uid})`} transform="translate(2 3)" />
          {g.charco && <polygon points={puntos(g.interior)} fill={`url(#agua-${uid})`} />}
          {g.puntos.map(([x, y, r], i) => <circle key={i} cx={x} cy={y} r={r} fill={i % 3 ? '#7b7e82' : '#3b3e41'} />)}
        </g>
      );
    case 'hundimiento':
      return (
        <g>
          <ellipse cx={g.centro[0]} cy={g.centro[1]} rx={g.rx} ry={g.ry} fill={`url(#hund-${uid})`} />
          {g.charco && <ellipse cx={g.centro[0]} cy={g.centro[1] + 4} rx={g.rx * 0.55} ry={g.ry * 0.45} fill={`url(#agua-${uid})`} opacity="0.85" />}
          <polygon points={puntos(g.contorno)} fill="none" stroke="#3a3d40" strokeOpacity="0.35" strokeWidth="1.5" />
        </g>
      );
    case 'desprendimiento':
      return (
        <g>
          <polygon points={puntos(g.contorno)} fill="#8c8a83" opacity="0.65" />
          {g.puntos.map(([x, y, r], i) => <circle key={i} cx={x} cy={y} r={r} fill={['#a7a49b', '#6f6c66', '#c2bfb5', '#55585b'][i % 4]} />)}
        </g>
      );
    case 'parche_deteriorado':
      return (
        <g>
          <polygon points={puntos(g.contorno)} fill="#45494d" />
          <polygon points={puntos(g.interior)} fill="#2a2d30" opacity="0.8" />
          {g.trazos.map((t, i) => <Grieta key={i} t={t} />)}
        </g>
      );
    case 'piel_de_cocodrilo':
      return (
        <g>
          <polygon points={puntos(g.contorno)} fill="#000" opacity="0.12" />
          {g.trazos.map((t, i) => <Grieta key={i} t={t} />)}
        </g>
      );
    default:
      return (
        <g>
          {g.contorno && g.tipo === 'otro' && <polygon points={puntos(g.contorno)} fill="#3a3d40" opacity="0.7" />}
          {g.trazos.map((t, i) => <Grieta key={i} t={t} />)}
        </g>
      );
  }
}

function Grieta({ t }) {
  return (
    <g fill="none" strokeLinecap="round" strokeLinejoin="round">
      <polyline points={puntos(t.pts)} stroke="#8d9094" strokeWidth={t.grosor + 2} opacity="0.55" />
      <polyline points={puntos(t.pts)} stroke="#17191b" strokeWidth={t.grosor} />
    </g>
  );
}

function caja(g) {
  const pts = g.segmento;
  const xs = pts.map((p) => p[0]), ys = pts.map((p) => p[1]);
  return { x: Math.max(Math.min(...xs) - 10, -5), y: Math.max(Math.min(...ys) - 10, -5), x1: Math.min(Math.max(...xs) + 10, 405), y1: Math.min(Math.max(...ys) + 10, 305) };
}

function Reparado({ g }) {
  const b = caja(g);
  return (
    <g>
      <rect x={b.x} y={b.y} width={b.x1 - b.x} height={b.y1 - b.y} fill="#2d3033" />
      <rect x={b.x} y={b.y} width={b.x1 - b.x} height={b.y1 - b.y} fill="none" stroke="#1b1d1f" strokeWidth="5" />
      <rect x={b.x + 3} y={b.y + 3} width={b.x1 - b.x - 6} height={b.y1 - b.y - 6} fill="none" stroke="#55595d" strokeWidth="1.2" opacity="0.7" />
    </g>
  );
}

function Obra({ g }) {
  const b = caja(g);
  const cono = (x, y) => (
    <g transform={`translate(${x} ${y})`}>
      <polygon points="0,-34 -13,8 13,8" fill="#f06a1e" />
      <polygon points="-6.5,-14 6.5,-14 8.8,-7 -8.8,-7" fill="#f4f4ee" />
      <rect x="-17" y="7" width="34" height="6" rx="1.5" fill="#2b2b2b" />
    </g>
  );
  return (
    <g>
      <rect x={b.x} y={b.y} width={b.x1 - b.x} height={b.y1 - b.y} fill="#6d6a64" opacity="0.85" />
      <rect x={b.x} y={b.y} width={b.x1 - b.x} height={b.y1 - b.y} fill="none" stroke="#e9e7df" strokeWidth="2" strokeDasharray="10 6" opacity="0.7" />
      {cono(Math.max(b.x - 20, 22), Math.max(b.y + 30, 40))}
      {cono(Math.min(b.x1 + 18, 378), Math.min(b.y1 - 4, 280))}
    </g>
  );
}
