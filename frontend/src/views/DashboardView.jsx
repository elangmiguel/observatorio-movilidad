import { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { ArrowUpRight, Inbox, Map as MapIcon } from 'lucide-react';
import { CircleMarker, Tooltip } from 'react-leaflet';
import { useSesion } from '../controllers/useSesion.jsx';
import { useConsulta, useCatalogos } from '../controllers/useConsulta.js';
import { Encabezado, Selector, Cargando, ErrorCarga, BotonEnlace, Rombo, EstadoReporte, cx } from '../components/ui/ui.jsx';
import { Grafico, BarrasH, Columnas, BarraSegmentada, SEV, AZUL } from '../components/charts/graficos.jsx';
import MapaBase, { colorSev, limitesDePuntos } from '../components/mapa/MapaBase.jsx';
import FotoDano from '../components/FotoDano.jsx';
import { entero, haceCuanto, fecha } from '../models/formato.js';

const PERIODOS = [
  { valor: '30', texto: 'Últimos 30 días' },
  { valor: '90', texto: 'Últimos 90 días' },
  { valor: 'todo', texto: 'Desde el inicio' },
];
const COLOR_ATENCION = { sin_intervencion: AZUL[150], pendiente: AZUL[250], programada: AZUL[350], en_ejecucion: AZUL[450], finalizada: AZUL[650] };

export default function DashboardView() {
  const { puede } = useSesion();
  const [periodo, setPeriodo] = useState('90');
  const cat = useCatalogos();
  const [barrio, setBarrio] = useState('');
  const query = useMemo(() => {
    const q = {};
    if (periodo !== 'todo') q.desde = new Date(Date.now() - Number(periodo) * 86400000).toISOString();
    if (barrio) q.barrio_id = barrio;
    return q;
  }, [periodo, barrio]);
  const queryMapa = useMemo(() => ({ ...query, barrio_id: undefined }), [query]);
  const resumen = useConsulta('dashboard/resumen', query);
  const dist = useConsulta('dashboard/distribucion', queryMapa);
  const recientes = useConsulta('mapa/reportes', { ...query, incluir_descartados: 1 });

  if (resumen.error) return <ErrorCarga error={resumen.error} alReintentar={resumen.recargar} />;
  const r = resumen.datos;
  const d = dist.datos;
  const listaBarrios = (cat?.barrios || []).filter((b) => b.activo !== false).sort((a, b) => a.nombre.localeCompare(b.nombre, 'es'));
  const nombreBarrio = listaBarrios.find((b) => String(b.id) === barrio)?.nombre;
  // Daños sin cerrar: pendientes de revisión o aprobados cuya obra no ha terminado
  const abiertos = (recientes.datos?.features || []).filter(({ properties: p }) => ['recibido', 'en_revision'].includes(p.estado) || (p.estado === 'aprobado' && p.estado_atencion !== 'finalizada'));
  const limitesAbiertos = limitesDePuntos(abiertos.map((x) => [x.geometry.coordinates[1], x.geometry.coordinates[0]]));

  const sev = r ? [
    { clave: 'alta', etiqueta: 'Alta', valor: r.por_severidad.alta || 0, color: SEV.alta, icono: <Rombo nivel={3} tam={16} /> },
    { clave: 'media', etiqueta: 'Media', valor: r.por_severidad.media || 0, color: SEV.media, icono: <Rombo nivel={2} tam={16} /> },
    { clave: 'baja', etiqueta: 'Baja', valor: r.por_severidad.baja || 0, color: SEV.baja, icono: <Rombo nivel={1} tam={16} /> },
    { clave: 'sin', etiqueta: 'Sin clasificar', valor: r.por_severidad.sin_clasificar || 0, color: SEV.sin_clasificar, icono: <Rombo tam={16} /> },
  ] : [];
  const atencion = r ? r.estados_atencion.map(([clave, etiqueta]) => ({ clave, etiqueta, valor: r.por_estado_atencion[clave] || 0, color: COLOR_ATENCION[clave] })) : [];
  const aprobados = atencion.reduce((s, a) => s + a.valor, 0);
  const lista = recientes.datos?.features.map((f) => f.properties).sort((a, b) => Date.parse(b.capturado_en) - Date.parse(a.capturado_en)).slice(0, 6) || [];
  const barrios = (d?.por_barrio || []).slice(0, 8);

  return (
    <div>
      <Encabezado
        titulo="Panorama de la malla vial"
        descripcion={nombreBarrio ? `Mostrando el barrio ${nombreBarrio}.` : 'Reportes ciudadanos de Girardot, su revisión y la atención en obra.'}
        acciones={
          <>
            <div className="w-44"><Selector valor={periodo} onCambio={setPeriodo} opciones={PERIODOS} aria-label="Periodo" /></div>
            <div className="w-48">
              <Selector valor={barrio} onCambio={setBarrio} vacio="Todos los barrios" opciones={listaBarrios.map((b) => ({ valor: String(b.id), texto: b.nombre }))} aria-label="Barrio" />
            </div>
          </>
        }
      />

      <div className="grid grid-cols-1 gap-4 lg:grid-cols-12">
        <section className="panel flex flex-col lg:col-span-7" aria-label="Lo que requiere atención">
          {!r ? <Cargando filas={3} /> : (
            <>
              <div className="flex flex-1 flex-col justify-center px-6 py-6">
                <p className="text-[1.65rem] font-bold leading-tight sm:text-[2rem]">
                  <span className="num text-[3.25rem] font-extrabold leading-none tracking-tight sm:text-[4rem]">{entero(r.pendientes_revision)}</span>{' '}
                  {r.pendientes_revision === 1 ? 'reporte espera revisión' : 'reportes esperan revisión'}
                </p>
                <p className="mt-2 text-md text-tinta-2">
                  {r.pendiente_mas_antiguo ? <>El más antiguo llegó {haceCuanto(r.pendiente_mas_antiguo)}, el {fecha(r.pendiente_mas_antiguo)}.</> : 'La bandeja está al día.'}
                </p>
                {puede('reportes.ver_todos') && r.pendientes_revision > 0 && (
                  <div className="mt-5"><BotonEnlace to="/reportes?estado=recibido" variante="primario" icono={Inbox}>Abrir la bandeja</BotonEnlace></div>
                )}
              </div>
              <dl className="grid grid-cols-2 border-t border-linea sm:grid-cols-4">
                {[
                  ['Reportes en el periodo', r.total, null],
                  ['Aprobados sin intervención', r.por_estado_atencion.sin_intervencion || 0, puede('priorizacion.ver') ? '/priorizacion' : null],
                  ['Severidad alta sin atender', r.alta_sin_atender, puede('priorizacion.ver') ? '/priorizacion' : null],
                  ['Obras en ejecución', r.intervenciones_en_ejecucion, puede('intervenciones.ver') ? '/intervenciones' : null],
                ].map(([etq, v, a], i) => (
                  <div key={etq} className={cx('px-5 py-4', i % 2 && 'border-l border-linea', i >= 2 && 'border-t border-linea sm:border-t-0', i === 2 && 'sm:border-l')}>
                    <dt className="text-sm text-tinta-2">{etq}</dt>
                    <dd className="mt-1 flex items-center gap-1 text-xl font-bold">
                      {a ? <Link to={a} className="inline-flex items-center gap-1 hover:text-senal"><span>{entero(v)}</span><ArrowUpRight className="h-4 w-4 text-tinta-3" aria-hidden /></Link> : entero(v)}
                    </dd>
                  </div>
                ))}
              </dl>
            </>
          )}
        </section>

        <section className="panel flex flex-col overflow-hidden lg:col-span-5" aria-label="Dónde están los daños sin cerrar">
          <header className="flex items-start justify-between gap-3 px-4 pb-3 pt-4">
            <div>
              <h2 className="text-md font-bold">Dónde están los daños sin cerrar</h2>
              <p className="text-sm text-tinta-2">{recientes.datos ? <><span className="num font-semibold text-tinta">{entero(abiertos.length)}</span> pendientes de revisión o aprobados sin obra terminada.</> : 'Cargando…'}</p>
            </div>
            {puede('mapa.ver') && <BotonEnlace to="/mapa" tam="sm" variante="fantasma" icono={MapIcon}>Abrir el mapa</BotonEnlace>}
          </header>
          <div className="relative min-h-[260px] flex-1 border-t border-linea">
            <MapaBase className="absolute inset-0" limites={limitesAbiertos} zoom={13} rueda={false}>
              {abiertos.map(({ properties: p, geometry: g }) => (
                <CircleMarker key={p.id} center={[g.coordinates[1], g.coordinates[0]]} radius={5} pathOptions={{ color: '#fff', weight: 1.5, fillColor: colorSev(p.severidad_nivel), fillOpacity: 1 }}>
                  <Tooltip direction="top" offset={[0, -4]} className="etiqueta-mapa">{p.tipo_deterioro || 'Por clasificar'}{p.barrio ? `, ${p.barrio}` : ''}</Tooltip>
                </CircleMarker>
              ))}
            </MapaBase>
          </div>
        </section>

        <Grafico className="lg:col-span-4" titulo="Por severidad" descripcion="La validada por el responsable técnico; si aún no hay, la sugerida por IA." tabla={r && { columnas: ['Severidad', 'Reportes'], filas: sev.map((s) => [s.etiqueta, s.valor]) }}>
          {!r ? <Cargando /> : <BarrasH datos={sev} ancho={112} />}
        </Grafico>

        <Grafico className="lg:col-span-4" titulo="Atención de los aprobados" descripcion={r ? `${entero(aprobados)} reportes aprobados, según el estado de su obra.` : ''} tabla={r && { columnas: ['Estado', 'Reportes'], filas: atencion.map((a) => [a.etiqueta, a.valor]) }}>
          {!r ? <Cargando /> : (
            <>
              <BarraSegmentada partes={atencion} />
              <p className="mt-3 text-sm text-tinta-2">
                <span className="num font-semibold text-tinta">{entero(r.por_estado_atencion.sin_intervencion || 0)}</span> todavía no tienen intervención asignada.
              </p>
            </>
          )}
        </Grafico>

        <Grafico className="lg:col-span-4" titulo="Reportes recibidos por semana" descripcion="Toda la ciudad, últimas 12 semanas." tabla={d && { columnas: ['Semana hasta', 'Reportes'], filas: d.por_semana.map((s) => [fecha(s.hasta), s.total]) }}>
          {!d ? <Cargando /> : <Columnas datos={d.por_semana.map((s) => ({ ...s, valor: s.total }))} />}
        </Grafico>

        <Grafico className="lg:col-span-5" titulo="Barrios con más reportes" descripcion="Toda la ciudad, sin contar rechazados ni duplicados." tabla={d && { columnas: ['Barrio', 'Reportes'], filas: barrios.map((b) => [b.nombre, b.total]) }}>
          {!d ? <Cargando /> : <BarrasH datos={barrios.map((b) => ({ clave: b.barrio_id, etiqueta: b.nombre, valor: b.total }))} ancho={150} />}
        </Grafico>

        <section className="panel lg:col-span-7" aria-label="Reportes recientes">
          <header className="flex items-center justify-between px-4 pb-2 pt-4">
            <div>
              <h2 className="text-md font-bold">Reportes recientes</h2>
              <p className="text-sm text-tinta-2">Lo último que llegó desde la app.</p>
            </div>
            {puede('reportes.ver_todos') && <BotonEnlace to="/reportes" tam="sm" variante="fantasma">Ver todos</BotonEnlace>}
          </header>
          {!recientes.datos ? <Cargando /> : (
            <ul className="divide-y divide-linea">
              {lista.map((p) => {
                const contenido = (
                  <>
                    <div className="h-12 w-16 shrink-0 overflow-hidden rounded-[6px] bg-[#cfd3d1]">
                      {p.foto ? <FotoDano id={p.foto.id} tipo={p.foto._demo_tipo} /> : <div className="grid h-full place-items-center text-xs text-tinta-3">Sin foto</div>}
                    </div>
                    <div className="min-w-0 flex-1">
                      <p className="truncate font-semibold">{p.tipo_deterioro || 'Tipo por clasificar'}{p.via_sector ? <span className="font-normal text-tinta-2">, {p.via_sector}</span> : null}</p>
                      <p className="truncate text-sm text-tinta-2">{p.barrio ? `${p.barrio}. ` : ''}{haceCuanto(p.capturado_en)}</p>
                    </div>
                    <EstadoReporte estado={p.estado} />
                  </>
                );
                return (
                  <li key={p.id}>
                    {puede('reportes.ver_todos')
                      ? <Link to={`/reportes/${p.id}`} className="flex items-center gap-3 px-4 py-2.5 hover:bg-senal-suave/40">{contenido}</Link>
                      : <div className="flex items-center gap-3 px-4 py-2.5">{contenido}</div>}
                  </li>
                );
              })}
            </ul>
          )}
        </section>
      </div>
    </div>
  );
}
