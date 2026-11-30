import { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { CircleMarker, Marker, Tooltip } from 'react-leaflet';
import MarkerClusterGroup from 'react-leaflet-cluster';
import L from 'leaflet';
import { SlidersHorizontal, X, Layers, ImageOff, ExternalLink } from 'lucide-react';
import { useSesion } from '../controllers/useSesion.jsx';
import { useConsulta, useCatalogos } from '../controllers/useConsulta.js';
import { Campo, Selector, Severidad, EstadoReporte, EstadoIntervencion, Prioridad, Rombo, Boton, Dato } from '../components/ui/ui.jsx';
import MapaBase, { colorSev, nivelSeguro, nombreNivel, limitesDePuntos } from '../components/mapa/MapaBase.jsx';
import BuscadorMapa from '../components/mapa/BuscadorMapa.jsx';
import FotoDano from '../components/FotoDano.jsx';
import { fechaHora, idCorto, numero } from '../models/formato.js';

const ESTADOS = [
  { valor: '', texto: 'Todos los vigentes' },
  { valor: 'pendientes', texto: 'Pendientes de revisión' },
  { valor: 'sin_intervencion', texto: 'Aprobados sin intervención' },
  { valor: 'en_obra', texto: 'Con obra pendiente o en curso' },
  { valor: 'finalizada', texto: 'Ya reparados' },
];
const cumpleEstado = (p, e) => {
  if (!e) return true;
  if (e === 'pendientes') return ['recibido', 'en_revision'].includes(p.estado);
  if (e === 'sin_intervencion') return p.estado_atencion === 'sin_intervencion';
  if (e === 'en_obra') return ['pendiente', 'programada', 'en_ejecucion'].includes(p.estado_atencion);
  if (e === 'finalizada') return p.estado_atencion === 'finalizada';
  return true;
};

// Marcadores agrupados (leaflet.markercluster): punto por severidad y grupo con el número de daños.
const iconos = {};
const iconoPunto = (nivel) => (iconos[nivel ?? 'null'] ||= L.divIcon({ className: '', iconSize: [16, 16], iconAnchor: [8, 8], html: `<span style="display:block;width:16px;height:16px;border-radius:50%;background:${colorSev(nivel)};border:2px solid #fff;box-shadow:0 1px 3px rgba(0,0,0,.45)"></span>` }));
function iconoGrupo(grupo) {
  const hijos = grupo.getAllChildMarkers();
  const n = hijos.length;
  const max = Math.max(0, ...hijos.map((m) => m.options.nivel || 0));
  const tam = n < 10 ? 34 : n < 30 ? 42 : 50;
  return L.divIcon({ className: '', iconSize: [tam, tam], html: `<span class="grupo-mapa" style="width:${tam}px;height:${tam}px;box-shadow:0 0 0 4px ${colorSev(max || null)}">${n}</span>` });
}

// Huella corta de un texto (para la key de los grupos de marcadores)
const hashCorto = (t) => { let h = 0; for (let i = 0; i < t.length; i++) h = (h * 31 + t.charCodeAt(i)) | 0; return (h >>> 0).toString(36); };

export default function MapaView() {
  const { puede } = useSesion();
  const cat = useCatalogos();
  const [f, setF] = useState({ barrio_id: '', desde: '', hasta: '', estado: '', sev: { 3: true, 2: true, 1: true, null: true }, descartados: false, agrupar: false, grupos: false });
  const [sel, setSel] = useState(null);
  const [filtrosAbiertos, setFiltrosAbiertos] = useState(false);
  const set = (k, v) => setF((x) => ({ ...x, [k]: v }));
  const query = useMemo(() => ({ barrio_id: f.barrio_id || undefined, desde: f.desde || undefined, hasta: f.hasta || undefined, incluir_descartados: f.descartados ? 1 : undefined }), [f.barrio_id, f.desde, f.hasta, f.descartados]);
  const todos = useConsulta('mapa/reportes', {});
  const { datos, recargando } = useConsulta('mapa/reportes', query);
  const grupos = useConsulta('mapa/concentracion', {}, { activo: f.grupos });

  const puntos = (datos?.features || []).filter((x) => f.sev[nivelSeguro(x.properties.severidad_nivel) ?? 'null'] && cumpleEstado(x.properties, f.estado));
  // Cambia cuando cambia la severidad, el estado o la posición de algún punto: obliga a redibujar los grupos de marcadores
  const firmaPuntos = puntos.map((x) => `${x.properties.id}:${nivelSeguro(x.properties.severidad_nivel) ?? 0}:${x.properties.estado}`).join('|');
  const barrios = useMemo(() => (cat?.barrios || []).filter((b) => b.activo !== false).sort((a, b) => a.nombre.localeCompare(b.nombre, 'es')), [cat]);
  // Encuadre: toda la ciudad (todos los reportes) o el barrio elegido
  const limitesCiudad = useMemo(() => limitesDePuntos((todos.datos?.features || []).map((x) => [x.geometry.coordinates[1], x.geometry.coordinates[0]])), [todos.datos]);
  const limitesBarrio = useMemo(() => (f.barrio_id ? limitesDePuntos((datos?.features || []).map((x) => [x.geometry.coordinates[1], x.geometry.coordinates[0]])) : null), [f.barrio_id, datos]);
  const seleccionado = puntos.find((x) => x.properties.id === sel)?.properties || datos?.features.find((x) => x.properties.id === sel)?.properties;

  const panelFiltros = (
    <div className="space-y-4">
      <Campo etiqueta="Barrio">{(p) => <Selector {...p} valor={f.barrio_id} onCambio={(v) => set('barrio_id', v)} vacio="Todos" opciones={barrios.map((b) => ({ valor: String(b.id), texto: b.nombre }))} />}</Campo>
      <div className="grid grid-cols-2 gap-2">
        <Campo etiqueta="Desde">{(p) => <input {...p} type="date" className="control" value={f.desde} onChange={(e) => set('desde', e.target.value)} />}</Campo>
        <Campo etiqueta="Hasta">{(p) => <input {...p} type="date" className="control" value={f.hasta} onChange={(e) => set('hasta', e.target.value)} />}</Campo>
      </div>
      <fieldset>
        <legend className="etiqueta-campo">Severidad</legend>
        <div className="space-y-1.5">
          {[[3, 'Alta'], [2, 'Media'], [1, 'Baja'], ['null', 'Sin clasificar']].map(([n, t]) => (
            <label key={n} className="flex cursor-pointer items-center gap-2">
              <input type="checkbox" className="h-4 w-4 accent-[#1d5faf]" checked={f.sev[n]} onChange={(e) => set('sev', { ...f.sev, [n]: e.target.checked })} />
              <Rombo nivel={n === 'null' ? null : n} tam={16} />{t}
            </label>
          ))}
        </div>
      </fieldset>
      <Campo etiqueta="Estado">{(p) => <Selector {...p} valor={f.estado} onCambio={(v) => set('estado', v)} opciones={ESTADOS} />}</Campo>
      <label className="flex cursor-pointer items-start gap-2 text-sm">
        <input type="checkbox" className="mt-0.5 h-4 w-4 accent-[#1d5faf]" checked={f.descartados} onChange={(e) => set('descartados', e.target.checked)} />
        Incluir rechazados y duplicados
      </label>
      <fieldset className="border-t border-linea pt-4">
        <legend className="etiqueta-campo flex items-center gap-1.5"><Layers className="h-4 w-4" aria-hidden />Capas</legend>
        <label className="flex cursor-pointer items-center gap-2 text-sm"><input type="checkbox" className="h-4 w-4 accent-[#1d5faf]" checked={f.agrupar} onChange={(e) => set('agrupar', e.target.checked)} />Agrupar marcadores cercanos</label>
        <label className="mt-1.5 flex cursor-pointer items-center gap-2 text-sm"><input type="checkbox" className="h-4 w-4 accent-[#1d5faf]" checked={f.grupos} onChange={(e) => set('grupos', e.target.checked)} />Concentración de daños (30 m)</label>
      </fieldset>
    </div>
  );

  return (
    <div className="-mx-4 -my-5 flex h-[calc(100vh-56px)] lg:-mx-6 lg:-my-6">
      <aside className="hidden w-72 shrink-0 overflow-y-auto border-r border-linea bg-superficie p-4 md:block" aria-label="Filtros del mapa">
        <h1 className="mb-1 text-lg font-bold">Mapa de daños</h1>
        <p className="mb-4 text-sm text-tinta-2" role="status" aria-live="polite"><span className="num font-semibold text-tinta">{puntos.length}</span> reportes en el mapa{recargando && <span className="ml-2 text-tinta-3">Actualizando…</span>}</p>
        {panelFiltros}
      </aside>

      <div className="relative min-w-0 flex-1">
        <MapaBase className="h-full w-full" limites={limitesBarrio || limitesCiudad} zoom={14}>
          <BuscadorMapa barrios={barrios} puntos={datos?.features || []} alElegirBarrio={(b) => set('barrio_id', String(b.id))} alElegirReporte={setSel} />
          {f.grupos && grupos.datos?.features.map((g) => (
            <CircleMarker key={g.properties.grupo_id} center={[g.geometry.coordinates[1], g.geometry.coordinates[0]]} radius={12 + g.properties.total_reportes * 2.5} pathOptions={{ color: '#1e2328', weight: 1.5, fillColor: '#1e2328', fillOpacity: 0.72 }} interactive={false}>
              <Tooltip permanent direction="center" className="etiqueta-grupo">{g.properties.total_reportes}</Tooltip>
            </CircleMarker>
          ))}
          {f.agrupar && (
            <MarkerClusterGroup key={`g-${f.barrio_id}-${firmaPuntos.length}-${hashCorto(firmaPuntos)}`} chunkedLoading iconCreateFunction={iconoGrupo} maxClusterRadius={45} showCoverageOnHover={false}>
              {puntos.map(({ properties: p, geometry }) => (
                <Marker key={p.id} position={[geometry.coordinates[1], geometry.coordinates[0]]} title={`${p.tipo_deterioro || 'Por clasificar'}, ${p.barrio || ''} · severidad ${nombreNivel(p.severidad_nivel)}`} alt={`Reporte, severidad ${nombreNivel(p.severidad_nivel)}`} icon={iconoPunto(nivelSeguro(p.severidad_nivel))} nivel={nivelSeguro(p.severidad_nivel) || 0} eventHandlers={{ click: () => setSel(p.id) }} />
              ))}
            </MarkerClusterGroup>
          )}
          {!f.agrupar && puntos.map(({ properties: p, geometry }) => (
            <CircleMarker
              key={p.id}
              center={[geometry.coordinates[1], geometry.coordinates[0]]}
              radius={sel === p.id ? 10 : 7}
              pathOptions={{ color: sel === p.id ? '#1e2328' : '#ffffff', weight: sel === p.id ? 3 : 2, fillColor: colorSev(p.severidad_nivel), fillOpacity: ['rechazado', 'duplicado'].includes(p.estado) ? 0.45 : 1 }}
              eventHandlers={{ click: () => setSel(p.id) }}
            >
              <Tooltip direction="top" offset={[0, -6]} className="etiqueta-mapa">{p.tipo_deterioro || 'Por clasificar'}, {p.barrio} · severidad {nombreNivel(p.severidad_nivel)}</Tooltip>
            </CircleMarker>
          ))}
        </MapaBase>

        <button onClick={() => setFiltrosAbiertos(true)} className="absolute left-3 top-3 z-[500] inline-flex items-center gap-2 rounded-control border border-linea bg-superficie px-3 py-2 font-semibold shadow-elevado md:hidden">
          <SlidersHorizontal className="h-4 w-4" aria-hidden />Filtros <span className="num text-tinta-3">{puntos.length}</span>
        </button>

        <div className="pointer-events-none absolute bottom-6 left-3 z-[500] rounded-panel border border-linea bg-superficie/95 px-3 py-2 text-sm shadow-elevado" aria-label="Leyenda">
          <p className="mb-1 font-semibold">Severidad</p>
          <ul className="space-y-1">
            {[[3, 'Alta'], [2, 'Media'], [1, 'Baja'], [null, 'Sin clasificar']].map(([n, t]) => (
              <li key={t} className="flex items-center gap-2"><span className="h-3 w-3 rounded-full ring-2 ring-white" style={{ background: colorSev(n) }} aria-hidden />{t}</li>
            ))}
            {f.grupos && <li className="flex items-center gap-2"><span className="grid h-4 w-4 place-items-center rounded-full bg-tinta text-[9px] font-bold text-white" aria-hidden>3</span>Daños a menos de 30 m</li>}
          </ul>
        </div>

        {seleccionado && (
          <aside className="absolute inset-y-0 right-0 z-[600] flex w-full max-w-sm flex-col border-l border-linea bg-superficie shadow-elevado" aria-label="Detalle del reporte">
            <div className="relative aspect-[4/3] w-full shrink-0 bg-[#cfd3d1]">
              {seleccionado.foto ? <FotoDano id={seleccionado.foto.id} tipo={seleccionado.foto._demo_tipo} /> : (
                <div className="grid h-full place-items-center px-6 text-center text-sm text-tinta-2"><div><ImageOff className="mx-auto mb-2 h-6 w-6" aria-hidden />Tu rol no puede ver las fotografías de los reportes.</div></div>
              )}
              <button onClick={() => setSel(null)} className="absolute right-2 top-2 rounded-full bg-tinta/80 p-1.5 text-white hover:bg-tinta" aria-label="Cerrar detalle"><X className="h-4 w-4" /></button>
              {seleccionado.total_fotos > 1 && <span className="absolute bottom-2 left-2 rounded bg-tinta/80 px-1.5 py-0.5 text-xs font-semibold text-white">{seleccionado.total_fotos} fotos</span>}
            </div>
            <div className="flex-1 overflow-y-auto p-4">
              <div className="flex flex-wrap items-center gap-2"><EstadoReporte estado={seleccionado.estado} />{seleccionado.estado_atencion && <EstadoIntervencion estado={seleccionado.estado_atencion} />}</div>
              <h2 className="mt-3 text-lg font-bold">{seleccionado.tipo_deterioro || 'Tipo por clasificar'}</h2>
              <p className="text-tinta-2">{seleccionado.via_sector || 'Sin dirección escrita'}</p>
              <dl className="mt-4 grid grid-cols-2 gap-x-4 gap-y-3">
                <Dato etiqueta="Severidad"><Severidad severidad={seleccionado.severidad ? { nombre: seleccionado.severidad[0].toUpperCase() + seleccionado.severidad.slice(1), nivel: seleccionado.severidad_nivel } : null} fuente={seleccionado.fuente_severidad} /></Dato>
                <Dato etiqueta="Prioridad"><Prioridad prioridad={seleccionado.prioridad ? { nombre: seleccionado.prioridad, nivel: { Baja: 1, Media: 2, Alta: 3, Crítica: 4 }[seleccionado.prioridad] } : null} /></Dato>
                <Dato etiqueta="Barrio">{seleccionado.barrio || '—'}</Dato>
                <Dato etiqueta="Capturado">{fechaHora(seleccionado.capturado_en)}</Dato>
                <Dato etiqueta="Precisión GPS">{seleccionado.precision_gps_m != null ? `${numero(seleccionado.precision_gps_m, 0)} m` : 'Ubicación manual'}</Dato>
                {seleccionado.punto_referencia && <Dato etiqueta="Referencia" className="col-span-2">{seleccionado.punto_referencia}</Dato>}
                {seleccionado.intervencion && (
                  <Dato etiqueta="Intervención" className="col-span-2">
                    <Link to={`/intervenciones/${seleccionado.intervencion.id}`} className="font-semibold text-senal hover:underline">{seleccionado.intervencion.codigo}</Link> <span className="text-tinta-2">({String(seleccionado.intervencion.estado_nombre || '').toLowerCase()})</span>
                  </Dato>
                )}
              </dl>
            </div>
            {puede('reportes.ver_todos') && (
              <div className="border-t border-linea p-3">
                <Link to={`/reportes/${seleccionado.id}`} className="inline-flex w-full items-center justify-center gap-2 rounded-control bg-senal px-3.5 py-2 font-semibold text-white hover:bg-senal-oscura">
                  Abrir el reporte {idCorto(seleccionado.id)}<ExternalLink className="h-4 w-4" aria-hidden />
                </Link>
              </div>
            )}
          </aside>
        )}

        {filtrosAbiertos && (
          <div className="fixed inset-0 z-[1000] md:hidden">
            <div className="absolute inset-0 bg-black/40" onClick={() => setFiltrosAbiertos(false)} aria-hidden />
            <div className="absolute inset-x-0 bottom-0 max-h-[85vh] overflow-y-auto rounded-t-panel bg-superficie p-4">
              <div className="mb-3 flex items-center justify-between"><h2 className="text-lg font-bold">Filtros</h2><Boton variante="fantasma" tam="sm" icono={X} onClick={() => setFiltrosAbiertos(false)} aria-label="Cerrar filtros" /></div>
              {panelFiltros}
              <Boton variante="primario" className="mt-4 w-full" onClick={() => setFiltrosAbiertos(false)}>Ver {puntos.length} reportes</Boton>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
