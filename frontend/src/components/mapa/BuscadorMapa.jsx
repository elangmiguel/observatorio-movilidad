import { useEffect, useMemo, useRef, useState } from 'react';
import { useMap, Marker, Circle } from 'react-leaflet';
import L from 'leaflet';
import { Search, X, MapPin, Home, CircleDot, Loader2, WifiOff } from 'lucide-react';
import { buscarLugares, coincide } from '../../services/geocodificador.js';
import { distanciaM } from '../../data/util.js';
import { idCorto } from '../../models/formato.js';

const pin = L.divIcon({
  className: '',
  iconSize: [30, 40],
  iconAnchor: [15, 38],
  html: '<svg width="30" height="40" viewBox="0 0 30 40" aria-hidden="true"><path d="M15 39C15 39 28 24 28 14A13 13 0 0 0 2 14C2 24 15 39 15 39Z" fill="#1d5faf" stroke="#fff" stroke-width="2.5"/><circle cx="15" cy="14" r="5" fill="#fff"/></svg>',
});

/**
 * Buscador del mapa: barrios y reportes del observatorio (sin internet) y calles o lugares de
 * Girardot con Photon (con internet). Va dentro de <MapaBase> para mover el mapa al resultado.
 */
export default function BuscadorMapa({ barrios = [], puntos = [], alElegirBarrio, alElegirReporte }) {
  const map = useMap();
  const caja = useRef(null);
  const [q, setQ] = useState('');
  const [abierto, setAbierto] = useState(false);
  const [activo, setActivo] = useState(0);
  const [lugares, setLugares] = useState({ estado: 'quieto', lista: [] });
  const [marca, setMarca] = useState(null);

  // Que arrastrar o girar la rueda sobre el buscador no mueva el mapa
  useEffect(() => {
    if (!caja.current) return;
    L.DomEvent.disableClickPropagation(caja.current);
    L.DomEvent.disableScrollPropagation(caja.current);
  }, []);

  const texto = q.trim();
  const locales = useMemo(() => {
    if (texto.length < 2) return [];
    const bs = barrios.filter((b) => coincide(b.nombre, texto)).slice(0, 4).map((b) => ({ tipo: 'barrio', id: `b${b.id}`, titulo: b.nombre, detalle: 'Barrio', barrio: b }));
    const rs = puntos.filter(({ properties: p }) => coincide(p.id, texto) || coincide(p.via_sector, texto) || coincide(p.punto_referencia, texto)).slice(0, 4)
      .map(({ properties: p, geometry }) => ({ tipo: 'reporte', id: `r${p.id}`, titulo: `${p.tipo_deterioro || 'Daño'} ${idCorto(p.id)}`, detalle: [p.via_sector, p.barrio].filter(Boolean).join(', '), reporte: p, lat: geometry.coordinates[1], lon: geometry.coordinates[0] }));
    return [...bs, ...rs];
  }, [texto, barrios, puntos]);

  useEffect(() => {
    if (texto.length < 3) { setLugares({ estado: 'quieto', lista: [] }); return undefined; }
    const ctrl = new AbortController();
    setLugares((x) => ({ ...x, estado: 'buscando' }));
    const t = setTimeout(() => {
      buscarLugares(texto, { signal: ctrl.signal })
        .then((lista) => setLugares({ estado: 'listo', lista }))
        .catch((e) => { if (e.name !== 'AbortError') setLugares({ estado: 'sin_red', lista: [] }); });
    }, 350);
    return () => { clearTimeout(t); ctrl.abort(); };
  }, [texto]);

  const resultados = [...locales, ...lugares.lista];
  useEffect(() => setActivo(0), [texto, lugares.lista.length]);

  const elegir = (r) => {
    setAbierto(false);
    setQ(r.titulo);
    if (r.tipo === 'barrio') { setMarca(null); alElegirBarrio?.(r.barrio); return; }
    if (r.tipo === 'reporte') { setMarca(null); map.flyTo([r.lat, r.lon], 18, { duration: 0.6 }); alElegirReporte?.(r.reporte.id); return; }
    const cerca = puntos.filter(({ geometry: g }) => distanciaM(r.lat, r.lon, g.coordinates[1], g.coordinates[0]) <= 100).length;
    setMarca({ lat: r.lat, lon: r.lon, titulo: r.titulo, cerca });
    map.flyTo([r.lat, r.lon], 17, { duration: 0.6 });
  };

  const teclas = (e) => {
    if (e.key === 'ArrowDown') { e.preventDefault(); setAbierto(true); setActivo((i) => Math.min(i + 1, resultados.length - 1)); }
    else if (e.key === 'ArrowUp') { e.preventDefault(); setActivo((i) => Math.max(i - 1, 0)); }
    else if (e.key === 'Enter') { e.preventDefault(); if (resultados[activo]) elegir(resultados[activo]); }
    else if (e.key === 'Escape') setAbierto(false);
  };

  const Icono = { barrio: Home, reporte: CircleDot, lugar: MapPin };
  const mostrar = abierto && texto.length >= 2;

  return (
    <>
      <div ref={caja} className="absolute left-1/2 top-3 z-[700] w-[min(420px,calc(100%-120px))] -translate-x-1/2 max-md:left-auto max-md:right-3 max-md:w-[calc(100%-140px)] max-md:translate-x-0">
        <div className="relative">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-tinta-3" aria-hidden />
          <input
            role="combobox"
            aria-expanded={mostrar}
            aria-controls="buscador-mapa-lista"
            aria-label="Buscar calle, barrio o reporte en Girardot"
            className="control !rounded-panel !py-2 pl-9 pr-9 shadow-elevado"
            placeholder="Buscar calle, barrio o reporte"
            value={q}
            onChange={(e) => { setQ(e.target.value); setAbierto(true); }}
            onFocus={() => setAbierto(true)}
            onKeyDown={teclas}
          />
          {q && <button className="absolute right-2 top-1/2 -translate-y-1/2 rounded-full p-1 text-tinta-3 hover:bg-black/5" onClick={() => { setQ(''); setMarca(null); }} aria-label="Borrar búsqueda"><X className="h-4 w-4" /></button>}
        </div>
        {mostrar && (
          <ul id="buscador-mapa-lista" role="listbox" className="mt-1 max-h-80 overflow-y-auto rounded-panel border border-linea bg-superficie p-1 shadow-elevado">
            {resultados.map((r, i) => {
              const I = Icono[r.tipo];
              return (
                <li key={r.id} role="option" aria-selected={i === activo}>
                  <button className={`flex w-full items-start gap-2.5 rounded-control px-2.5 py-2 text-left ${i === activo ? 'bg-senal-suave' : 'hover:bg-black/5'}`} onMouseEnter={() => setActivo(i)} onClick={() => elegir(r)}>
                    <I className="mt-0.5 h-4 w-4 shrink-0 text-tinta-2" aria-hidden />
                    <span className="min-w-0"><span className="block truncate font-semibold">{r.titulo}</span><span className="block truncate text-sm text-tinta-2">{r.detalle}</span></span>
                  </button>
                </li>
              );
            })}
            {lugares.estado === 'buscando' && <li className="flex items-center gap-2 px-2.5 py-2 text-sm text-tinta-3"><Loader2 className="h-4 w-4 animate-spin" aria-hidden />Buscando calles y lugares de Girardot…</li>}
            {lugares.estado === 'sin_red' && <li className="flex items-center gap-2 px-2.5 py-2 text-sm text-tinta-3"><WifiOff className="h-4 w-4" aria-hidden />Sin conexión al buscador de calles: solo aparecen barrios y reportes.</li>}
            {lugares.estado === 'listo' && !resultados.length && <li className="px-2.5 py-2 text-sm text-tinta-2">No hay resultados para «{texto}» en Girardot.</li>}
            {lugares.estado === 'listo' && lugares.lista.length > 0 && <li className="px-2.5 pb-1 pt-1.5 text-xs text-tinta-3">Calles y lugares: © OpenStreetMap, búsqueda con Photon</li>}
          </ul>
        )}
      </div>
      {marca && (
        <>
          <Circle center={[marca.lat, marca.lon]} radius={100} pathOptions={{ color: '#1d5faf', weight: 1.5, dashArray: '4 4', fillOpacity: 0.06 }} interactive={false} />
          <Marker position={[marca.lat, marca.lon]} icon={pin} title={marca.titulo} />
          <div className="pointer-events-none absolute bottom-6 right-3 z-[650] rounded-panel border border-linea bg-superficie/95 px-3 py-2 text-sm shadow-elevado">
            <span className="font-semibold">{marca.titulo}</span>: <span className="num">{marca.cerca}</span> {marca.cerca === 1 ? 'reporte' : 'reportes'} a menos de 100 m
          </div>
        </>
      )}
    </>
  );
}
