import { useMemo, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { HardHat, ListOrdered } from 'lucide-react';
import { useSesion } from '../controllers/useSesion.jsx';
import { useConsulta, useCatalogos } from '../controllers/useConsulta.js';
import { Encabezado, Pestanas, Selector, Boton, Severidad, Prioridad, EstadoIntervencion, Cargando, ErrorCarga, Vacio, cx } from '../components/ui/ui.jsx';
import FotoDano from '../components/FotoDano.jsx';
import PanelPriorizar from '../components/PanelPriorizar.jsx';
import { idCorto, numero, haceCuanto } from '../models/formato.js';
import { prioridadSugerida } from '../models/priorizacion.model.js';

function Puntaje({ valor }) {
  return (
    <span className="inline-flex items-center gap-2" title={`${numero(valor, 1)} de 100 puntos`}>
      <span className="h-1.5 w-16 rounded-full bg-senal-suave"><span className="block h-1.5 rounded-full bg-senal" style={{ width: `${Math.min(100, valor || 0)}%` }} /></span>
      <span className="num font-semibold">{numero(valor, 0)}</span>
    </span>
  );
}

export default function PriorizacionView() {
  const { puede } = useSesion();
  const cat = useCatalogos();
  const navegar = useNavigate();
  const [pestana, setPestana] = useState('sin');
  const [barrio, setBarrio] = useState('');
  const [soloSinObra, setSoloSinObra] = useState(true);
  const [sel, setSel] = useState(new Set());
  const [panel, setPanel] = useState(null);
  const sin = useConsulta('priorizaciones', { sin_prioridad: 1 });
  const con = useConsulta('priorizaciones');
  const fuente = pestana === 'sin' ? sin : con;
  const prioridades = cat?.prioridades || [];

  const lista = useMemo(() => (fuente.datos?.data || []).filter((c) => (!barrio || String(c.barrio_id) === barrio) && (pestana === 'sin' || !soloSinObra || c.estado_atencion === 'sin_intervencion')), [fuente.datos, barrio, soloSinObra, pestana]);
  const seleccionables = puede('intervenciones.programar');
  const alternar = (id) => setSel((s) => { const n = new Set(s); n.has(id) ? n.delete(id) : n.add(id); return n; });

  return (
    <div className="pb-20">
      <Encabezado
        titulo="Priorización"
        descripcion="Daños aprobados ordenados por urgencia. El puntaje combina severidad, área, reportes cercanos y tipo de vía; el gestor vial decide la prioridad final."
      />
      <Pestanas etiqueta="Priorización" valor={pestana} onCambio={(v) => { setPestana(v); setSel(new Set()); }} opciones={[
        { valor: 'sin', texto: 'Sin prioridad', cuenta: sin.datos?.total },
        { valor: 'con', texto: 'Priorizados', cuenta: con.datos?.total },
      ]} />

      <div className="panel mt-4">
        <div className="flex flex-wrap items-center gap-3 border-b border-linea p-3">
          <div className="w-56"><Selector valor={barrio} onCambio={setBarrio} vacio="Todos los barrios" opciones={(cat?.barrios || []).filter((b) => b.activo !== false).sort((a, b) => a.nombre.localeCompare(b.nombre, 'es')).map((b) => ({ valor: String(b.id), texto: b.nombre }))} aria-label="Barrio" /></div>
          {pestana === 'con' && (
            <label className="flex cursor-pointer items-center gap-2 text-sm"><input type="checkbox" className="h-4 w-4 accent-[#1d5faf]" checked={soloSinObra} onChange={(e) => setSoloSinObra(e.target.checked)} />Solo los que no tienen intervención</label>
          )}
          <p className="ml-auto text-sm text-tinta-2"><span className="num font-semibold text-tinta">{lista.length}</span> daños</p>
        </div>
        {fuente.error ? <ErrorCarga error={fuente.error} /> : fuente.cargando ? <Cargando filas={8} /> : !lista.length ? (
          <Vacio icono={ListOrdered} titulo={pestana === 'sin' ? 'Todos los aprobados ya tienen prioridad' : 'No hay daños priorizados con estos filtros'}>
            {pestana === 'sin' ? 'Cuando un responsable técnico apruebe un reporte nuevo, aparecerá aquí.' : 'Quita el filtro para ver los que ya tienen obra.'}
          </Vacio>
        ) : (
          <div className="overflow-x-auto">
            <table className="tabla min-w-[1100px]">
              <thead>
                <tr>
                  {seleccionables && <th className="w-10"><span className="sr-only">Seleccionar</span></th>}
                  <th className="w-[76px]"><span className="sr-only">Foto</span></th>
                  <th>Daño</th>
                  <th>Severidad</th>
                  <th className="text-right">Área</th>
                  <th className="text-right">Cercanos</th>
                  <th>Tipo de vía</th>
                  <th>{pestana === 'sin' ? 'Puntaje sugerido' : 'Puntaje'}</th>
                  <th>{pestana === 'sin' ? 'Sugerida' : 'Prioridad'}</th>
                  <th>Obra</th>
                  {puede('priorizacion.asignar') && <th><span className="sr-only">Acción</span></th>}
                </tr>
              </thead>
              <tbody>
                {lista.map((c) => {
                  const puntaje = pestana === 'sin' ? c.puntaje_sugerido : c.priorizacion.puntaje;
                  const prio = pestana === 'sin' ? prioridades.find((p) => p.codigo === prioridadSugerida(c.puntaje_sugerido)) : c.prioridad;
                  const elegible = !c.intervencion || c.intervencion.estado === 'cancelada';
                  return (
                    <tr key={c.id} className={cx(sel.has(c.id) && 'bg-senal-suave/60')}>
                      {seleccionables && (
                        <td>{elegible && <input type="checkbox" className="h-4 w-4 accent-[#1d5faf]" checked={sel.has(c.id)} onChange={() => alternar(c.id)} aria-label={`Seleccionar ${idCorto(c.id)}`} />}</td>
                      )}
                      <td className="py-2"><div className="h-[42px] w-[56px] overflow-hidden rounded-[6px] bg-[#cfd3d1]">{c.foto && <FotoDano id={c.foto.id} tipo={c.foto._demo_tipo} />}</div></td>
                      <td className="max-w-[280px]">
                        <Link to={`/reportes/${c.id}`} className="font-semibold hover:text-senal hover:underline">{c.tipo_deterioro?.nombre}</Link> <span className="num text-xs text-tinta-3">{idCorto(c.id)}</span>
                        <p className="truncate text-xs text-tinta-3">{[c.via_sector, c.barrio].filter(Boolean).join(', ')}</p>
                      </td>
                      <td className="whitespace-nowrap"><Severidad severidad={c.severidad} /></td>
                      <td className="num whitespace-nowrap text-right">{c.validacion?.area_cm2 != null ? `${numero(c.validacion.area_cm2 / 10000, 2)} m²` : '—'}</td>
                      <td className="num text-right">{c.concentracion > 1 ? c.concentracion : '—'}</td>
                      <td>{c.tipo_via?.nombre || '—'}</td>
                      <td><Puntaje valor={puntaje} /></td>
                      <td className="whitespace-nowrap"><Prioridad prioridad={prio} />{pestana === 'con' && <span className="block text-xs text-tinta-3">{haceCuanto(c.priorizacion.asignada_en)}</span>}</td>
                      <td className="whitespace-nowrap">{c.intervencion ? <Link to={`/intervenciones/${c.intervencion.id}`} className="hover:underline"><EstadoIntervencion estado={c.intervencion.estado} /></Link> : <EstadoIntervencion estado="sin_intervencion" />}</td>
                      {puede('priorizacion.asignar') && <td><Boton tam="sm" variante={pestana === 'sin' ? 'primario' : 'secundario'} onClick={() => setPanel(c)}>{pestana === 'sin' ? 'Asignar' : 'Cambiar'}</Boton></td>}
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {sel.size > 0 && (
        <div className="fixed bottom-4 left-1/2 z-[800] flex -translate-x-1/2 items-center gap-3 rounded-panel bg-tinta px-4 py-2.5 text-white shadow-elevado lg:ml-[132px]">
          <span className="text-sm"><span className="num font-bold">{sel.size}</span> {sel.size === 1 ? 'daño seleccionado' : 'daños seleccionados'}</span>
          <Boton tam="sm" variante="fantasma" className="!text-white hover:!bg-white/10" onClick={() => setSel(new Set())}>Quitar selección</Boton>
          <Boton tam="sm" variante="primario" icono={HardHat} onClick={() => navegar(`/intervenciones?nueva=${[...sel].join(',')}`)}>Programar intervención</Boton>
        </div>
      )}

      {panel && <PanelPriorizar reporte={panel} abierto={!!panel} alCerrar={() => setPanel(null)} />}
    </div>
  );
}
