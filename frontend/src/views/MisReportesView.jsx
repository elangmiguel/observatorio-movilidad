import { Smartphone, Check, X, Copy, Ban, Images } from 'lucide-react';
import { CircleMarker, Tooltip } from 'react-leaflet';
import MapaBase, { limitesDePuntos } from '../components/mapa/MapaBase.jsx';
import { useConsulta } from '../controllers/useConsulta.js';
import { Encabezado, Aviso, Cargando, ErrorCarga, Vacio, cx } from '../components/ui/ui.jsx';
import FotoDano from '../components/FotoDano.jsx';
import { fecha, haceCuanto, idCorto } from '../models/formato.js';

const PASOS = ['Recibido', 'En revisión', 'Aprobado', 'En obra', 'Reparado'];
const COLOR_PASO = ['#9aa3aa', '#5598e7', '#1c5cab', '#104281', '#0b7a0b'];

/** Mapa de los reportes propios (por privacidad, el ciudadano solo ve los suyos). */
function MapaPropios({ lista }) {
  const con = lista.filter((c) => Number(c.latitud) && Number(c.longitud));
  if (!con.length) return null;
  const ir = (id) => document.getElementById(`reporte-${id}`)?.scrollIntoView({ behavior: 'smooth', block: 'center' });
  return (
    <section className="panel mb-4 overflow-hidden" aria-label="Mapa de mis reportes">
      <header className="flex flex-wrap items-center justify-between gap-2 px-4 py-3">
        <h2 className="text-md font-bold">Dónde reportaste</h2>
        <ul className="flex flex-wrap gap-x-3 gap-y-1 text-xs text-tinta-2">
          {PASOS.map((p, i) => <li key={p} className="flex items-center gap-1.5"><span className="h-2.5 w-2.5 rounded-full" style={{ background: COLOR_PASO[i] }} aria-hidden />{p}</li>)}
        </ul>
      </header>
      <div className="relative h-64 border-t border-linea">
        <MapaBase className="absolute inset-0" limites={limitesDePuntos(con.map((c) => [Number(c.latitud), Number(c.longitud)]))} zoom={15} rueda={false}>
          {con.map((c) => {
            const paso = pasoActual(c);
            return (
              <CircleMarker key={c.id} center={[Number(c.latitud), Number(c.longitud)]} radius={7} eventHandlers={{ click: () => ir(c.id) }}
                pathOptions={{ color: '#fff', weight: 2, fillColor: paso < 0 ? '#c3c8c5' : COLOR_PASO[paso], fillOpacity: 1 }}>
                <Tooltip direction="top" offset={[0, -6]} className="etiqueta-mapa">{c.tipo_deterioro?.nombre || 'Daño'}: {paso < 0 ? textoFinal(c) : PASOS[paso].toLowerCase()}</Tooltip>
              </CircleMarker>
            );
          })}
        </MapaBase>
      </div>
    </section>
  );
}

/** Reportes que ya no avanzan por los pasos: cancelado por el ciudadano, rechazado o duplicado. */
function textoFinal(c) {
  if (c.cancelado_en || c.estado === 'cancelado') return 'cancelado';
  return { rechazado: 'no se aprobó', duplicado: 'duplicado' }[c.estado] || 'sin avance';
}

function pasoActual(c) {
  if (c.cancelado_en || c.estado === 'cancelado') return -1;
  if (c.estado === 'recibido') return 0;
  if (c.estado === 'en_revision') return 1;
  if (c.estado === 'aprobado') {
    if (c.estado_atencion === 'finalizada') return 4;
    if (['programada', 'en_ejecucion', 'pendiente'].includes(c.estado_atencion)) return 3;
    return 2;
  }
  return -1;
}

function Progreso({ c }) {
  const final = { rechazado: ['No se aprobó', X, 'bg-[#9e2424]'], duplicado: ['Ya estaba reportado', Copy, 'bg-tinta-2'], cancelado: ['Cancelaste este reporte', Ban, 'bg-tinta-3'] }[c.cancelado_en ? 'cancelado' : c.estado];
  if (final) {
    const [texto, Icono, color] = final;
    const fin = c.historial.at(-1);
    return (
      <div className="flex items-start gap-2 rounded-control bg-[#f4f5f5] p-3 text-sm">
        <span className={cx('grid h-5 w-5 shrink-0 place-items-center rounded-full text-white', color)}><Icono className="h-3 w-3" aria-hidden /></span>
        <div>
          <p className="font-semibold">{texto}</p>
          <p className="text-tinta-2">{{ rechazado: c.validacion?.motivo_rechazo, duplicado: 'Otro ciudadano reportó el mismo daño antes; ese reporte sigue su curso.', cancelado: c.cancelado_en && `Se canceló el ${fecha(c.cancelado_en)} y ya no se revisa.` }[c.cancelado_en ? 'cancelado' : c.estado]} {fin && !c.cancelado_en && `(${fecha(fin.cambiado_en)})`}</p>
        </div>
      </div>
    );
  }
  const actual = pasoActual(c);
  if (actual < 0) return null;
  const cuando = (i) => ({ 0: c.historial.find((h) => h.estado_nuevo === 'recibido'), 1: c.historial.find((h) => h.estado_nuevo === 'en_revision'), 2: c.historial.find((h) => h.estado_nuevo === 'aprobado') }[i]?.cambiado_en);
  return (
    <ol className="grid grid-cols-5 gap-1" aria-label={`Estado: ${PASOS[actual]}`}>
      {PASOS.map((p, i) => (
        <li key={p} className="min-w-0">
          <span className={cx('block h-1.5 rounded-full', i <= actual ? (i === 4 ? 'bg-estado-ok' : 'bg-senal') : 'bg-linea')} />
          <span className={cx('mt-1.5 flex items-center gap-1 truncate text-xs', i <= actual ? 'font-semibold text-tinta' : 'text-tinta-3')}>
            {i < actual && <Check className="h-3 w-3 shrink-0" aria-hidden />}{p}
          </span>
          {cuando(i) && i <= actual && <span className="block truncate text-[11px] text-tinta-3">{fecha(cuando(i))}</span>}
        </li>
      ))}
    </ol>
  );
}

export default function MisReportesView() {
  const { datos, error, cargando } = useConsulta('reportes/mis-reportes');
  return (
    <div className="mx-auto max-w-4xl">
      <Encabezado titulo="Mis reportes" descripcion="Los daños que reportaste desde la app y en qué va cada uno." />
      <Aviso tono="info" icono={Smartphone} className="mb-4" titulo="Para reportar un daño nuevo, usa la app móvil">La app toma la foto y la ubicación en el sitio. Desde esta página solo puedes seguir tus reportes.</Aviso>
      {error ? <ErrorCarga error={error} /> : cargando ? <Cargando /> : !datos.data.length ? (
        <div className="panel"><Vacio icono={Smartphone} titulo="Aún no has enviado reportes">Cuando envíes tu primer reporte desde la app, lo verás aquí.</Vacio></div>
      ) : (
        <>
        <MapaPropios lista={datos.data} />
        <ul className="space-y-3">
          {datos.data.map((c) => (
            <li key={c.id} id={`reporte-${c.id}`} className="panel flex flex-col gap-4 p-4 sm:flex-row">
              <div className="relative aspect-[4/3] w-full shrink-0 overflow-hidden rounded-control bg-[#cfd3d1] sm:w-44">
                {c.foto && <FotoDano id={c.foto.id} tipo={c.foto._demo_tipo} />}
                {c.total_fotos > 1 && <span className="absolute bottom-2 right-2 inline-flex items-center gap-1 rounded bg-tinta/80 px-1.5 py-0.5 text-xs font-semibold text-white"><Images className="h-3.5 w-3.5" aria-hidden />{c.total_fotos}</span>}
              </div>
              <div className="min-w-0 flex-1">
                <div className="flex flex-wrap items-baseline justify-between gap-2">
                  <h2 className="text-md font-bold">{c.tipo_deterioro?.nombre || 'Daño en la vía'}</h2>
                  <span className="num text-sm text-tinta-3">{idCorto(c.id)}</span>
                </div>
                <p className="text-tinta-2">{[c.via_sector, c.barrio].filter(Boolean).join(', ')}</p>
                <p className="mb-3 text-sm text-tinta-3">Lo enviaste {haceCuanto(c.recibido_en)}, el {fecha(c.capturado_en)}</p>
                <Progreso c={c} />
              </div>
            </li>
          ))}
        </ul>
        </>
      )}
    </div>
  );
}
