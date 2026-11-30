import { useEffect, useMemo, useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { Download, Search, AlertTriangle, Bot, Inbox, FilterX, Undo2 } from 'lucide-react';
import { useSesion } from '../controllers/useSesion.jsx';
import { useConsulta, useCatalogos } from '../controllers/useConsulta.js';
import { api } from '../services/api.js';
import { Encabezado, Pestanas, Selector, Boton, Severidad, EstadoReporte, Paginacion, Cargando, ErrorCarga, Vacio, useAvisos, cx } from '../components/ui/ui.jsx';
import FotoDano from '../components/FotoDano.jsx';
import { fecha, haceCuanto, idCorto, porcentaje } from '../models/formato.js';

const PESTANAS = [
  ['recibido', 'Recibidos'], ['en_revision', 'En revisión'], ['aprobado', 'Aprobados'], ['rechazado', 'Rechazados'], ['duplicado', 'Duplicados'], ['cancelado', 'Cancelados'], ['', 'Todos'],
];
const FUENTE = { validado: null, ia: 'IA', ciudadano: 'Ciudadano' };

export function descargarCSV(nombre, filas) {
  const esc = (v) => {
    if (v == null) return '';
    const t = typeof v === 'object' ? JSON.stringify(v) : String(v);
    return /[",\n;]/.test(t) ? `"${t.replace(/"/g, '""')}"` : t;
  };
  const columnas = Object.keys(filas[0] || {});
  const texto = '﻿' + [columnas.join(','), ...filas.map((f) => columnas.map((c) => esc(f[c])).join(','))].join('\n');
  const url = URL.createObjectURL(new Blob([texto], { type: 'text/csv;charset=utf-8' }));
  const a = document.createElement('a');
  a.href = url;
  a.download = nombre;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export default function ReportesView() {
  const { puede } = useSesion();
  const avisar = useAvisos();
  const navegar = useNavigate();
  const cat = useCatalogos();
  const [params, setParams] = useSearchParams();
  const estado = params.has('estado') ? params.get('estado') : 'recibido';
  const [f, setF] = useState({ q: params.get('q') || '', barrio_id: '', tipo_deterioro_id: '', severidad: '', desde: '', hasta: '', con_alertas: false, orden: 'recibido_desc' });
  const [pagina, setPagina] = useState(1);
  const [exportando, setExportando] = useState(false);
  const [restaurando, setRestaurando] = useState(null);
  useEffect(() => { if (params.get('q') != null) setF((x) => ({ ...x, q: params.get('q') })); }, [params]);
  useEffect(() => setPagina(1), [estado, f]);

  const set = (k, v) => setF((x) => ({ ...x, [k]: v }));
  const query = useMemo(() => {
    const q = { page: pagina, orden: f.orden };
    for (const k of ['q', 'barrio_id', 'tipo_deterioro_id', 'severidad', 'desde', 'hasta']) if (f[k]) q[k] = f[k];
    if (f.con_alertas) q.con_alertas = 1;
    if (estado) q.estado = estado;
    return q;
  }, [f, estado, pagina]);
  const { datos, cargando, error, recargar } = useConsulta('reportes', query);
  const filtrosActivos = ['q', 'barrio_id', 'tipo_deterioro_id', 'severidad', 'desde', 'hasta'].some((k) => f[k]) || f.con_alertas;

  const exportar = async () => {
    setExportando(true);
    try {
      const { todos, page, ...resto } = query;
      const r = await api.get('reportes', { ...resto, todos: 1 });
      if (!r.data.length) { avisar('No hay reportes para exportar con estos filtros', 'error'); return; }
      descargarCSV(`reportes_${new Date().toISOString().slice(0, 10)}.csv`, r.data.map((c) => ({
        id: c.id, codigo_local: c.codigo_local, estado: c.estado, capturado_en: c.capturado_en, recibido_en: c.recibido_en,
        latitud: c.latitud, longitud: c.longitud, barrio: c.barrio, via_sector: c.via_sector, punto_referencia: c.punto_referencia,
        tipo_deterioro: c.tipo_deterioro?.codigo, fuente_tipo: c.fuente_tipo, severidad: c.severidad?.codigo, fuente_severidad: c.fuente_severidad,
        tipo_via: c.tipo_via?.codigo, prioridad: c.prioridad?.codigo, estado_atencion: c.estado_atencion, intervencion: c.intervencion?.codigo,
      })));
      await api.post('reportes/exportar', { ids: r.data.map((c) => c.id) });
      avisar(`${r.data.length} reportes exportados`);
    } catch (e) {
      avisar(e.message || 'No se pudo exportar los reportes.', 'error');
    } finally {
      setExportando(false);
    }
  };

  const puedeRestaurar = puede('reportes.rechazar') && estado === 'rechazado';
  const restaurar = async (c) => {
    if (!window.confirm('¿Restaurar este reporte? Volverá a "En revisión" y reaparecerá en el mapa.')) return;
    setRestaurando(c.id);
    try {
      await api.post(`reportes/${c.id}/restaurar`);
      avisar(`Reporte ${idCorto(c.id)} restaurado: volvió a "En revisión"`);
    } catch (e) {
      avisar(e.message, 'error');
    } finally {
      setRestaurando(null);
    }
  };

  const barrios = (cat?.barrios || []).filter((b) => b.activo !== false).sort((a, b) => a.nombre.localeCompare(b.nombre, 'es'));
  const conteos = datos?.conteos || {};
  const totalTodos = Object.entries(conteos).filter(([k]) => k !== 'cancelado').reduce((s, [, v]) => s + v, 0);

  return (
    <div>
      <Encabezado
        titulo="Reportes"
        descripcion="Bandeja de los reportes que llegan desde la app. Abre uno para revisar la foto, la sugerencia de IA y registrar la validación técnica."
        acciones={puede('reportes.exportar') && <Boton icono={Download} onClick={exportar} cargando={exportando}>Exportar CSV</Boton>}
      />

      <Pestanas
        etiqueta="Estado del reporte"
        valor={estado}
        onCambio={(v) => setParams(v === 'recibido' ? {} : { estado: v }, { replace: true })}
        opciones={PESTANAS.map(([valor, texto]) => ({ valor, texto, cuenta: datos ? (valor ? conteos[valor] || 0 : totalTodos) : null }))}
      />

      <div className="panel mt-4">
        <div className="flex flex-wrap items-end gap-2 border-b border-linea p-3">
          <div className="relative min-w-[220px] flex-[2]">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-tinta-3" aria-hidden />
            <input className="control pl-9" value={f.q} onChange={(e) => set('q', e.target.value)} placeholder="Código, vía, barrio o persona" aria-label="Buscar" />
          </div>
          <div className="min-w-[140px] flex-1"><Selector valor={f.barrio_id} onCambio={(v) => set('barrio_id', v)} vacio="Todos los barrios" opciones={barrios.map((b) => ({ valor: String(b.id), texto: b.nombre }))} aria-label="Barrio" /></div>
          <div className="min-w-[150px] flex-1"><Selector valor={f.tipo_deterioro_id} onCambio={(v) => set('tipo_deterioro_id', v)} vacio="Todo tipo de daño" opciones={(cat?.tipos_deterioro || []).map((t) => ({ valor: String(t.id), texto: t.nombre }))} aria-label="Tipo de daño" /></div>
          <div className="min-w-[130px] flex-1"><Selector valor={f.severidad} onCambio={(v) => set('severidad', v)} vacio="Toda severidad" opciones={[{ valor: 'alta', texto: 'Alta' }, { valor: 'media', texto: 'Media' }, { valor: 'baja', texto: 'Baja' }, { valor: 'sin', texto: 'Sin clasificar' }]} aria-label="Severidad" /></div>
          <div className="w-[150px]"><input type="date" className="control" value={f.desde} onChange={(e) => set('desde', e.target.value)} aria-label="Capturado desde" title="Capturado desde" /></div>
          <div className="w-[150px]"><input type="date" className="control" value={f.hasta} onChange={(e) => set('hasta', e.target.value)} aria-label="Capturado hasta" title="Capturado hasta" /></div>
          <label className="flex h-[38px] cursor-pointer items-center gap-2 rounded-control border border-linea-fuerte px-3 text-sm">
            <input type="checkbox" className="h-4 w-4 accent-[#1d5faf]" checked={f.con_alertas} onChange={(e) => set('con_alertas', e.target.checked)} />Con alertas
          </label>
          <div className="w-[190px]"><Selector valor={f.orden} onCambio={(v) => set('orden', v)} opciones={[{ valor: 'recibido_desc', texto: 'Más recientes primero' }, { valor: 'recibido_asc', texto: 'Más antiguos primero' }, { valor: 'severidad_desc', texto: 'Mayor severidad primero' }]} aria-label="Orden" /></div>
          {filtrosActivos && <Boton variante="fantasma" icono={FilterX} onClick={() => setF((x) => ({ ...x, q: '', barrio_id: '', tipo_deterioro_id: '', severidad: '', desde: '', hasta: '', con_alertas: false }))}>Limpiar</Boton>}
        </div>

        {error ? <ErrorCarga error={error} alReintentar={recargar} /> : cargando ? <Cargando filas={8} /> : !datos.data.length ? (
          <Vacio icono={Inbox} titulo={filtrosActivos ? 'Ningún reporte coincide con los filtros' : estado === 'recibido' ? 'No hay reportes nuevos' : 'No hay reportes en este estado'}>
            {filtrosActivos ? 'Quita algún filtro para ver más resultados.' : estado === 'recibido' ? 'Todo lo que llegó desde la app ya está en revisión o validado.' : null}
          </Vacio>
        ) : (
          <>
            <div className="overflow-x-auto">
              <table className="tabla min-w-[1180px]">
                <thead>
                  <tr>
                    <th className="w-[84px]"><span className="sr-only">Foto</span></th>
                    <th>Reporte</th>
                    <th>Tipo de daño</th>
                    <th>Severidad</th>
                    <th>Ubicación</th>
                    <th>Capturado</th>
                    <th>IA</th>
                    <th>Alertas</th>
                    <th>Estado</th>
                    {puedeRestaurar && <th><span className="sr-only">Acciones</span></th>}
                  </tr>
                </thead>
                <tbody>
                  {datos.data.map((c) => (
                    <tr key={c.id} className="fila-clic" onClick={() => navegar(`/reportes/${c.id}`)} onKeyDown={(e) => e.key === 'Enter' && navegar(`/reportes/${c.id}`)} tabIndex={0} aria-label={`Abrir reporte ${idCorto(c.id)}`}>
                      <td className="py-2">
                        <div className="h-[46px] w-[62px] overflow-hidden rounded-[6px] bg-[#cfd3d1]">{c.foto && <FotoDano id={c.foto.id} tipo={c.foto._demo_tipo} />}</div>
                      </td>
                      <td>
                        <p className="num font-bold">{idCorto(c.id)}</p>
                        <p className="max-w-[150px] truncate text-xs text-tinta-3">{c.reportante}</p>
                      </td>
                      <td className="whitespace-nowrap">
                        <p className="font-semibold">{c.tipo_deterioro?.nombre || <span className="font-normal text-tinta-3">Por clasificar</span>}</p>
                        {FUENTE[c.fuente_tipo] && <p className="text-xs text-tinta-3">{FUENTE[c.fuente_tipo] === 'IA' ? 'Sugerido por la IA' : 'Indicado por el ciudadano'}</p>}
                      </td>
                      <td className="whitespace-nowrap"><Severidad severidad={c.severidad} fuente={c.fuente_severidad} /></td>
                      <td className="max-w-[260px]">
                        <p className="truncate">{c.via_sector || <span className="text-tinta-3">Sin dirección</span>}</p>
                        <p className="truncate text-xs text-tinta-3">{c.barrio || 'Barrio sin asignar'}</p>
                      </td>
                      <td className="whitespace-nowrap">
                        <p>{fecha(c.capturado_en)}</p>
                        <p className="text-xs text-tinta-3">Recibido {haceCuanto(c.recibido_en)}</p>
                      </td>
                      <td className="whitespace-nowrap">
                        {c.estado_ia === 'completado' && c.clasificacion ? (
                          <span className={cx('inline-flex items-center gap-1 text-sm', c.clasificacion.confianza < 0.7 && 'text-[#6b4800]')} title="Confianza del tipo de daño predicho"><Bot className="h-4 w-4" aria-hidden />{porcentaje(c.clasificacion.confianza)}</span>
                        ) : (
                          <span className="text-sm text-tinta-3">{{ pendiente: 'En cola', procesando: 'Analizando', error: 'Falló el análisis' }[c.estado_ia]}</span>
                        )}
                      </td>
                      <td>
                        {c.alertas.length ? (
                          <span className="inline-flex items-center gap-1 whitespace-nowrap text-sm font-semibold text-[#6b4800]" title={c.alertas.map((a) => a.texto).join('. ')}>
                            <AlertTriangle className="h-4 w-4" aria-hidden />{c.alertas.length === 1 ? c.alertas[0].texto : `${c.alertas.length} alertas`}
                          </span>
                        ) : <span className="text-tinta-3">—</span>}
                      </td>
                      <td><EstadoReporte estado={c.estado} cancelado={!!c.cancelado_en} /></td>
                      {puedeRestaurar && (
                        <td onClick={(e) => e.stopPropagation()} onKeyDown={(e) => e.stopPropagation()}>
                          <Boton tam="sm" icono={Undo2} onClick={() => restaurar(c)} cargando={restaurando === c.id}>Restaurar</Boton>
                        </td>
                      )}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <Paginacion pagina={datos.current_page} ultima={datos.last_page} total={datos.total} alCambiar={setPagina} />
          </>
        )}
      </div>
    </div>
  );
}
