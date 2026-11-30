import { useMemo, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { CircleMarker, Tooltip } from 'react-leaflet';
import { CalendarClock, Play, CheckCircle2, Ban, Upload, Camera, MapPin, History, Trash2, AlertTriangle, Pencil, Undo2 } from 'lucide-react';
import { modo } from '../config.js';
import { useSesion } from '../controllers/useSesion.jsx';
import { useConsulta, useAccion, useCatalogos } from '../controllers/useConsulta.js';
import { api } from '../services/api.js';
import { Encabezado, EstadoIntervencion, Boton, Campo, Selector, PanelLateral, Aviso, Cargando, ErrorCarga, Dato, Severidad, Prioridad, Chip, Vacio, useAvisos, cx } from '../components/ui/ui.jsx';
import FotoDano from '../components/FotoDano.jsx';
import Linea from '../components/Linea.jsx';
import MapaBase, { colorSev } from '../components/mapa/MapaBase.jsx';
import { validarCambioEstado } from '../models/reglas.js';
import { fecha, fechaHora, pesos, numero, idCorto } from '../models/formato.js';

const ACCION = {
  programada: ['Programar', CalendarClock, 'primario'],
  en_ejecucion: ['Iniciar obra', Play, 'primario'],
  finalizada: ['Marcar como terminada', CheckCircle2, 'exito'],
  cancelada: ['Cancelar intervención', Ban, 'peligro'],
  pendiente: ['Volver a pendiente', Undo2, 'secundario'],
};
const MOMENTOS = [['antes', 'Antes'], ['durante', 'Durante'], ['despues', 'Después']];
const hoy = () => new Date(Date.now() - 5 * 3600000).toISOString().slice(0, 10);

function PanelEstado({ it, destino, alCerrar }) {
  const avisar = useAvisos();
  const { ejecutar, enviando, error } = useAccion();
  const [f, setF] = useState({
    fecha_programada_inicio: it.fecha_programada_inicio || '', fecha_programada_fin: it.fecha_programada_fin || '',
    fecha_inicio_real: it.fecha_inicio_real || hoy(), fecha_fin_real: hoy(), costo_real: it.costo_estimado ?? '', area_intervenida_m2: '', comentario: '',
  });
  const [errores, setErrores] = useState({});
  const set = (k, v) => setF((x) => ({ ...x, [k]: v }));
  const sinDespues = destino === 'finalizada' && !it.evidencias_lista.some((e) => e.momento === 'despues');
  const guardar = async () => {
    // El backend solo recibe estado y comentario: fechas reales, costo y área no se piden en modo real.
    const e = validarCambioEstado(destino, modo.esReal ? { ...f, costo_real: 0, area_intervenida_m2: 0, fecha_inicio_real: hoy(), fecha_fin_real: hoy() } : f, it);
    setErrores(e);
    if (Object.keys(e).length) return;
    const cuerpo = { estado: destino, comentario: f.comentario };
    if (destino === 'programada') Object.assign(cuerpo, { fecha_programada_inicio: f.fecha_programada_inicio, fecha_programada_fin: f.fecha_programada_fin });
    if (destino === 'en_ejecucion') cuerpo.fecha_inicio_real = f.fecha_inicio_real;
    if (destino === 'finalizada') Object.assign(cuerpo, { fecha_fin_real: f.fecha_fin_real, costo_real: f.costo_real, area_intervenida_m2: f.area_intervenida_m2 });
    await ejecutar((a) => a.post(`intervenciones/${it.id}/estado`, cuerpo));
    avisar({ programada: 'Intervención programada', en_ejecucion: 'Obra iniciada', finalizada: 'Obra terminada', cancelada: 'Intervención cancelada', pendiente: 'Intervención devuelta a pendiente' }[destino]);
    alCerrar();
  };
  const [texto, , variante] = ACCION[destino];
  return (
    <PanelLateral abierto alCerrar={alCerrar} titulo={`${texto}: ${it.codigo}`} descripcion="El cambio queda en el historial de la intervención y en la auditoría."
      pie={<><Boton onClick={alCerrar}>Volver</Boton><Boton variante={variante} onClick={guardar} cargando={enviando}>{texto}</Boton></>}>
      <div className="space-y-4">
        {destino === 'programada' && (
          <div className="grid grid-cols-2 gap-3">
            <Campo etiqueta="Inicio programado" error={errores.fecha_programada_inicio}>{(p) => <input {...p} type="date" className="control" value={f.fecha_programada_inicio} onChange={(e) => set('fecha_programada_inicio', e.target.value)} />}</Campo>
            <Campo etiqueta="Fin programado" error={errores.fecha_programada_fin}>{(p) => <input {...p} type="date" className="control" value={f.fecha_programada_fin} onChange={(e) => set('fecha_programada_fin', e.target.value)} />}</Campo>
          </div>
        )}
        {modo.esReal && ['en_ejecucion', 'finalizada'].includes(destino) && <p className="text-sm text-tinta-2">El cambio se registra con la fecha y hora de hoy en el historial de la obra. El backend todavía no guarda costo real ni área reparada.</p>}
        {destino === 'finalizada' && modo.esReal && sinDespues && <Aviso tono="aviso" titulo="Aún no hay fotos del después">Carga al menos una evidencia del resultado para poder comparar el antes y el después.</Aviso>}
        {destino === 'en_ejecucion' && !modo.esReal && <Campo etiqueta="¿Cuándo empezó la obra?" error={errores.fecha_inicio_real}>{(p) => <input {...p} type="date" className="control" value={f.fecha_inicio_real} max={hoy()} onChange={(e) => set('fecha_inicio_real', e.target.value)} />}</Campo>}
        {destino === 'finalizada' && !modo.esReal && (
          <>
            {sinDespues && <Aviso tono="aviso" titulo="Aún no hay fotos del después">Carga al menos una evidencia del resultado para poder comparar el antes y el después.</Aviso>}
            <div className="grid grid-cols-2 gap-3">
              <Campo etiqueta="¿Cuándo terminó?" error={errores.fecha_fin_real}>{(p) => <input {...p} type="date" className="control" value={f.fecha_fin_real} min={it.fecha_inicio_real} max={hoy()} onChange={(e) => set('fecha_fin_real', e.target.value)} />}</Campo>
              <Campo etiqueta="Área reparada (m²)" error={errores.area_intervenida_m2}>{(p) => <input {...p} inputMode="decimal" className="control num" value={f.area_intervenida_m2} onChange={(e) => set('area_intervenida_m2', e.target.value.replace(',', '.'))} />}</Campo>
            </div>
            <Campo etiqueta="Costo real en pesos" error={errores.costo_real} ayuda={`Estimado: ${pesos(it.costo_estimado)}`}>{(p) => <input {...p} inputMode="numeric" className="control num" value={f.costo_real} onChange={(e) => set('costo_real', e.target.value.replace(/\D/g, ''))} />}</Campo>
          </>
        )}
        <Campo etiqueta={destino === 'cancelada' ? 'Motivo de la cancelación' : 'Comentario'} opcional={destino !== 'cancelada'} error={errores.comentario}>
          {(p) => <textarea {...p} rows={3} className="control" value={f.comentario} onChange={(e) => set('comentario', e.target.value)} placeholder={destino === 'cancelada' ? 'Por ejemplo: la empresa de acueducto intervendrá la zona primero.' : 'Novedades de la obra'} />}
        </Campo>
        {error && <Aviso tono="critico">{error.message}</Aviso>}
      </div>
    </PanelLateral>
  );
}

/** Reduce la imagen elegida para guardarla en el navegador (en producción se sube a Storage). */
function reducirImagen(archivo, lado = 560) {
  return new Promise((ok, mal) => {
    const lector = new FileReader();
    lector.onerror = mal;
    lector.onload = () => {
      const img = new Image();
      img.onerror = mal;
      img.onload = () => {
        const k = Math.min(1, lado / Math.max(img.width, img.height));
        const c = document.createElement('canvas');
        c.width = Math.round(img.width * k);
        c.height = Math.round(img.height * k);
        c.getContext('2d').drawImage(img, 0, 0, c.width, c.height);
        ok(c.toDataURL('image/jpeg', 0.72));
      };
      img.src = lector.result;
    };
    lector.readAsDataURL(archivo);
  });
}

function PanelEvidencia({ it, alCerrar }) {
  const avisar = useAvisos();
  const { ejecutar, enviando, errorGeneral, erroresCampo } = useAccion(['archivo']);
  const [f, setF] = useState({ momento: it.estado === 'finalizada' || it.estado === 'en_ejecucion' ? 'despues' : 'antes', reporte_id: it.reportes[0]?.id || '', descripcion: '', tomada_en: '' });
  const [archivo, setArchivo] = useState(null);
  const [vista, setVista] = useState(null);
  const elegir = async (e) => {
    const a = e.target.files?.[0];
    if (!a) return;
    setArchivo(a);
    try { setVista(await reducirImagen(a)); } catch { setVista(null); }
  };
  const guardar = async () => {
    await ejecutar((x) => x.post(`intervenciones/${it.id}/evidencias`, {
      ...f, reporte_id: f.reporte_id || null, nombre_archivo: archivo?.name, tamano_bytes: archivo?.size, tipo_mime: archivo?.type,
      tomada_en: f.tomada_en ? new Date(f.tomada_en).toISOString() : null, _archivo: archivo, _demo_imagen: vista, _demo_tipo: it.reportes.find((r) => r.id === f.reporte_id)?.foto?._demo_tipo,
    }));
    avisar('Evidencia cargada');
    alCerrar();
  };
  return (
    <PanelLateral abierto alCerrar={alCerrar} titulo="Cargar evidencia" descripcion={`Foto del avance de ${it.codigo}. Se elige un archivo que ya tengas; en esta página no se toman fotos.`}
      pie={<><Boton onClick={alCerrar}>Cancelar</Boton><Boton variante="primario" icono={Upload} onClick={guardar} cargando={enviando} disabled={!archivo}>Cargar evidencia</Boton></>}>
      <div className="space-y-4">
        <fieldset>
          <legend className="etiqueta-campo">Momento de la obra</legend>
          <div className="grid grid-cols-3 gap-2">
            {MOMENTOS.map(([v, t]) => (
              <label key={v} className={cx('cursor-pointer rounded-control border-2 px-2 py-2 text-center text-sm font-semibold', f.momento === v ? 'border-senal bg-senal-suave' : 'border-linea text-tinta-2')}>
                <input type="radio" name="momento" className="sr-only" checked={f.momento === v} onChange={() => setF((x) => ({ ...x, momento: v }))} />{t}
              </label>
            ))}
          </div>
        </fieldset>
        <Campo etiqueta="Reporte que muestra" opcional ayuda="Déjalo vacío si la foto documenta toda la obra.">
          {(p) => <Selector {...p} valor={f.reporte_id} onCambio={(v) => setF((x) => ({ ...x, reporte_id: v }))} vacio="Toda la obra" opciones={it.reportes.map((r) => ({ valor: r.id, texto: [idCorto(r.id), r.tipo_deterioro?.nombre, r.barrio].filter(Boolean).join(', ') }))} />}
        </Campo>
        <Campo etiqueta="Archivo de imagen" error={erroresCampo.archivo}>
          {(p) => (
            <label className="flex cursor-pointer flex-col items-center justify-center gap-2 rounded-panel border-2 border-dashed border-linea-fuerte px-4 py-6 text-center hover:border-senal">
              {vista ? <img src={vista} alt="Vista previa" className="max-h-48 rounded-control" /> : <Upload className="h-6 w-6 text-tinta-3" aria-hidden />}
              <span className="text-sm text-tinta-2">{archivo ? `${archivo.name} (${numero(archivo.size / 1048576, 1)} MB)` : 'Elige una imagen JPG o PNG desde tu computador'}</span>
              <input {...p} type="file" accept="image/jpeg,image/png" className="sr-only" onChange={elegir} />
            </label>
          )}
        </Campo>
        <Campo etiqueta="Cuándo se tomó" opcional>{(p) => <input {...p} type="datetime-local" className="control" value={f.tomada_en} onChange={(e) => setF((x) => ({ ...x, tomada_en: e.target.value }))} />}</Campo>
        <Campo etiqueta="Qué muestra" opcional>{(p) => <textarea {...p} rows={2} className="control" value={f.descripcion} onChange={(e) => setF((x) => ({ ...x, descripcion: e.target.value }))} />}</Campo>
        {errorGeneral && <Aviso tono="critico">{errorGeneral.message}</Aviso>}
      </div>
    </PanelLateral>
  );
}

function PanelEditar({ it, alCerrar }) {
  const cat = useCatalogos();
  const avisar = useAvisos();
  const responsables = useConsulta('responsables');
  const { ejecutar, enviando, error } = useAccion();
  const [f, setF] = useState({ tipo_intervencion_id: String(it.tipo_intervencion_id), responsable_usuario_id: it.responsable_usuario_id || '', ejecutor: it.ejecutor || '', costo_estimado: it.costo_estimado ?? '', descripcion: it.descripcion || '' });
  const set = (k, v) => setF((x) => ({ ...x, [k]: v }));
  const guardar = async () => {
    await ejecutar((a) => a.patch(`intervenciones/${it.id}`, { ...f, tipo_intervencion_id: Number(f.tipo_intervencion_id), responsable_usuario_id: f.responsable_usuario_id || null }));
    avisar('Cambios guardados');
    alCerrar();
  };
  return (
    <PanelLateral abierto alCerrar={alCerrar} titulo={`Editar ${it.codigo}`} pie={<><Boton onClick={alCerrar}>Cancelar</Boton><Boton variante="primario" onClick={guardar} cargando={enviando}>Guardar cambios</Boton></>}>
      {!cat ? <Cargando /> : (
        <div className="space-y-4">
          <Campo etiqueta="Tipo de obra">{(p) => <Selector {...p} valor={f.tipo_intervencion_id} onCambio={(v) => set('tipo_intervencion_id', v)} opciones={cat.tipos_intervencion.map((t) => ({ valor: String(t.id), texto: t.nombre }))} />}</Campo>
          <Campo etiqueta="Persona a cargo">{(p) => <Selector {...p} valor={f.responsable_usuario_id} onCambio={(v) => set('responsable_usuario_id', v)} vacio="Sin asignar" opciones={(responsables.datos || []).map((u) => ({ valor: u.id, texto: `${u.nombre} (${u.rol})` }))} />}</Campo>
          <Campo etiqueta="Ejecutor" opcional>{(p) => <input {...p} className="control" value={f.ejecutor} onChange={(e) => set('ejecutor', e.target.value)} />}</Campo>
          {!modo.esReal && <Campo etiqueta="Costo estimado en pesos" opcional>{(p) => <input {...p} inputMode="numeric" className="control num" value={f.costo_estimado} onChange={(e) => set('costo_estimado', e.target.value.replace(/\D/g, ''))} />}</Campo>}
          <Campo etiqueta="Descripción" opcional>{(p) => <textarea {...p} rows={3} className="control" value={f.descripcion} onChange={(e) => set('descripcion', e.target.value)} />}</Campo>
          {error && <Aviso tono="critico">{error.message}</Aviso>}
        </div>
      )}
    </PanelLateral>
  );
}

export default function IntervencionDetalleView() {
  const { id } = useParams();
  const { puede } = useSesion();
  const avisar = useAvisos();
  const { datos: it, error, recargar } = useConsulta(`intervenciones/${id}`);
  const [destino, setDestino] = useState(null);
  const [evidencia, setEvidencia] = useState(false);
  const [editar, setEditar] = useState(false);

  const eventos = useMemo(() => (it?.historial || []).map((h) => ({
    clave: h.id, cuando: h.cambiado_en,
    titulo: { pendiente: h.estado_anterior ? 'Devuelta a pendiente' : 'Intervención registrada', programada: 'Programada', en_ejecucion: 'Obra iniciada', finalizada: 'Obra terminada', cancelada: 'Cancelada' }[h.estado_nuevo],
    detalle: [h.usuario, h.comentario].filter(Boolean).join('. '),
    color: { finalizada: 'bg-estado-ok', cancelada: 'bg-estado-critico', en_ejecucion: 'bg-estado-aviso', programada: 'bg-senal' }[h.estado_nuevo],
  })), [it]);

  if (error) return <ErrorCarga error={error} alReintentar={recargar} />;
  if (!it) return <Cargando filas={6} />;

  // cancelar es decisión de quien programa (gestor vial); el resto lo puede hacer quien ejecuta
  const transiciones = (puede('intervenciones.actualizar_estado') ? it.transiciones : []).filter((t) => t !== 'cancelada' || puede('intervenciones.programar'));
  const diferencia = it.costo_real != null && it.costo_estimado ? (it.costo_real - it.costo_estimado) / it.costo_estimado : null;
  const editable = puede('intervenciones.programar') && ['pendiente', 'programada'].includes(it.estado);
  const quitar = async (rid) => {
    try { await api.delete(`intervenciones/${it.id}/reportes/${rid}`); avisar('Reporte retirado de la intervención'); }
    catch (e) { avisar(e.message, 'error'); }
  };

  return (
    <div>
      <Encabezado
        volver={{ to: '/intervenciones', texto: 'Intervenciones' }}
        titulo={<span className="flex flex-wrap items-center gap-3"><span className="num">{it.codigo}</span><EstadoIntervencion estado={it.estado} />{it.retrasada && <Chip tono="critico" icono={AlertTriangle}>Retrasada</Chip>}</span>}
        descripcion={<>{it.descripcion || it.tipo.nombre} Registrada el {fecha(it.creado_en)} por {it.registrada_por}.</>}
        acciones={
          <>
            {editable && <Boton icono={Pencil} onClick={() => setEditar(true)}>Editar</Boton>}
            {transiciones.filter((t) => t !== 'pendiente').map((t) => {
              const [texto, Icono, variante] = ACCION[t];
              return <Boton key={t} variante={variante} icono={Icono} onClick={() => setDestino(t)}>{texto}</Boton>;
            })}
          </>
        }
      />

      <div className="grid grid-cols-1 gap-4 lg:grid-cols-12">
        <div className="space-y-4 lg:col-span-8">
          <section className="panel" aria-label="Plan y avance">
            <dl className="grid grid-cols-2 gap-px overflow-hidden rounded-panel bg-linea sm:grid-cols-4">
              {[
                ['Inicio programado', fecha(it.fecha_programada_inicio)],
                ['Fin programado', <span className={cx(it.retrasada && 'font-semibold text-[#9e2424]')}>{fecha(it.fecha_programada_fin)}</span>],
                ['Inicio real', fecha(it.fecha_inicio_real)],
                ['Fin real', fecha(it.fecha_fin_real)],
                ['Costo estimado', pesos(it.costo_estimado)],
                ['Costo real', <>{pesos(it.costo_real)}{diferencia != null && <span className={cx('block text-sm', diferencia > 0.05 ? 'text-[#9e2424]' : 'text-tinta-3')}>{diferencia > 0 ? '+' : ''}{numero(diferencia * 100, 0)} % frente al estimado</span>}</>],
                ['Área reparada', it.area_intervenida_m2 != null ? `${numero(it.area_intervenida_m2, 2)} m²` : '—'],
                ['Ejecutor', it.ejecutor],
              ].map(([e, v]) => (
                <div key={e} className="bg-superficie px-4 py-3"><dt className="text-sm text-tinta-3">{e}</dt><dd className="mt-0.5 font-semibold">{v ?? '—'}</dd></div>
              ))}
            </dl>
          </section>

          <section className="panel" aria-label="Evidencias">
            <header className="flex items-center justify-between border-b border-linea px-4 py-3">
              <h2 className="flex items-center gap-2 text-md font-bold"><Camera className="h-[18px] w-[18px] text-tinta-2" aria-hidden />Evidencias</h2>
              {puede('intervenciones.cargar_evidencias') && !['cancelada', 'pendiente'].includes(it.estado) && <Boton tam="sm" icono={Upload} onClick={() => setEvidencia(true)}>Cargar evidencia</Boton>}
            </header>
            {!it.evidencias_lista.length ? (
              <Vacio icono={Camera} titulo="Todavía no hay evidencias">Las fotos del antes, durante y después se cargan cuando empieza la obra.</Vacio>
            ) : (
              <div className="grid gap-4 p-4 md:grid-cols-3">
                {MOMENTOS.map(([m, t]) => {
                  const fotos = it.evidencias_lista.filter((e) => e.momento === m);
                  return (
                    <div key={m}>
                      <h3 className="mb-2 font-bold">{t} <span className="num font-normal text-tinta-3">{fotos.length}</span></h3>
                      {!fotos.length ? <p className="rounded-control border border-dashed border-linea-fuerte px-3 py-6 text-center text-sm text-tinta-3">Sin fotos</p> : (
                        <ul className="space-y-3">
                          {fotos.map((e) => (
                            <li key={e.id}>
                              <div className="aspect-[4/3] overflow-hidden rounded-control bg-[#cfd3d1]"><FotoDano id={e.reporte_id || e.id} tipo={e._demo_tipo} variante={m} imagen={e.url || e._demo_imagen} titulo={e.descripcion} /></div>
                              <p className="mt-1 text-sm">{e.descripcion}</p>
                              <p className="text-xs text-tinta-3">{e.usuario}, {fechaHora(e.tomada_en || e.subida_en)}</p>
                            </li>
                          ))}
                        </ul>
                      )}
                    </div>
                  );
                })}
              </div>
            )}
          </section>
        </div>

        <div className="space-y-4 lg:col-span-4">
          <section className="panel" aria-label="Responsable">
            <dl className="space-y-3 p-4">
              <Dato etiqueta="Persona a cargo">{it.responsable || 'Sin asignar'}</Dato>
              <Dato etiqueta="Prioridad más alta de sus reportes"><Prioridad prioridad={it.prioridad_max} /></Dato>
              {it.observaciones && <Dato etiqueta="Observaciones">{it.observaciones}</Dato>}
            </dl>
          </section>

          <section className="panel" aria-label="Reportes atendidos">
            <header className="flex items-center gap-2 border-b border-linea px-4 py-3"><MapPin className="h-[18px] w-[18px] text-tinta-2" aria-hidden /><h2 className="text-md font-bold">Reportes que atiende</h2></header>
            <div className="h-44 border-b border-linea">
              <MapaBase className="h-full w-full" centro={[it.reportes[0].latitud, it.reportes[0].longitud]} zoom={17} interactivo={false}>
                {it.reportes.map((r) => (
                  <CircleMarker key={r.id} center={[r.latitud, r.longitud]} radius={8} pathOptions={{ color: '#fff', weight: 2, fillColor: colorSev(r.severidad?.nivel), fillOpacity: 1 }}>
                    <Tooltip className="etiqueta-mapa">{idCorto(r.id)}</Tooltip>
                  </CircleMarker>
                ))}
              </MapaBase>
            </div>
            <ul className="divide-y divide-linea">
              {it.reportes.map((r) => (
                <li key={r.id} className="flex items-center gap-3 px-4 py-2.5">
                  <span className="h-10 w-14 shrink-0 overflow-hidden rounded-[4px]">{r.foto && <FotoDano id={r.foto.id} tipo={r.foto._demo_tipo} />}</span>
                  <div className="min-w-0 flex-1">
                    <Link to={`/reportes/${r.id}`} className="font-semibold hover:text-senal hover:underline">{r.tipo_deterioro?.nombre}</Link> <span className="num text-xs text-tinta-3">{idCorto(r.id)}</span>
                    <p className="truncate text-sm text-tinta-2">{r.barrio || 'Barrio sin asignar'}</p>
                  </div>
                  <Severidad severidad={r.severidad} soloRombo />
                  {editable && it.reportes.length > 1 && <Boton tam="sm" variante="fantasma" icono={Trash2} onClick={() => quitar(r.id)} aria-label={`Retirar ${idCorto(r.id)}`} />}
                </li>
              ))}
            </ul>
          </section>

          <section className="panel" aria-label="Historial">
            <header className="flex items-center gap-2 border-b border-linea px-4 py-3"><History className="h-[18px] w-[18px] text-tinta-2" aria-hidden /><h2 className="text-md font-bold">Historial</h2></header>
            <div className="p-4"><Linea eventos={eventos} /></div>
          </section>
        </div>
      </div>

      {destino && <PanelEstado it={it} destino={destino} alCerrar={() => setDestino(null)} />}
      {evidencia && <PanelEvidencia it={it} alCerrar={() => setEvidencia(false)} />}
      {editar && <PanelEditar it={it} alCerrar={() => setEditar(false)} />}
    </div>
  );
}
