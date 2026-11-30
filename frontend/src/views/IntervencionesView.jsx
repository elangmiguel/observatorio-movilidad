import { useEffect, useMemo, useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { Plus, Columns3, List, AlertTriangle, Camera, MapPin, HardHat } from 'lucide-react';
import { modo } from '../config.js';
import { useSesion } from '../controllers/useSesion.jsx';
import { useConsulta, useAccion, useCatalogos, useCambiosSinGuardar } from '../controllers/useConsulta.js';
import {
  Encabezado, Boton, Campo, Selector, PanelLateral, EstadoIntervencion, Prioridad, Severidad, Cargando, ErrorCarga, Vacio, Aviso, Chip, useAvisos, cx, ICONO_ESTADO_INTERVENCION,
} from '../components/ui/ui.jsx';
import FotoDano from '../components/FotoDano.jsx';
import { fecha, pesos, idCorto } from '../models/formato.js';

const COLUMNAS = [['pendiente', 'Pendientes'], ['programada', 'Programadas'], ['en_ejecucion', 'En ejecución'], ['finalizada', 'Finalizadas'], ['cancelada', 'Canceladas']];
const TIPO_SUGERIDO = { hueco: 'bacheo', grieta_longitudinal: 'sellado_fisuras', grieta_transversal: 'sellado_fisuras', piel_de_cocodrilo: 'fresado_y_reposicion', hundimiento: 'parcheo_profundo', desprendimiento: 'bacheo', parche_deteriorado: 'fresado_y_reposicion' };

function Tarjeta({ it }) {
  const barrios = [...new Set(it.reportes.map((r) => r.barrio))];
  const fechas = it.estado === 'finalizada' ? `Terminó el ${fecha(it.fecha_fin_real)}` : it.estado === 'en_ejecucion' ? `Empezó el ${fecha(it.fecha_inicio_real)}, fin previsto ${fecha(it.fecha_programada_fin)}` : it.fecha_programada_inicio ? `Del ${fecha(it.fecha_programada_inicio)} al ${fecha(it.fecha_programada_fin)}` : 'Sin fechas';
  return (
    <Link to={`/intervenciones/${it.id}`} className="block rounded-panel border border-linea bg-superficie p-3 hover:border-senal">
      <div className="flex flex-wrap items-center justify-between gap-x-2 gap-y-1">
        <p className="num whitespace-nowrap font-bold">{it.codigo}</p>
        {it.retrasada && <Chip tono="critico" icono={AlertTriangle}>Retrasada</Chip>}
      </div>
      <p className="mt-0.5 font-semibold">{it.tipo.nombre}</p>
      <p className="text-sm text-tinta-2">{it.reportes.length} {it.reportes.length === 1 ? 'reporte' : 'reportes'} en {barrios.join(', ')}</p>
      <p className="mt-2 text-sm text-tinta-2">{fechas}</p>
      <div className="mt-2 flex items-center justify-between gap-2 text-sm">
        <Prioridad prioridad={it.prioridad_max} />
        {it.evidencias > 0 && <span className="inline-flex items-center gap-1 text-tinta-3"><Camera className="h-3.5 w-3.5" aria-hidden />{it.evidencias}</span>}
      </div>
      {it.responsable && <p className="mt-2 truncate border-t border-linea pt-2 text-xs text-tinta-3">A cargo: {it.responsable}</p>}
    </Link>
  );
}

export function PanelNuevaIntervencion({ abierto, alCerrar, preseleccion = [] }) {
  const cat = useCatalogos();
  const avisar = useAvisos();
  const navegar = useNavigate();
  const { ejecutar, enviando, errorGeneral, erroresCampo } = useAccion(['reportes', 'tipo_intervencion_id', 'fecha_programada_fin']);
  const disponibles = useConsulta('priorizaciones', undefined, { activo: abierto });
  const responsables = useConsulta('responsables', undefined, { activo: abierto });
  const [f, setF] = useState({ reportes: preseleccion, tipo_intervencion_id: '', descripcion: '', fecha_programada_inicio: '', fecha_programada_fin: '', responsable_usuario_id: '', ejecutor: '', costo_estimado: '' });
  const set = (k, v) => setF((x) => ({ ...x, [k]: v }));
  const lista = (disponibles.datos?.data || []).filter((c) => !c.intervencion || c.intervencion.estado === 'cancelada' || f.reportes.includes(c.id));
  // también se pueden incluir aprobados sin prioridad si llegaron preseleccionados
  useEffect(() => {
    if (!cat || f.tipo_intervencion_id) return;
    const primero = lista.find((c) => f.reportes.includes(c.id));
    const sup = primero?.validacion?.tipo_superficie_id && cat.tipos_superficie.find((t) => t.id === primero.validacion.tipo_superficie_id)?.codigo;
    const codigo = sup === 'concreto_rigido' ? 'reposicion_losa' : sup === 'adoquin' ? 'nivelacion_adoquin' : TIPO_SUGERIDO[primero?.tipo_deterioro?.codigo];
    if (codigo) set('tipo_intervencion_id', String(cat.tipos_intervencion.find((t) => t.codigo === codigo).id));
  }, [cat, lista.length]); // eslint-disable-line react-hooks/exhaustive-deps

  useCambiosSinGuardar(f);
  const guardar = async () => {
    const it = await ejecutar((api) => api.post('intervenciones', { ...f, tipo_intervencion_id: Number(f.tipo_intervencion_id) || null }));
    avisar(`Intervención ${it.codigo} registrada`);
    alCerrar();
    navegar(`/intervenciones/${it.id}`);
  };
  const alternar = (id) => set('reportes', f.reportes.includes(id) ? f.reportes.filter((x) => x !== id) : [...f.reportes, id]);

  return (
    <PanelLateral abierto={abierto} alCerrar={alCerrar} ancho="max-w-2xl" titulo="Nueva intervención" descripcion="Agrupa uno o varios daños que se reparan en la misma obra."
      pie={<><Boton onClick={alCerrar}>Cancelar</Boton><Boton variante="primario" onClick={guardar} cargando={enviando}>Registrar intervención</Boton></>}>
      {!cat || !disponibles.datos ? <Cargando /> : (
        <div className="space-y-5">
          <fieldset>
            <legend className="etiqueta-campo">Reportes que atiende <span className="font-normal text-tinta-3">({f.reportes.length} elegidos)</span></legend>
            {erroresCampo.reportes && <p className="mb-2 text-sm text-[#9e2424]">{erroresCampo.reportes}</p>}
            <ul className="max-h-72 space-y-1.5 overflow-y-auto rounded-panel border border-linea p-2">
              {lista.map((c) => (
                <li key={c.id}>
                  <label className={cx('flex cursor-pointer items-center gap-3 rounded-control p-1.5', f.reportes.includes(c.id) ? 'bg-senal-suave' : 'hover:bg-black/[.03]')}>
                    <input type="checkbox" className="h-4 w-4 accent-[#1d5faf]" checked={f.reportes.includes(c.id)} onChange={() => alternar(c.id)} />
                    <span className="h-9 w-12 shrink-0 overflow-hidden rounded-[4px]">{c.foto && <FotoDano id={c.foto.id} tipo={c.foto._demo_tipo} />}</span>
                    <span className="min-w-0 flex-1 text-sm">
                      <span className="font-semibold">{c.tipo_deterioro?.nombre}</span> <span className="num text-tinta-3">{idCorto(c.id)}</span>
                      <span className="block truncate text-tinta-2">{c.barrio || 'Barrio sin asignar'}</span>
                    </span>
                    <Severidad severidad={c.severidad} soloRombo />
                    <span className="w-20"><Prioridad prioridad={c.prioridad} /></span>
                  </label>
                </li>
              ))}
            </ul>
            <p className="mt-1 text-sm text-tinta-3">Solo aparecen daños priorizados que aún no tienen obra.</p>
          </fieldset>
          <div className="grid gap-3 sm:grid-cols-2">
            <Campo etiqueta="Tipo de obra" error={erroresCampo.tipo_intervencion_id}>{(p) => <Selector {...p} valor={f.tipo_intervencion_id} onCambio={(v) => set('tipo_intervencion_id', v)} vacio="Elegir" opciones={cat.tipos_intervencion.filter((t) => t.activo).map((t) => ({ valor: String(t.id), texto: t.nombre }))} />}</Campo>
            <Campo etiqueta="Persona a cargo" opcional>{(p) => <Selector {...p} valor={f.responsable_usuario_id} onCambio={(v) => set('responsable_usuario_id', v)} vacio="Sin asignar" opciones={(responsables.datos || []).map((u) => ({ valor: u.id, texto: `${u.nombre} (${u.rol})` }))} />}</Campo>
            <Campo etiqueta="Inicio programado" opcional>{(p) => <input {...p} type="date" className="control" value={f.fecha_programada_inicio} onChange={(e) => set('fecha_programada_inicio', e.target.value)} />}</Campo>
            <Campo etiqueta="Fin programado" opcional error={erroresCampo.fecha_programada_fin}>{(p) => <input {...p} type="date" className="control" value={f.fecha_programada_fin} min={f.fecha_programada_inicio} onChange={(e) => set('fecha_programada_fin', e.target.value)} />}</Campo>
            <Campo etiqueta="Ejecutor" opcional ayuda="Cuadrilla, contratista o dependencia.">{(p) => <input {...p} className="control" value={f.ejecutor} onChange={(e) => set('ejecutor', e.target.value)} placeholder="Cuadrilla de mantenimiento 1" />}</Campo>
            {!modo.esReal && <Campo etiqueta="Costo estimado en pesos" opcional>{(p) => <input {...p} inputMode="numeric" className="control num" value={f.costo_estimado} onChange={(e) => set('costo_estimado', e.target.value.replace(/\D/g, ''))} placeholder="0" />}</Campo>}
          </div>
          {f.fecha_programada_inicio && f.fecha_programada_fin && <p className="rounded-control bg-[#eef0f1] px-3 py-2 text-sm text-tinta-2">Con fechas, la intervención queda directamente como programada.</p>}
          <Campo etiqueta="Descripción" opcional>{(p) => <textarea {...p} rows={2} className="control" value={f.descripcion} onChange={(e) => set('descripcion', e.target.value)} placeholder="Alcance y actividades de la obra" />}</Campo>
          {errorGeneral && <Aviso tono="critico">{errorGeneral.message}</Aviso>}
        </div>
      )}
    </PanelLateral>
  );
}

export default function IntervencionesView() {
  const { puede, tieneRol } = useSesion();
  const cat = useCatalogos();
  const [params, setParams] = useSearchParams();
  const [vista, setVista] = useState('tablero');
  const [soloMias, setSoloMias] = useState(tieneRol('responsable_mantenimiento'));
  const [tipo, setTipo] = useState('');
  const { datos, error, cargando } = useConsulta('intervenciones', soloMias ? { responsable: 'yo' } : {});
  const nueva = params.get('nueva');
  const lista = useMemo(() => (datos?.data || []).filter((i) => !tipo || String(i.tipo_intervencion_id) === tipo), [datos, tipo]);
  const sumar = (estado) => lista.filter((i) => i.estado === estado).reduce((s, i) => s + (i.costo_estimado || 0), 0);

  return (
    <div>
      <Encabezado
        titulo="Intervenciones"
        descripcion="Obras de reparación sobre los daños priorizados, desde que se registran hasta que la vía queda terminada."
        acciones={
          <>
            <div className="flex rounded-control border border-linea-fuerte bg-superficie p-0.5" role="group" aria-label="Vista">
              {[['tablero', 'Tablero', Columns3], ['lista', 'Lista', List]].map(([v, t, I]) => (
                <button key={v} onClick={() => setVista(v)} aria-pressed={vista === v} className={cx('inline-flex items-center gap-1.5 rounded-[4px] px-2.5 py-1.5 text-sm font-semibold', vista === v ? 'bg-tinta text-white' : 'text-tinta-2 hover:bg-black/5')}><I className="h-4 w-4" aria-hidden />{t}</button>
              ))}
            </div>
            {puede('intervenciones.programar') && <Boton variante="primario" icono={Plus} onClick={() => setParams({ nueva: '' })}>Nueva intervención</Boton>}
          </>
        }
      />
      <div className="mb-4 flex flex-wrap items-center gap-3">
        <div className="w-56"><Selector valor={tipo} onCambio={setTipo} vacio="Todo tipo de obra" opciones={(cat?.tipos_intervencion || []).map((t) => ({ valor: String(t.id), texto: t.nombre }))} aria-label="Tipo de obra" /></div>
        <label className="flex cursor-pointer items-center gap-2 text-sm"><input type="checkbox" className="h-4 w-4 accent-[#1d5faf]" checked={soloMias} onChange={(e) => setSoloMias(e.target.checked)} />Solo las que tengo a cargo</label>
      </div>

      {error ? <ErrorCarga error={error} /> : cargando ? <Cargando filas={6} /> : !lista.length ? (
        <div className="panel"><Vacio icono={HardHat} titulo={soloMias ? 'No tienes intervenciones a cargo' : 'Aún no hay intervenciones'}>{soloMias ? 'Quita el filtro para ver las de todo el equipo.' : 'Programa la primera desde la priorización.'}</Vacio></div>
      ) : vista === 'tablero' ? (
        <div className="grid grid-cols-1 gap-3 md:grid-cols-2 xl:grid-cols-5">
          {COLUMNAS.map(([estado, titulo]) => {
            const Icono = ICONO_ESTADO_INTERVENCION[estado];
            const items = lista.filter((i) => i.estado === estado);
            return (
              <section key={estado} className={cx('rounded-panel bg-[#e4e7e6] p-2', estado === 'cancelada' && 'opacity-80')} aria-label={titulo}>
                <header className="mb-2 flex items-center justify-between px-1.5 pt-1">
                  <h2 className="flex items-center gap-1.5 font-bold"><Icono className="h-4 w-4 text-tinta-2" aria-hidden />{titulo}</h2>
                  <span className="num rounded-full bg-superficie px-2 text-sm font-semibold">{items.length}</span>
                </header>
                {estado !== 'cancelada' && sumar(estado) > 0 && <p className="mb-2 px-1.5 text-xs text-tinta-2">Estimado: <span className="num">{pesos(sumar(estado))}</span></p>}
                <div className="space-y-2">{items.map((it) => <Tarjeta key={it.id} it={it} />)}</div>
                {!items.length && <p className="px-1.5 py-3 text-sm text-tinta-3">Ninguna</p>}
              </section>
            );
          })}
        </div>
      ) : (
        <div className="panel overflow-x-auto">
          <table className="tabla min-w-[960px]">
            <thead><tr><th>Código</th><th>Obra</th><th>Reportes</th><th>Estado</th><th>Fechas</th><th>A cargo</th><th className="text-right">Costo estimado</th><th className="text-right">Costo real</th></tr></thead>
            <tbody>
              {lista.map((it) => (
                <tr key={it.id} className="fila-clic">
                  <td><Link to={`/intervenciones/${it.id}`} className="num font-bold hover:text-senal hover:underline">{it.codigo}</Link>{it.retrasada && <span className="ml-2"><Chip tono="critico">Retrasada</Chip></span>}</td>
                  <td>{it.tipo.nombre}</td>
                  <td><span className="inline-flex items-center gap-1"><MapPin className="h-3.5 w-3.5 text-tinta-3" aria-hidden />{it.reportes.length}, {[...new Set(it.reportes.map((r) => r.barrio))].join(', ')}</span></td>
                  <td><EstadoIntervencion estado={it.estado} /></td>
                  <td className="whitespace-nowrap text-sm">{it.fecha_programada_inicio ? `${fecha(it.fecha_programada_inicio)} a ${fecha(it.fecha_programada_fin)}` : '—'}</td>
                  <td className="text-sm">{it.responsable || '—'}</td>
                  <td className="num text-right">{pesos(it.costo_estimado)}</td>
                  <td className="num text-right">{pesos(it.costo_real)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {nueva !== null && puede('intervenciones.programar') && (
        <PanelNuevaIntervencion abierto alCerrar={() => setParams({})} preseleccion={nueva ? nueva.split(',') : []} />
      )}
    </div>
  );
}
