import { useEffect, useMemo, useState } from 'react';
import { CircleMarker } from 'react-leaflet';
import { Loader2, WifiOff } from 'lucide-react';
import MapaBase, { colorSev, nombreNivel, limitesDePuntos } from './MapaBase.jsx';
import BuscadorMapa from './BuscadorMapa.jsx';

// Mapa público de daños. Usa GET /api/publico/mapa, que solo devuelve { lat, lon, severidad } aproximados:
// sin ids, fotos, fechas ni datos de quien reportó.
const API_BASE = import.meta.env.VITE_API_URL ?? '';
const URL_MAPA = `${API_BASE}/api/publico/mapa`;
const NIVELES = [3, 2, 1, null];

function usePuntosPublicos() {
  const [estado, setEstado] = useState({ cargando: true, error: false, puntos: [] });

  useEffect(() => {
    const control = new AbortController();
    // fetch directo (sin el cliente de la app) para no enviar credenciales ni disparar redirecciones por 401.
    fetch(URL_MAPA, { signal: control.signal, credentials: 'omit', headers: { Accept: 'application/json' } })
      .then((r) => {
        if (!r.ok) throw new Error(`HTTP ${r.status}`);
        return r.json();
      })
      .then((d) => setEstado({ cargando: false, error: false, puntos: Array.isArray(d.puntos) ? d.puntos : [] }))
      .catch((e) => {
        if (e.name !== 'AbortError') setEstado({ cargando: false, error: true, puntos: [] });
      });
    return () => control.abort();
  }, []);

  return estado;
}

export default function GeovisorPublico({ className = 'h-[340px] w-full sm:h-[430px]' }) {
  const { cargando, error, puntos } = usePuntosPublicos();

  const limites = useMemo(() => limitesDePuntos(puntos.map((p) => [p.lat, p.lon])), [puntos]);

  // Forma que espera BuscadorMapa para contar reportes a menos de 100 m de la calle buscada.
  // Los textos van vacíos a propósito: en la landing el buscador solo ofrece calles y lugares.
  const puntosBuscador = useMemo(
    () => puntos.map((p) => ({
      properties: { id: '', via_sector: '', punto_referencia: '', barrio: '', tipo_deterioro: '' },
      geometry: { coordinates: [p.lon, p.lat] },
    })),
    [puntos],
  );

  const conteo = useMemo(() => {
    const c = new Map(NIVELES.map((n) => [n, 0]));
    puntos.forEach((p) => {
      const n = [1, 2, 3].includes(p.severidad) ? p.severidad : null;
      c.set(n, c.get(n) + 1);
    });
    return c;
  }, [puntos]);

  return (
    <div>
      <div className="relative isolate">
        {/* La rueda del ratón no hace zoom: en una página larga secuestraría el desplazamiento. */}
        <MapaBase className={className} limites={limites} rueda={false}>
          {puntos.map((p, i) => (
            <CircleMarker
              key={i}
              center={[p.lat, p.lon]}
              radius={6}
              interactive={false}
              pathOptions={{ color: '#ffffff', weight: 1.5, fillColor: colorSev(p.severidad), fillOpacity: 0.9 }}
            />
          ))}
          <BuscadorMapa puntos={puntosBuscador} />
        </MapaBase>

        {(cargando || error || (!puntos.length)) && (
          <div className="pointer-events-none absolute bottom-6 left-3 z-[650] flex items-center gap-2 rounded-panel border border-linea bg-superficie/95 px-3 py-2 text-sm shadow-elevado" role={error ? 'alert' : 'status'}>
            {cargando && <><Loader2 className="h-4 w-4 animate-spin" aria-hidden />Cargando daños reportados…</>}
            {error && <><WifiOff className="h-4 w-4" aria-hidden />No se pudieron cargar los daños. El mapa y la búsqueda siguen disponibles.</>}
            {!cargando && !error && !puntos.length && 'Todavía no hay daños para mostrar.'}
          </div>
        )}
      </div>

      <ul className="flex flex-wrap items-center gap-x-5 gap-y-1 px-5 py-3 text-sm text-tinta-2" aria-label="Severidad de los daños">
        {NIVELES.map((n) => (
          <li key={String(n)} className="flex items-center gap-2">
            <span className="h-3 w-3 rounded-full border border-white shadow-[0_0_0_1px_#d9dddb]" style={{ background: colorSev(n) }} aria-hidden />
            <span className="capitalize">{nombreNivel(n)}</span>
            <span className="num text-tinta-3">({conteo.get(n)})</span>
          </li>
        ))}
      </ul>
    </div>
  );
}

