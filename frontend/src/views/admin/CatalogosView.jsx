import { useState } from 'react';
import { Plus, Pencil } from 'lucide-react';
import { useConsulta, useAccion } from '../../controllers/useConsulta.js';
import { CATALOGOS } from '../../data/catalogos.js';
import { Encabezado, Boton, Campo, PanelLateral, Chip, Cargando, ErrorCarga, Aviso, useAvisos, cx } from '../../components/ui/ui.jsx';
import { modo } from '../../config.js';

const RUTA = { tipos_documento: 'tipos-documento', tipos_deterioro: 'tipos-deterioro', tipos_superficie: 'tipos-superficie', tipos_via: 'tipos-via', severidades: 'severidades', estados_reporte: 'estados-reporte', prioridades: 'prioridades', tipos_intervencion: 'tipos-intervencion', estados_intervencion: 'estados-intervencion' };
const CON_NIVEL = ['severidades', 'prioridades', 'tipos_via'];
// Los estados los usa la lógica del sistema: se pueden renombrar pero no agregar ni desactivar.
const DE_SISTEMA = ['estados_reporte', 'estados_intervencion'];

function PanelValor({ tabla, fila, alCerrar }) {
  const avisar = useAvisos();
  const { ejecutar, enviando, errorGeneral, erroresCampo } = useAccion(['codigo', 'nombre']);
  const nuevo = !fila;
  const [f, setF] = useState({ codigo: fila?.codigo || '', nombre: fila?.nombre || '', descripcion: fila?.descripcion || '', nivel: fila?.nivel ?? '', activo: fila?.activo ?? true });
  const set = (k, v) => setF((x) => ({ ...x, [k]: v }));
  const guardar = async () => {
    const cuerpo = { nombre: f.nombre, descripcion: f.descripcion || null, ...(CON_NIVEL.includes(tabla) ? { nivel: f.nivel === '' ? null : Number(f.nivel) } : {}) };
    if (nuevo) await ejecutar((a) => a.post(RUTA[tabla], { ...cuerpo, codigo: f.codigo }));
    else await ejecutar((a) => a.patch(`${RUTA[tabla]}/${fila.id}`, { ...cuerpo, ...(DE_SISTEMA.includes(tabla) ? {} : { activo: f.activo }) }));
    avisar(nuevo ? 'Valor agregado' : 'Valor actualizado');
    alCerrar();
  };
  return (
    <PanelLateral abierto alCerrar={alCerrar} titulo={nuevo ? `Agregar a ${CATALOGOS[tabla].titulo.toLowerCase()}` : fila.nombre} pie={<><Boton onClick={alCerrar}>Cancelar</Boton><Boton variante="primario" onClick={guardar} cargando={enviando}>{nuevo ? 'Agregar valor' : 'Guardar cambios'}</Boton></>}>
      <div className="space-y-4">
        <Campo etiqueta="Código" error={erroresCampo.codigo} ayuda={nuevo ? 'Minúsculas y guion bajo. No se puede cambiar después: lo usan la API y la app.' : 'El código no cambia: lo usan la API y la app.'}>
          {(p) => <input {...p} className="control num" value={f.codigo} disabled={!nuevo} onChange={(e) => set('codigo', e.target.value.toLowerCase().replace(/[^a-z0-9_]/g, '_'))} />}
        </Campo>
        <Campo etiqueta="Nombre visible" error={erroresCampo.nombre}>{(p) => <input {...p} className="control" value={f.nombre} onChange={(e) => set('nombre', e.target.value)} />}</Campo>
        <Campo etiqueta="Descripción" opcional ayuda="Criterio para elegir este valor.">{(p) => <textarea {...p} rows={3} className="control" value={f.descripcion} onChange={(e) => set('descripcion', e.target.value)} />}</Campo>
        {CON_NIVEL.includes(tabla) && <Campo etiqueta="Nivel" ayuda="Orden numérico: más alto es más grave o más urgente.">{(p) => <input {...p} inputMode="numeric" className="control num w-28" value={f.nivel} onChange={(e) => set('nivel', e.target.value.replace(/\D/g, ''))} />}</Campo>}
        {!nuevo && !DE_SISTEMA.includes(tabla) && <label className="flex cursor-pointer items-center gap-2"><input type="checkbox" className="h-4 w-4 accent-[#1d5faf]" checked={f.activo} onChange={(e) => set('activo', e.target.checked)} />Se ofrece en formularios y filtros</label>}
        {errorGeneral && <Aviso tono="critico">{errorGeneral.message}</Aviso>}
      </div>
    </PanelLateral>
  );
}

export default function CatalogosView() {
  const [tabla, setTabla] = useState('tipos_deterioro');
  const [panel, setPanel] = useState(null);
  const { datos, error, cargando } = useConsulta(RUTA[tabla]);
  const def = CATALOGOS[tabla];
  return (
    <div>
      <Encabezado titulo="Catálogos" descripcion="Listas de valores que usan los formularios, los filtros y el modelo de IA. Se desactivan en vez de borrarse, para no perder los datos históricos." />
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-[240px_1fr]">
        <nav aria-label="Catálogos" className="panel h-max p-1.5">
          {Object.entries(CATALOGOS).map(([k, v]) => (
            <button key={k} onClick={() => setTabla(k)} aria-current={tabla === k} className={cx('block w-full rounded-control px-3 py-2 text-left', tabla === k ? 'bg-senal-suave font-bold text-senal-oscura' : 'hover:bg-black/[.04]')}>{v.titulo}</button>
          ))}
        </nav>
        <section className="panel" aria-label={def.titulo}>
          <header className="flex flex-wrap items-start justify-between gap-2 border-b border-linea px-4 py-3">
            <div><h2 className="text-md font-bold">{def.titulo}</h2><p className="text-sm text-tinta-2">{def.descripcion}{DE_SISTEMA.includes(tabla) && ' Los estados los usa la lógica del sistema: solo se pueden renombrar.'}</p></div>
            {!DE_SISTEMA.includes(tabla) && <Boton icono={Plus} onClick={() => setPanel('nuevo')}>Agregar valor</Boton>}
          </header>
          {modo.esReal && tabla === 'tipos_via' && <Aviso tono="aviso" className="m-4 mb-0" titulo="Solo en este navegador">El backend aún no tiene la tabla tipos_via. Estos valores sirven para el puntaje de priorización en esta página, pero no se guardan en el servidor.</Aviso>}
          {modo.esReal && tabla === 'tipos_deterioro' && <p className="mx-4 mt-3 text-sm text-tinta-2">En el backend esta lista es <span className="num">tipos_deterioro</span> (con código INVÍAS y unidad de medida).</p>}
          {error ? <ErrorCarga error={error} /> : cargando ? <Cargando /> : (
            <div className="overflow-x-auto">
              <table className="tabla min-w-[640px]">
                <thead><tr><th>Código</th><th>Nombre</th><th>Descripción</th>{CON_NIVEL.includes(tabla) && <th className="text-right">Nivel</th>}<th>Estado</th><th><span className="sr-only">Editar</span></th></tr></thead>
                <tbody>
                  {datos.map((f) => (
                    <tr key={f.id}>
                      <td className="num text-sm">{f.codigo}</td>
                      <td className="font-semibold">{f.nombre}</td>
                      <td className="max-w-[360px] text-sm text-tinta-2">{f.descripcion || '—'}</td>
                      {CON_NIVEL.includes(tabla) && <td className="num text-right">{f.nivel ?? '—'}</td>}
                      <td>{f.activo ? <Chip tono="ok">Activo</Chip> : <Chip tono="neutro">Inactivo</Chip>}</td>
                      <td><Boton tam="sm" variante="fantasma" icono={Pencil} onClick={() => setPanel(f)} aria-label={`Editar ${f.nombre}`} /></td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </section>
      </div>
      {panel && <PanelValor key={tabla} tabla={tabla} fila={panel === 'nuevo' ? null : panel} alCerrar={() => setPanel(null)} />}
    </div>
  );
}
