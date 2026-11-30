import { useEffect, useMemo, useRef, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { CircleMarker, Tooltip } from 'react-leaflet';
import { Bot, ScanLine, MapPin, MessageSquareQuote, CheckCircle2, XCircle, Copy, History, ListOrdered, HardHat, RefreshCw, Undo2, ArrowRight, Ruler, ChevronLeft, ChevronRight } from 'lucide-react';
import { modo } from '../config.js';
import { useSesion } from '../controllers/useSesion.jsx';
import { useConsulta, useAccion, useCatalogos, useCambiosSinGuardar } from '../controllers/useConsulta.js';
import { api } from '../services/api.js';
import {
  Encabezado, EstadoReporte, EstadoIntervencion, Severidad, Prioridad, Boton, BotonEnlace, Campo, Selector, Aviso, Cargando, ErrorCarga, Medidor, Dato, Chip, useAvisos, cx,
} from '../components/ui/ui.jsx';
import FotoDano from '../components/FotoDano.jsx';
import Linea from '../components/Linea.jsx';
import PanelPriorizar from '../components/PanelPriorizar.jsx';
import MapaBase, { colorSev } from '../components/mapa/MapaBase.jsx';
import { validarValidacion, areaCm2 } from '../models/reglas.js';
import { fecha, fechaHora, haceCuanto, idCorto, numero, entero } from '../models/formato.js';

const MOTIVOS = ['La fotografía no muestra la vía.', 'Imagen borrosa; no permite identificar el daño.', 'Ubicación fuera del perímetro urbano.', 'No se observa daño en la superficie.'];
const FUENTE_UBICACION = { gps: 'GPS del celular', exif: 'Datos EXIF de la foto', manual: 'Escrita a mano', red: 'Red del celular' };
const MAX_FOTOS = 5; // la app móvil permite hasta 5 fotos por reporte
const TITULO_ESTADO = { recibido: 'Recibido desde la app', en_revision: 'Revisión abierta', aprobado: 'Aprobado', rechazado: 'Rechazado', duplicado: 'Marcado como duplicado', cancelado: 'Cancelado por el ciudadano' };
const COLOR_ESTADO = { aprobado: 'bg-estado-ok', rechazado: 'bg-estado-critico', en_revision: 'bg-estado-aviso', recibido: 'bg-senal', duplicado: 'bg-linea-fuerte', cancelado: 'bg-linea-fuerte' };
const ACCION_DE_DECISION = { rechazado: 'rechazar', duplicado: 'duplicar' };
const NOMBRE_DECISION = { aprobado: 'Aprobado sin cambios', corregido: 'Aprobado con correcciones', rechazado: 'Rechazado', duplicado: 'Duplicado' };

function Seccion({ titulo, icono: Icono, children, acciones, className }) {
  return (
    <section className={cx('panel', className)} aria-label={titulo}>
      <header className="flex items-center justify-between gap-2 border-b border-linea px-4 py-3">
        <h2 className="flex items-center gap-2 text-md font-bold">{Icono && <Icono className="h-[18px] w-[18px] text-tinta-2" aria-hidden />}{titulo}</h2>
        {acciones}
      </header>
      <div className="p-4">{children}</div>
    </section>
  );
}

function VisorFotos({ fotos, umbralExif }) {
  const [i, setI] = useState(0);
  const [verIa, setVerIa] = useState(true);
  // Al cambiar de reporte (o si la lista se acorta) se vuelve a la primera foto.
  const primera = fotos[0]?.id;
  useEffect(() => { setI(0); }, [primera]);
  if (!fotos.length) {
    return <section className="panel grid aspect-[4/3] place-items-center bg-[#eef0f1] text-tinta-3" aria-label="Fotografías"><p>Este reporte no tiene fotografías.</p></section>;
  }
  const n = fotos.length;
  const actual = Math.min(i, n - 1);
  const f = fotos[actual];
  const clasif = f.clasificaciones?.[0];
  const ir = (k) => setI((k + n) % n);
  const alTeclado = (e) => {
    if (e.key === 'ArrowRight') { e.preventDefault(); ir(actual + 1); }
    if (e.key === 'ArrowLeft') { e.preventDefault(); ir(actual - 1); }
  };
  return (
    <section className="panel overflow-hidden" aria-label={`Fotografías del reporte, ${n} de máximo ${MAX_FOTOS}`} onKeyDown={alTeclado}>
      <div className="relative aspect-[4/3] bg-[#cfd3d1]">
        <FotoDano key={f.id} id={f.id} tipo={f._demo_tipo} segmentacion={verIa && clasif ? clasif.resultado_segmentacion : null} />
        {clasif && !modo.esReal && (
          <button onClick={() => setVerIa((v) => !v)} aria-pressed={verIa} className="absolute right-3 top-3 inline-flex items-center gap-1.5 rounded-control bg-tinta/85 px-2.5 py-1.5 text-sm font-semibold text-white hover:bg-tinta">
            <ScanLine className="h-4 w-4" aria-hidden />{verIa ? 'Ocultar lo que marcó la IA' : 'Ver lo que marcó la IA'}
          </button>
        )}
        <span className="absolute bottom-3 left-3 rounded bg-tinta/80 px-2 py-0.5 text-xs font-semibold text-white">
          {modo.esReal ? 'Foto' : 'Foto de prueba'} {actual + 1} de {n}{f.es_principal && n > 1 ? ' (principal)' : ''}
        </span>
        {n > 1 && (
          <>
            <button onClick={() => ir(actual - 1)} aria-label="Foto anterior" className="absolute left-2 top-1/2 grid h-9 w-9 -translate-y-1/2 place-items-center rounded-full bg-tinta/80 text-white hover:bg-tinta"><ChevronLeft className="h-5 w-5" aria-hidden /></button>
            <button onClick={() => ir(actual + 1)} aria-label="Foto siguiente" className="absolute right-2 top-1/2 grid h-9 w-9 -translate-y-1/2 place-items-center rounded-full bg-tinta/80 text-white hover:bg-tinta"><ChevronRight className="h-5 w-5" aria-hidden /></button>
          </>
        )}
      </div>
      {n > 1 && (
        // Rejilla de 5 columnas iguales: con 2, 3, 4 o 5 fotos las miniaturas no saltan ni se salen del panel.
        <ul className="grid grid-cols-5 gap-2 border-b border-linea p-3">
          {fotos.map((x, k) => (
            <li key={x.id}>
              <button onClick={() => setI(k)} aria-label={`Ver foto ${k + 1} de ${n}`} aria-current={k === actual} className={cx('block aspect-[4/3] w-full overflow-hidden rounded-[6px] ring-offset-2', k === actual ? 'ring-2 ring-senal' : 'opacity-75 hover:opacity-100')}>
                <FotoDano id={x.id} tipo={x._demo_tipo} />
              </button>
            </li>
          ))}
        </ul>
      )}
      <dl className="grid grid-cols-2 gap-x-4 gap-y-3 p-4 sm:grid-cols-3">
        <Dato etiqueta="Archivo"><span className="break-all">{f.nombre_archivo || '—'}</span></Dato>
        <Dato etiqueta="Tamaño">{f.tamano_bytes ? `${numero(f.tamano_bytes / 1048576, 1)} MB` : '—'}{f.ancho_px && f.alto_px ? `, ${f.ancho_px} × ${f.alto_px} px` : ''}</Dato>
        <Dato etiqueta="Cámara">{f.exif_marca_modelo}</Dato>
        <Dato etiqueta="Fecha en la foto (EXIF)">{fechaHora(f.exif_capturado_en)}</Dato>
        <Dato etiqueta="Distancia entre GPS y EXIF">
          {f.distancia_gps_exif_m == null ? null : (
            <span className={cx(f.distancia_gps_exif_m > umbralExif && 'font-semibold text-[#9e2424]')}>
              {numero(f.distancia_gps_exif_m, 0)} m{f.distancia_gps_exif_m > umbralExif && ', revisar ubicación'}
            </span>
          )}
        </Dato>
        {f.hash_sha256 && <Dato etiqueta="Huella SHA-256"><span className="num text-sm text-tinta-2">{f.hash_sha256.slice(0, 16)}…</span></Dato>}
      </dl>
    </section>
  );
}

function FormValidacion({ r, cat, cercanos, alGuardar, inicial }) {
  const avisar = useAvisos();
  const { ejecutar, enviando, errorGeneral, erroresCampo } = useAccion(['motivo_rechazo', 'reporte_principal_id', 'severidad_id', 'tipo_deterioro_id', 'tipo_via_id']);
  const ia = r.clasificacion;
  const motivoPrevio = inicial?.motivo_rechazo || '';
  const [f, setF] = useState(() => ({
    accion: inicial?.accion || 'aprobar',
    tipo_deterioro_id: String(inicial?.tipo_deterioro_id || ia?.tipo_deterioro_id || r.tipo_deterioro_id || ''),
    severidad_id: String(inicial?.severidad_id || ia?.severidad_id || ''),
    tipo_superficie_id: String(inicial?.tipo_superficie_id || r.tipo_superficie_id || ''),
    tipo_via_id: String(r.tipo_via_id || ''),
    largo_cm: inicial?.largo_cm ?? '', ancho_cm: inicial?.ancho_cm ?? '', profundidad_cm: inicial?.profundidad_cm ?? '',
    motivo: motivoPrevio ? (MOTIVOS.includes(motivoPrevio) ? motivoPrevio : 'otro') : MOTIVOS[0],
    motivo_otro: motivoPrevio && !MOTIVOS.includes(motivoPrevio) ? motivoPrevio : '',
    reporte_principal_id: '', observacion: '',
  }));
  const [errores, setErrores] = useState({});
  const [sugerencia, setSugerencia] = useState(null);
  const set = (k, v) => setF((x) => ({ ...x, [k]: v }));
  // Gravedad según los criterios del tipo de deterioro (backend: criterios_gravedad)
  const sugerir = async () => {
    if (!f.tipo_deterioro_id) { setErrores((e) => ({ ...e, tipo_deterioro_id: 'Elige el tipo de daño para sugerir la gravedad.' })); return; }
    setSugerencia({ estado: 'cargando' });
    try {
      const s = await api.post('deterioros/sugerir-gravedad', { tipo_deterioro_id: Number(f.tipo_deterioro_id), largo_cm: f.largo_cm, ancho_cm: f.ancho_cm, profundidad_cm: f.profundidad_cm });
      const criterios = (s?.criterios || []).map((c) => (typeof c === 'string' ? c : c?.descripcion)).filter(Boolean);
      if (s?.severidad_id) set('severidad_id', String(s.severidad_id));
      setSugerencia({ estado: 'listo', texto: s?.severidad_id ? `Según las medidas, la gravedad es ${String(s.severidad?.nombre || '').toLowerCase()}.` : 'Con estas medidas no se puede calcular: elige la gravedad a ojo.', criterios });
    } catch (e) {
      setSugerencia({ estado: 'listo', texto: e.message, criterios: [] });
    }
  };
  const cambiaIa = ia && (Number(f.tipo_deterioro_id) !== ia.tipo_deterioro_id || Number(f.severidad_id) !== ia.severidad_id);
  const decision = f.accion === 'aprobar' ? (ia && !cambiaIa ? 'aprobado' : 'corregido') : f.accion === 'rechazar' ? 'rechazado' : 'duplicado';
  const area = areaCm2(f.largo_cm, f.ancho_cm);

  const soltarAviso = useCambiosSinGuardar(f);
  const guardar = async () => {
    const cuerpo = {
      decision, clasificacion_ia_id: ia?.id, observacion: f.observacion,
      ...(f.accion === 'aprobar' ? { tipo_deterioro_id: Number(f.tipo_deterioro_id) || null, severidad_id: Number(f.severidad_id) || null, tipo_superficie_id: Number(f.tipo_superficie_id) || null, tipo_via_id: Number(f.tipo_via_id) || null, largo_cm: f.largo_cm, ancho_cm: f.ancho_cm, profundidad_cm: f.profundidad_cm } : {}),
      ...(f.accion === 'rechazar' ? { motivo_rechazo: f.motivo === 'otro' ? f.motivo_otro : f.motivo } : {}),
      ...(f.accion === 'duplicar' ? { reporte_principal_id: f.reporte_principal_id, tipo_deterioro_id: Number(f.tipo_deterioro_id) || null } : {}),
    };
    const e = validarValidacion(cuerpo);
    setErrores(e);
    if (Object.keys(e).length) return;
    let res;
    try {
      res = await ejecutar((a) => a.post(`reportes/${r.id}/validaciones`, cuerpo));
      soltarAviso();
    } catch {
      return; // el error ya queda en `error` y se muestra en el formulario
    }
    // Se comprueba contra el servidor: no se anuncia "Rechazado" si el backend dejó el reporte en otro estado.
    const esperado = { aprobado: 'aprobado', corregido: 'aprobado', rechazado: 'rechazado', duplicado: 'duplicado' }[decision];
    const real = res?._estado_servidor;
    if (real && real !== esperado) {
      const nombre = { recibido: 'Recibido', en_revision: 'En revisión', aprobado: 'Aprobado', rechazado: 'Rechazado', duplicado: 'Duplicado', cancelado: 'Cancelado' };
      console.warn('[observatorio] El servidor guardó la validación pero el estado del reporte no cambió', { reporte: r.id, enviado: cuerpo, estadoServidor: real });
      avisar(`El servidor recibió tu decisión, pero el reporte sigue en «${nombre[real] || real}» (se esperaba «${nombre[esperado]}»). Revisa en el backend la ruta POST reportes/${r.id}/validaciones.`, 'error');
      return;
    }
    avisar({ aprobado: 'Reporte aprobado', corregido: 'Reporte aprobado con correcciones', rechazado: 'Reporte rechazado: quedó en la pestaña Rechazados y salió del mapa', duplicado: 'Reporte marcado como duplicado' }[decision]);
    alGuardar?.(decision);
  };
  const err = { ...erroresCampo, ...errores };
  const opciones = (t) => (cat?.[t] || []).filter((x) => x.activo).map((x) => ({ valor: String(x.id), texto: x.nombre }));
  const candidatos = cercanos.filter((c) => !['rechazado', 'duplicado'].includes(c.estado));

  return (
    <div className="space-y-4">
      <fieldset>
        <legend className="etiqueta-campo">Decisión</legend>
        <div className="grid grid-cols-3 gap-2">
          {[['aprobar', 'Aprobar', CheckCircle2, 'border-[#0b7a0b] bg-[#e3f4e3] text-[#0b5d0b]'], ['rechazar', 'Rechazar', XCircle, 'border-[#c53030] bg-[#fbe4e4] text-[#9e2424]'], ['duplicar', 'Duplicado', Copy, 'border-tinta-2 bg-[#eef0f1] text-tinta']].map(([v, t, Ic, act]) => (
            <label key={v} className={cx('flex cursor-pointer flex-col items-center gap-1 rounded-control border-2 px-2 py-2.5 text-sm font-semibold', f.accion === v ? act : 'border-linea text-tinta-2 hover:border-linea-fuerte')}>
              <input type="radio" name="accion" value={v} checked={f.accion === v} onChange={() => set('accion', v)} className="sr-only" />
              <Ic className="h-5 w-5" aria-hidden />{t}
            </label>
          ))}
        </div>
      </fieldset>

      {f.accion === 'aprobar' && (
        <>
          <div className="grid gap-3 sm:grid-cols-2">
            <Campo etiqueta="Tipo de daño" error={err.tipo_deterioro_id}>{(p) => <Selector {...p} valor={f.tipo_deterioro_id} onCambio={(v) => set('tipo_deterioro_id', v)} vacio="Elegir" opciones={opciones('tipos_deterioro')} />}</Campo>
            <Campo etiqueta="Severidad" error={err.severidad_id}>{(p) => <Selector {...p} valor={f.severidad_id} onCambio={(v) => set('severidad_id', v)} vacio="Elegir" opciones={opciones('severidades')} />}</Campo>
            <Campo etiqueta="Superficie" opcional>{(p) => <Selector {...p} valor={f.tipo_superficie_id} onCambio={(v) => set('tipo_superficie_id', v)} vacio="Elegir" opciones={opciones('tipos_superficie')} />}</Campo>
            <Campo etiqueta="Tipo de vía" error={err.tipo_via_id}>{(p) => <Selector {...p} valor={f.tipo_via_id} onCambio={(v) => set('tipo_via_id', v)} vacio="Elegir" opciones={opciones('tipos_via')} />}</Campo>
          </div>
          {ia && (
            <p className={cx('rounded-control px-3 py-2 text-sm', cambiaIa ? 'bg-[#fff4d6] text-[#6b4800]' : 'bg-[#eef0f1] text-tinta-2')}>
              {cambiaIa ? 'Cambiaste la clasificación de la IA: se guardará como aprobado con correcciones.' : 'Coincide con la sugerencia de la IA: se guardará como aprobado sin cambios.'}
            </p>
          )}
          <fieldset>
            <legend className="etiqueta-campo">Medidas en centímetros <span className="font-normal text-tinta-3">(opcional)</span></legend>
            <div className="grid grid-cols-3 gap-2">
              {[['largo_cm', 'Largo'], ['ancho_cm', 'Ancho'], ['profundidad_cm', 'Profundidad']].map(([k, t]) => (
                <Campo key={k} error={err[k]}>{(p) => <input {...p} inputMode="decimal" className="control num" placeholder={t} aria-label={`${t} en cm`} value={f[k]} onChange={(e) => set(k, e.target.value.replace(',', '.'))} />}</Campo>
              ))}
            </div>
            <p className="mt-1.5 text-sm text-tinta-2">Área calculada: <span className="num font-semibold text-tinta">{area != null ? `${entero(area)} cm² (${numero(area / 10000, 2)} m²)` : 'escribe largo y ancho'}</span></p>
            <div className="mt-2 flex flex-wrap items-start gap-2">
              <Boton tam="sm" icono={Ruler} onClick={sugerir} cargando={sugerencia?.estado === 'cargando'}>Sugerir gravedad con las medidas</Boton>
              {sugerencia?.estado === 'listo' && (
                <div className="min-w-[200px] flex-1 text-sm">
                  <p className="font-semibold">{sugerencia.texto}</p>
                  {sugerencia.criterios.length > 0 && <ul className="mt-1 list-disc pl-4 text-tinta-2">{sugerencia.criterios.slice(0, 3).map((c) => <li key={c}>{c}</li>)}</ul>}
                </div>
              )}
            </div>
          </fieldset>
        </>
      )}

      {f.accion === 'rechazar' && (
        <Campo etiqueta="Motivo del rechazo" error={err.motivo_rechazo}>
          {(p) => (
            <div className="space-y-2">
              <Selector {...p} valor={f.motivo} onCambio={(v) => set('motivo', v)} opciones={[...MOTIVOS.map((m) => ({ valor: m, texto: m })), { valor: 'otro', texto: 'Otro motivo' }]} />
              {f.motivo === 'otro' && <textarea rows={2} className="control" value={f.motivo_otro} onChange={(e) => set('motivo_otro', e.target.value)} placeholder="Escribe el motivo" aria-label="Otro motivo" />}
            </div>
          )}
        </Campo>
      )}

      {f.accion === 'duplicar' && (
        <fieldset>
          <legend className="etiqueta-campo">Reporte que se conserva</legend>
          {!candidatos.length ? (
            <p className="text-sm text-tinta-2">No hay otros reportes vigentes a menos de 40 m. Si es un duplicado lejano, búscalo en la bandeja.</p>
          ) : (
            <ul className="space-y-2">
              {candidatos.map((c) => (
                <li key={c.id}>
                  <label className={cx('flex cursor-pointer items-center gap-3 rounded-control border p-2', f.reporte_principal_id === c.id ? 'border-senal bg-senal-suave' : 'border-linea hover:border-linea-fuerte')}>
                    <input type="radio" name="principal" className="h-4 w-4 accent-[#1d5faf]" checked={f.reporte_principal_id === c.id} onChange={() => set('reporte_principal_id', c.id)} />
                    <span className="h-10 w-14 shrink-0 overflow-hidden rounded-[4px]">{c.foto && <FotoDano id={c.foto.id} tipo={c.foto._demo_tipo} />}</span>
                    <span className="min-w-0 flex-1 text-sm">
                      <span className="num font-bold">{idCorto(c.id)}</span> <span className="text-tinta-2">a {c.distancia_m} m, {fecha(c.capturado_en)}</span>
                      <span className="block truncate text-tinta-2">{c.tipo_deterioro?.nombre || 'Por clasificar'}</span>
                    </span>
                    <EstadoReporte estado={c.estado} />
                  </label>
                </li>
              ))}
            </ul>
          )}
          {err.reporte_principal_id && <p className="mt-1 text-sm text-[#9e2424]">{err.reporte_principal_id}</p>}
        </fieldset>
      )}

      <Campo etiqueta="Observación técnica" opcional>{(p) => <textarea {...p} rows={2} className="control" value={f.observacion} onChange={(e) => set('observacion', e.target.value)} placeholder="Justificación y recomendaciones para la intervención" />}</Campo>
      {errorGeneral && <Aviso tono="critico">{errorGeneral.message}</Aviso>}
      <Boton variante={f.accion === 'rechazar' ? 'peligro' : f.accion === 'aprobar' ? 'exito' : 'primario'} className="w-full" onClick={guardar} cargando={enviando}>
        {{ aprobar: 'Aprobar reporte', rechazar: 'Rechazar reporte', duplicar: 'Marcar como duplicado' }[f.accion]}
      </Boton>
    </div>
  );
}

function ResumenValidacion({ v, cat }) {
  const n = (t, id) => cat?.[t]?.find((x) => x.id === id)?.nombre;
  return (
    <div>
      <div className="flex flex-wrap items-center gap-2">
        <Chip tono={v.decision === 'rechazado' ? 'critico' : v.decision === 'duplicado' ? 'neutro' : 'ok'}>{NOMBRE_DECISION[v.decision]}</Chip>
        {v.coincide_con_ia != null && <Chip tono={v.coincide_con_ia ? 'neutro' : 'aviso'} icono={Bot}>{v.coincide_con_ia ? 'Coincide con la IA' : 'La IA se equivocó de tipo'}</Chip>}
      </div>
      <dl className="mt-3 grid grid-cols-2 gap-x-4 gap-y-3">
        {v.tipo_deterioro_id && <Dato etiqueta="Tipo de daño">{n('tipos_deterioro', v.tipo_deterioro_id)}</Dato>}
        {v.severidad_id && <Dato etiqueta="Severidad"><Severidad severidad={cat?.severidades.find((s) => s.id === v.severidad_id)} /></Dato>}
        {v.tipo_superficie_id && <Dato etiqueta="Superficie">{n('tipos_superficie', v.tipo_superficie_id)}</Dato>}
        {v.area_cm2 != null && <Dato etiqueta="Medidas">{numero(v.largo_cm, 1)} × {numero(v.ancho_cm, 1)} cm{v.profundidad_cm != null && `, ${numero(v.profundidad_cm, 1)} cm de profundidad`}</Dato>}
        {v.motivo_rechazo && <Dato etiqueta="Motivo" className="col-span-2">{v.motivo_rechazo}</Dato>}
        {v.observacion && <Dato etiqueta="Observación" className="col-span-2">{v.observacion}</Dato>}
        <Dato etiqueta="Validó" className="col-span-2">{v.usuario}{v.matricula && <span className="text-tinta-3">, matrícula {v.matricula}</span>}<span className="block text-sm text-tinta-3">{fechaHora(v.validado_en)}</span></Dato>
      </dl>
    </div>
  );
}

export default function ReporteDetalleView() {
  const { id } = useParams();
  const navegar = useNavigate();
  const { puede } = useSesion();
  const cat = useCatalogos();
  const [aviso, setAviso] = useState(null);
  const [revalidar, setRevalidar] = useState(false);
  const [priorizar, setPriorizar] = useState(false);
  const abierto = useRef(null);
  const avisar = useAvisos();
  const { ejecutar: ejecutarRestaurar, enviando: restaurando, error: errorRestaurar } = useAccion();
  const { datos: r, error, recargar } = useConsulta(`reportes/${id}`);
  const fotos = useConsulta(`reportes/${id}/fotografias`);
  const historial = useConsulta(`reportes/${id}/historial`);
  const validaciones = useConsulta(`reportes/${id}/validaciones`, undefined, { activo: puede('reportes.ver_todos') });
  const priorizaciones = useConsulta(`reportes/${id}/priorizaciones`, undefined, { activo: puede('priorizacion.ver') });
  const sinc = useConsulta(`reportes/${id}/sincronizaciones`, undefined, { activo: puede('reportes.ver_todos') });
  const cercanos = useConsulta(`reportes/${id}/cercanos`, undefined, { activo: puede('reportes.ver_todos') });

  // Al pasar de un reporte a otro (por ejemplo, desde "cercanos") se limpia el estado de la vista.
  useEffect(() => { setAviso(null); setRevalidar(false); setPriorizar(false); }, [id]);

  // Abrir la revisión: un reporte recibido pasa a "en revisión" cuando un responsable técnico lo abre.
  useEffect(() => {
    if (r && r.estado === 'recibido' && !r.cancelado_en && puede('reportes.validar') && abierto.current !== r.id) {
      abierto.current = r.id;
      api.post(`reportes/${id}/revision`)
        .then(() => setAviso('Abriste la revisión: el reporte pasó a "En revisión".'))
        .catch((e) => { abierto.current = null; setAviso(`No se pudo abrir la revisión: ${e.message}`); });
    }
  }, [r, id, puede]);

  const eventos = useMemo(() => {
    const ev = [];
    const hist = historial.datos || [];
    for (const h of hist) {
      ev.push({ clave: `h${h.id}`, cuando: h.cambiado_en, titulo: TITULO_ESTADO[h.estado_nuevo] || 'Cambio de estado', detalle: [h.usuario, h.comentario].filter(Boolean).join('. '), color: COLOR_ESTADO[h.estado_nuevo] || 'bg-tinta-3' });
    }
    // El backend puede no guardar la cancelación en el historial de estados: se agrega desde el reporte.
    if (r?.cancelado_en && !hist.some((h) => h.estado_nuevo === 'cancelado')) ev.push({ clave: 'cancelado', cuando: r.cancelado_en, titulo: TITULO_ESTADO.cancelado, detalle: '', color: COLOR_ESTADO.cancelado });
    for (const p of priorizaciones.datos || []) ev.push({ clave: `p${p.id}`, cuando: p.asignada_en, titulo: `Prioridad ${p.prioridad.nombre.toLowerCase()}${p.es_vigente ? '' : ' (reemplazada)'}`, detalle: [p.usuario, p.puntaje != null && `${numero(p.puntaje, 1)} puntos`, p.justificacion].filter(Boolean).join('. '), color: 'bg-tinta' });
    for (const s of sinc.datos || []) if (s.resultado !== 'exitoso') ev.push({ clave: `s${s.id}`, cuando: s.intentado_en, titulo: s.resultado === 'error' ? `Intento de envío fallido (${s.codigo_error})` : 'Reenvío ignorado: ya existía', detalle: s.mensaje_error, color: 'bg-linea-fuerte' });
    return ev.sort((a, b) => Date.parse(a.cuando) - Date.parse(b.cuando));
  }, [historial.datos, priorizaciones.datos, sinc.datos, r?.cancelado_en]);

  if (error) return <ErrorCarga error={error} alReintentar={recargar} />;
  if (!r) return <Cargando filas={6} />;

  const puedeValidar = puede('reportes.validar') && ['recibido', 'en_revision'].includes(r.estado) && !r.cancelado_en;
  const ia = r.clasificacion;
  const barrioDistinto = r.barrio_reportado && r.barrio && r.barrio_reportado.toLowerCase() !== r.barrio.toLowerCase();
  const vecinos = (cercanos.datos || []).slice(0, 8);
  // Deshace un rechazo hecho por error: el reporte vuelve a "En revisión" y reaparece en el mapa.
  const restaurar = async () => {
    if (!window.confirm('¿Restaurar este reporte? Volverá a "En revisión" y reaparecerá en el mapa.')) return;
    try {
      await ejecutarRestaurar((a) => a.post(`reportes/${r.id}/restaurar`));
    } catch {
      return; // el error se muestra en el aviso del reporte
    }
    avisar('Reporte restaurado: volvió a "En revisión"');
  };

  return (
    <div>
      <Encabezado
        volver={puede('reportes.ver_todos') ? { to: '/reportes', texto: 'Reportes' } : { to: '/mis-reportes', texto: 'Mis reportes' }}
        titulo={<span className="flex flex-wrap items-center gap-3">Reporte <span className="num">{idCorto(r.id)}</span><EstadoReporte estado={r.estado} cancelado={!!r.cancelado_en} />{r.estado_atencion && <EstadoIntervencion estado={r.estado_atencion} />}</span>}
        descripcion={<>{r.reportante && <>Lo envió {r.reportante}. </>}Capturado el {fechaHora(r.capturado_en)}, recibido {haceCuanto(r.recibido_en)}. Código en el celular: <span className="num">{r.codigo_local}</span></>}
      />
      {aviso && <Aviso tono="aviso" className="mb-4" icono={ScanLine}>{aviso}</Aviso>}
      {r.cancelado_en && <Aviso tono="neutro" className="mb-4" titulo="El ciudadano canceló este reporte">Se canceló el {fechaHora(r.cancelado_en)} y no cuenta en los indicadores.</Aviso>}
      {r.estado === 'rechazado' && !r.cancelado_en && (
        <Aviso tono="critico" className="mb-4" titulo="Este reporte fue rechazado">
          {r.validacion?.motivo_rechazo ? `Motivo: ${r.validacion.motivo_rechazo} ` : ''}No aparece en el mapa ni en los indicadores. Si fue un error, puedes restaurarlo y vuelve a "En revisión".
          {puede('reportes.rechazar') && <div className="mt-3"><Boton icono={Undo2} onClick={restaurar} cargando={restaurando}>Restaurar reporte</Boton></div>}
          {errorRestaurar && <p className="mt-2 text-sm font-semibold">{errorRestaurar.message}</p>}
        </Aviso>
      )}
      {r.principal && (
        <Aviso tono="neutro" className="mb-4" icono={Copy} titulo="Es un duplicado">
          El mismo daño ya está registrado en el reporte <Link className="font-semibold text-senal underline" to={`/reportes/${r.principal.id}`}>{idCorto(r.principal.id)}</Link>, que es el que se conserva.
        </Aviso>
      )}
      {r.alertas.length > 0 && puedeValidar && (
        <Aviso tono="aviso" className="mb-4" titulo="Revisa antes de validar">
          <ul className="list-inside list-disc">{r.alertas.map((a) => <li key={a.codigo}>{a.texto}</li>)}</ul>
        </Aviso>
      )}

      <div className="grid grid-cols-1 gap-4 lg:grid-cols-12">
        <div className="space-y-4 lg:col-span-7">
          {fotos.datos ? <VisorFotos fotos={fotos.datos} umbralExif={r.umbral_exif_m} /> : <Cargando />}

          <Seccion titulo="Ubicación" icono={MapPin}>
            <div className="grid grid-cols-1 gap-4 md:grid-cols-[1fr_1.1fr]">
              <div className="h-56 overflow-hidden rounded-control border border-linea">
                <MapaBase className="h-full w-full" centro={[r.latitud, r.longitud]} zoom={17}>
                  {vecinos.map((c) => (
                    <CircleMarker key={c.id} center={[c.latitud, c.longitud]} radius={6} pathOptions={{ color: '#fff', weight: 2, fillColor: colorSev(c.severidad?.nivel), fillOpacity: 0.85 }} eventHandlers={{ click: () => navegar(`/reportes/${c.id}`) }}>
                      <Tooltip className="etiqueta-mapa">{idCorto(c.id)}, a {c.distancia_m} m</Tooltip>
                    </CircleMarker>
                  ))}
                  <CircleMarker center={[r.latitud, r.longitud]} radius={10} pathOptions={{ color: '#1e2328', weight: 3, fillColor: colorSev(r.severidad?.nivel), fillOpacity: 1 }} />
                </MapaBase>
              </div>
              <dl className="grid grid-cols-2 content-start gap-x-4 gap-y-3">
                <Dato etiqueta="Vía o sector" className="col-span-2">{r.via_sector}</Dato>
                <Dato etiqueta="Barrio">{r.barrio}{barrioDistinto && <span className="block text-sm text-[#6b4800]">El ciudadano escribió “{r.barrio_reportado}”</span>}</Dato>
                <Dato etiqueta="Punto de referencia" className="col-span-2">{r.punto_referencia}</Dato>
                <Dato etiqueta="Coordenadas"><span className="num text-sm">{r.latitud}, {r.longitud}</span></Dato>
                <Dato etiqueta="Origen">{FUENTE_UBICACION[r.fuente_ubicacion]}{r.precision_gps_m != null && <span className="block text-sm text-tinta-3">Precisión {numero(r.precision_gps_m, 0)} m</span>}</Dato>
              </dl>
            </div>
            {vecinos.length > 0 && <p className="mt-3 text-sm text-tinta-2">{vecinos.length} {vecinos.length === 1 ? 'reporte está' : 'reportes están'} a menos de 40 m. Tócalos en el mapa para abrirlos.</p>}
          </Seccion>

          <Seccion titulo="Lo que reportó el ciudadano" icono={MessageSquareQuote}>
            {r.descripcion_ciudadano ? <blockquote className="border-l-4 border-demarcacion pl-3 text-md">“{r.descripcion_ciudadano}”</blockquote> : <p className="text-tinta-3">No escribió una descripción.</p>}
            <dl className="mt-4 grid grid-cols-2 gap-x-4 gap-y-3 sm:grid-cols-3">
              <Dato etiqueta="Tipo que indicó">{cat?.tipos_deterioro.find((t) => t.id === r.tipo_deterioro_id)?.nombre ?? 'No indicó'}</Dato>
              <Dato etiqueta="Formulario">{r.estado_completitud === 'completo' ? 'Completo' : <span className="font-semibold text-[#6b4800]">Incompleto</span>}</Dato>
              {r.reportante_detalle && <Dato etiqueta="Reportante">{r.reportante_detalle.nombres} {r.reportante_detalle.apellidos}<span className="block text-sm text-tinta-3">{r.reportante_detalle.reportes} reportes enviados</span></Dato>}
              {r.dispositivo && <Dato etiqueta="Celular">{r.dispositivo.modelo}<span className="block text-sm text-tinta-3">App {r.dispositivo.version_app}</span></Dato>}
            </dl>
          </Seccion>
        </div>

        <div className="space-y-4 lg:col-span-5">
          <Seccion titulo="Sugerencia de la IA" icono={Bot}>
            {!ia ? (
              <p className="text-tinta-2">{{ pendiente: 'La foto está en la cola del servicio de IA.', procesando: 'El servicio de IA está analizando la foto.', error: 'El análisis falló. El reporte se puede validar sin la sugerencia.' }[r.estado_ia] || 'Sin clasificación.'}</p>
            ) : (
              <div className="space-y-3">
                <dl className="grid grid-cols-2 gap-x-4 gap-y-3">
                  <Dato etiqueta="Tipo de daño">{cat?.tipos_deterioro.find((t) => t.id === ia.tipo_deterioro_id)?.nombre}</Dato>
                  <Dato etiqueta="Severidad"><Severidad severidad={cat?.severidades.find((s) => s.id === ia.severidad_id)} /></Dato>
                </dl>
                <Medidor valor={ia.confianza} umbral={r.umbral_ia} etiqueta="Confianza en el tipo" />
                {ia.confianza_severidad != null && <Medidor valor={ia.confianza_severidad} etiqueta="Confianza en la severidad" />}
                <p className="text-sm text-tinta-3">Modelo {ia.version_modelo}, analizado el {fechaHora(ia.procesado_en)}</p>
              </div>
            )}
          </Seccion>

          <Seccion
            titulo="Validación técnica"
            icono={CheckCircle2}
            acciones={r.validacion && puede('reportes.validar') && !revalidar && r.estado !== 'duplicado' && !r.cancelado_en && <Boton tam="sm" icono={RefreshCw} onClick={() => setRevalidar(true)}>Revalidar</Boton>}
          >
            {(puedeValidar || (revalidar && !r.cancelado_en)) && cat ? (
              <>
                {revalidar && <p className="mb-3 text-sm text-tinta-2">La validación nueva queda vigente y la anterior pasa al historial.</p>}
                <FormValidacion r={r} cat={cat} cercanos={cercanos.datos || []} inicial={revalidar ? { ...r.validacion, accion: ACCION_DE_DECISION[r.validacion.decision] || 'aprobar' } : null} alGuardar={(d) => { setRevalidar(false); setAviso(null); if (d === 'rechazado') navegar('/reportes?estado=rechazado'); }} />
                {revalidar && <Boton variante="fantasma" className="mt-2 w-full" onClick={() => setRevalidar(false)}>Cancelar</Boton>}
              </>
            ) : r.validacion && validaciones.datos?.[0] ? (
              <>
                <ResumenValidacion v={validaciones.datos.find((v) => v.es_vigente) || validaciones.datos[0]} cat={cat} />
                {validaciones.datos.length > 1 && <p className="mt-3 text-sm text-tinta-3">Hay {validaciones.datos.length - 1} validación anterior en el historial.</p>}
              </>
            ) : (
              <p className="text-tinta-2">{r.cancelado_en ? 'No se valida: el ciudadano lo canceló.' : 'Todavía no tiene validación técnica.'}{!puede('reportes.validar') && !r.cancelado_en && ' Solo un responsable técnico puede validarlo.'}</p>
            )}
          </Seccion>

          {r.estado === 'aprobado' && (
            <Seccion titulo="Prioridad y obra" icono={ListOrdered} acciones={puede('priorizacion.asignar') && <Boton tam="sm" variante={r.prioridad ? 'secundario' : 'primario'} onClick={() => setPriorizar(true)}>{r.prioridad ? 'Cambiar prioridad' : 'Asignar prioridad'}</Boton>}>
              <dl className="grid grid-cols-2 gap-x-4 gap-y-3">
                <Dato etiqueta="Prioridad"><Prioridad prioridad={r.prioridad} /></Dato>
                <Dato etiqueta="Puntaje">{r.priorizacion?.puntaje != null ? `${numero(r.priorizacion.puntaje, 1)} de 100` : null}</Dato>
                <Dato etiqueta="Tipo de vía">{r.tipo_via?.nombre}</Dato>
                <Dato etiqueta="Intervención">
                  {r.intervencion ? <Link to={`/intervenciones/${r.intervencion.id}`} className="font-semibold text-senal hover:underline">{r.intervencion.codigo}</Link> : 'Sin asignar'}
                </Dato>
              </dl>
              {!r.intervencion && puede('intervenciones.programar') && r.prioridad && (
                <BotonEnlace to={`/intervenciones?nueva=${r.id}`} className="mt-4 w-full" icono={HardHat}>Programar intervención</BotonEnlace>
              )}
              {r.intervencion && <div className="mt-3"><EstadoIntervencion estado={r.intervencion.estado} /></div>}
            </Seccion>
          )}

          {r.duplicados?.length > 0 && (
            <Seccion titulo="Duplicados de este reporte" icono={Copy}>
              <ul className="space-y-1">
                {r.duplicados.map((d) => <li key={d.id}><Link className="inline-flex items-center gap-1 font-semibold text-senal hover:underline" to={`/reportes/${d.id}`}><span className="num">{idCorto(d.id)}</span><ArrowRight className="h-3.5 w-3.5" aria-hidden /></Link> <span className="text-sm text-tinta-3">capturado el {fecha(d.capturado_en)}</span></li>)}
              </ul>
            </Seccion>
          )}

          <Seccion titulo="Historial" icono={History}>
            {eventos.length ? <Linea eventos={eventos} /> : <Cargando filas={2} />}
          </Seccion>
        </div>
      </div>

      {priorizar && <PanelPriorizar reporte={r} abierto={priorizar} alCerrar={() => setPriorizar(false)} />}
    </div>
  );
}
