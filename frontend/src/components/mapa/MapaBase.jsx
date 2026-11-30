import { useEffect } from 'react';
import { MapContainer, TileLayer, useMap } from 'react-leaflet';
import { CENTRO_GIRARDOT } from '../../data/territorio.js';

// Mapa base en React (react-leaflet). Las teselas requieren internet.
// Por defecto usa OpenStreetMap (sin API key). Para cambiar de proveedor define en .env:
//   VITE_TILE_URL=https://.../{z}/{x}/{y}.png   y   VITE_TILE_ATTRIBUTION=...
const TILE_URL = import.meta.env.VITE_TILE_URL || 'https://tile.openstreetmap.org/{z}/{x}/{y}.png';
const TILE_ATTRIBUTION = import.meta.env.VITE_TILE_ATTRIBUTION
  || '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>';
const TILE_SUBDOMINIOS = import.meta.env.VITE_TILE_SUBDOMINIOS || 'abc';
export const COLOR_SEV = { 1: '#e39a7f', 2: '#c8553a', 3: '#86281a', null: '#9aa3aa' };
/** Nivel 1, 2 o 3 (los demás valores se acotan; lo que no sea número queda como sin clasificar). */
export const nivelSeguro = (n) => { const v = Number(n); return Number.isFinite(v) && v > 0 ? Math.min(3, Math.round(v)) : null; };
export const colorSev = (n) => COLOR_SEV[nivelSeguro(n)];
export const nombreNivel = (n) => ({ 1: 'baja', 2: 'media', 3: 'alta' }[nivelSeguro(n)] ?? 'sin clasificar');

function Encuadre({ limites, centro, zoom }) {
  const map = useMap();
  useEffect(() => {
    if (limites) map.flyToBounds(limites, { padding: [30, 30], duration: 0.6, maxZoom: 16 });
    else if (centro) map.setView(centro, zoom ?? map.getZoom());
  }, [map, JSON.stringify(limites), centro?.[0], centro?.[1]]); // eslint-disable-line react-hooks/exhaustive-deps
  return null;
}

function Redimensionar() {
  const map = useMap();
  useEffect(() => {
    const ro = new ResizeObserver(() => map.invalidateSize());
    ro.observe(map.getContainer());
    return () => ro.disconnect();
  }, [map]);
  return null;
}

/** Caja [[latMin, lonMin], [latMax, lonMax]] que encierra los puntos [lat, lon]; null si no hay puntos. */
export function limitesDePuntos(puntos) {
  const ps = puntos.filter((p) => Number.isFinite(p[0]) && Number.isFinite(p[1]) && (p[0] !== 0 || p[1] !== 0));
  if (!ps.length) return null;
  const lats = ps.map((p) => p[0]), lons = ps.map((p) => p[1]);
  const caja = [[Math.min(...lats), Math.min(...lons)], [Math.max(...lats), Math.max(...lons)]];
  if (caja[0][0] === caja[1][0] && caja[0][1] === caja[1][1]) return [[caja[0][0] - 0.002, caja[0][1] - 0.002], [caja[1][0] + 0.002, caja[1][1] + 0.002]];
  return caja;
}

export default function MapaBase({ limites, centro, zoom = 14, children, className = '', interactivo = true, rueda = interactivo }) {
  return (
    <MapContainer
      center={centro || CENTRO_GIRARDOT}
      zoom={zoom}
      className={className}
      scrollWheelZoom={rueda}
      dragging={interactivo}
      zoomControl={interactivo}
      doubleClickZoom={interactivo}
      attributionControl
    >
      <TileLayer
        url={TILE_URL}
        attribution={TILE_ATTRIBUTION}
        subdomains={TILE_SUBDOMINIOS}
        maxZoom={19}
      />
      <Encuadre limites={limites} centro={limites ? null : centro} zoom={zoom} />
      <Redimensionar />
      {children}
    </MapContainer>
  );
}
