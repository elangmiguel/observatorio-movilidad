import { useMemo, useState } from 'react';
import { Download, Printer } from 'lucide-react';
import { useSesion } from '../controllers/useSesion.jsx';
import { modo } from '../config.js';
import { useConsulta } from '../controllers/useConsulta.js';
import { api } from '../services/api.js';
import { Encabezado, Selector, Boton, Cargando, ErrorCarga, Rombo, useAvisos } from '../components/ui/ui.jsx';
import { Grafico, SEV, BarrasH, Columnas, AZUL } from '../components/charts/graficos.jsx';
import { descargarCSV } from './ReportesView.jsx';
import { entero, numero, pesos, porcentaje } from '../models/formato.js';

const PERIODOS = [{ valor: '30', texto: 'Últimos 30 días' }, { valor: '90', texto: 'Últimos 90 días' }, { valor: 'todo', texto: 'Desde el inicio' }];
const duracion = (h) => (h == null ? 'Sin datos' : h < 48 ? `${numero(h, h < 10 ? 1 : 0)} h` : `${numero(h / 24, 1)} días`);

function Tiempo({ titulo, valor, detalle }) {
  const sinHistorial = valor == null && modo.esReal;
  return (
    <div className="px-5 py-4">
      <p className="text-sm text-tinta-2">{titulo}</p>
      <p className="mt-1 text-xl font-bold">{duracion(valor)}</p>
      <p className="text-sm text-tinta-3">{sinHistorial ? 'El backend todavía no guarda el historial de estados del reporte (reportes_historial).' : detalle}</p>
    </div>
  );
}

export default function InformesView() {
  const { puede, perfil } = useSesion();
  const avisar = useAvisos();
  const [periodo, setPeriodo] = useState('todo');
  const query = useMemo(() => (periodo === 'todo' ? {} : { desde: new Date(Date.now() - Number(periodo) * 86400000).toISOString() }), [periodo]);
  const { datos: d, error } = useConsulta('informes/resumen', query);
  const [exp, setExp] = useState(null);

  const exportarIntervenciones = async () => {
    setExp('int');
    try {
      const r = await api.get('intervenciones');
      descargarCSV(`intervenciones_${new Date().toISOString().slice(0, 10)}.csv`, r.data.map((i) => ({
        codigo: i.codigo, tipo: i.tipo.codigo, estado: i.estado, reportes: i.reportes.length, barrios: [...new Set(i.reportes.map((x) => x.barrio))].join(' / '),
        fecha_programada_inicio: i.fecha_programada_inicio, fecha_programada_fin: i.fecha_programada_fin, fecha_inicio_real: i.fecha_inicio_real, fecha_fin_real: i.fecha_fin_real,
        responsable: i.responsable, ejecutor: i.ejecutor, costo_estimado: i.costo_estimado, costo_real: i.costo_real, area_intervenida_m2: i.area_intervenida_m2,
      })));
      avisar(`${r.data.length} intervenciones exportadas`);
    } catch (e) { avisar(e.message, 'error'); } finally { setExp(null); }
  };

  if (error) return <ErrorCarga error={error} />;
  const maxBarrio = d ? Math.max(1, ...d.barrios.map((c) => c.total)) : 1;
  const MESES = ['ene', 'feb', 'mar', 'abr', 'may', 'jun', 'jul', 'ago', 'sept', 'oct', 'nov', 'dic'];
  const totalEst = d?.costos.reduce((s, c) => s + c.estimado_finalizadas, 0) || 0;
  const totalReal = d?.costos.reduce((s, c) => s + c.real, 0) || 0;
  const sinCostos = !!d && d.costos.every((c) => !c.estimado && !c.real);

  return (
    <div>
      <Encabezado
        titulo="Informes"
        descripcion="Cifras para la rendición de cuentas: tiempos de respuesta, dónde se concentran los daños, qué tan bien acierta la IA y cuánto cuestan las obras."
        acciones={
          <>
            <div className="w-44"><Selector valor={periodo} onCambio={setPeriodo} opciones={PERIODOS} aria-label="Periodo" /></div>
            {puede('intervenciones.ver') && <Boton icono={Download} onClick={exportarIntervenciones} cargando={exp === 'int'}>Intervenciones en CSV</Boton>}
            <Boton icono={Printer} onClick={() => window.print()} title="Abre el diálogo de impresión; elige Guardar como PDF">Imprimir o guardar PDF</Boton>
          </>
        }
      />
      <p className="mb-3 hidden text-sm text-tinta-2 print:block">Observatorio de Movilidad de Girardot. Informe generado el {new Date().toLocaleString('es-CO', { dateStyle: 'long', timeStyle: 'short' })} por {perfil?.nombres} {perfil?.apellidos}. Periodo: {PERIODOS.find((p) => p.valor === periodo)?.texto.toLowerCase()}.</p>
      {!d ? <Cargando filas={8} /> : (
        <div className="grid grid-cols-1 gap-4 lg:grid-cols-12">
          <section className="panel lg:col-span-12" aria-label="Tiempos de respuesta">
            <header className="border-b border-linea px-5 py-3"><h2 className="text-md font-bold">Tiempos de respuesta</h2><p className="text-sm text-tinta-2">Mediana desde que el reporte llega al servidor, sobre {entero(d.total)} reportes del periodo.</p></header>
            <div className="grid divide-y divide-linea sm:grid-cols-3 sm:divide-x sm:divide-y-0">
              <Tiempo titulo="Hasta que alguien lo abre" valor={d.tiempos.revision_h} detalle="Recibido a en revisión" />
              <Tiempo titulo="Hasta la decisión técnica" valor={d.tiempos.decision_h} detalle="Recibido a aprobado, rechazado o duplicado" />
              <Tiempo titulo="Hasta que la vía queda reparada" valor={d.tiempos.atencion_h} detalle={`Sobre ${d.tiempos.n_atencion} reportes con obra terminada`} />
            </div>
          </section>

          <Grafico className="lg:col-span-7" titulo="Barrios más afectados, por severidad" descripcion="Los 10 barrios con más reportes vigentes, sin rechazados ni duplicados. Cada barra se divide por severidad."
            tabla={{ columnas: ['Barrio', 'Alta', 'Media', 'Baja', 'Sin clasificar', 'Total'], filas: d.barrios.map((c) => [c.nombre, c.alta, c.media, c.baja, c.sin, c.total]) }}>
            <ul className="space-y-3">
              {d.barrios.map((c) => (
                <li key={c.barrio_id} className="grid grid-cols-[150px_1fr_auto] items-center gap-3">
                  <span className="truncate text-sm text-tinta-2">{c.nombre}</span>
                  <span className="flex h-2 gap-[2px]" style={{ width: `${(c.total / maxBarrio) * 100}%` }} aria-label={`${c.nombre}: ${c.alta} alta, ${c.media} media, ${c.baja} baja, ${c.sin} sin clasificar`}>
                    {[['alta', c.alta], ['media', c.media], ['baja', c.baja], ['sin_clasificar', c.sin]].filter(([, v]) => v).map(([k, v]) => <span key={k} className="h-full rounded-full" style={{ flexGrow: v, background: SEV[k] }} title={`${v}`} />)}
                  </span>
                  <span className="num text-sm"><span className="font-semibold">{c.total}</span> <span className="text-tinta-3">({c.alta} altas)</span></span>
                </li>
              ))}
            </ul>
            <ul className="mt-4 flex flex-wrap gap-x-4 gap-y-1 text-sm text-tinta-2">
              {[[3, 'Alta'], [2, 'Media'], [1, 'Baja'], [null, 'Sin clasificar']].map(([n, t]) => <li key={t} className="flex items-center gap-1.5"><Rombo nivel={n} tam={15} />{t}</li>)}
            </ul>
          </Grafico>

          <Grafico className="lg:col-span-5" titulo="Aciertos de la IA" descripcion={d.ia.total ? `${porcentaje(d.ia.aciertos / d.ia.total)} de las validaciones coinciden con el tipo que sugirió el modelo.` : 'Compara el tipo validado con el que sugirió el modelo.'}
            tabla={{ columnas: ['Tipo de daño', 'Validados', 'Aciertos'], filas: d.ia.por_tipo.map((t) => [t.tipo, t.total, t.aciertos]) }}>
            {!d.ia.total && <p className="text-sm text-tinta-2">Todavía no hay validaciones para comparar con la IA en este periodo.</p>}
            <ul className="space-y-2.5">
              {d.ia.por_tipo.filter((t) => t.total).sort((a, b) => b.total - a.total).map((t) => {
                const pct = t.total ? t.aciertos / t.total : 0;
                return (
                  <li key={t.tipo} className="grid grid-cols-[130px_1fr_92px] items-center gap-3 text-sm">
                    <span className="truncate text-tinta-2">{t.tipo}</span>
                    <span className="h-2 rounded-full bg-senal-suave"><span className="block h-2 rounded-full bg-senal" style={{ width: `${pct * 100}%` }} /></span>
                    <span className="num whitespace-nowrap text-right"><span className="font-semibold">{porcentaje(pct)}</span> <span className="text-tinta-3">de {t.total}</span></span>
                  </li>
                );
              })}
            </ul>
            <p className="mt-3 text-sm text-tinta-3">El umbral de confianza vigente es {porcentaje(d.umbral_ia)}; por debajo, la IA exige revisión humana.</p>
          </Grafico>

          <Grafico className="lg:col-span-4" titulo="Vías más afectadas" descripcion="Según la vía que escribió el ciudadano en el reporte."
            tabla={{ columnas: ['Vía', 'Reportes', 'Severidad alta'], filas: d.vias.map((v) => [v.via, v.total, v.alta]) }}>
            {d.vias.length ? <BarrasH datos={d.vias.map((v) => ({ clave: v.via, etiqueta: v.via, valor: v.total }))} ancho={110} /> : <p className="text-sm text-tinta-2">Los reportes del periodo no traen la vía escrita.</p>}
          </Grafico>
          <Grafico className="lg:col-span-4" titulo="Por tipo de deterioro" descripcion="Tipo validado; si aún no hay, el sugerido por la IA."
            tabla={{ columnas: ['Tipo', 'Reportes'], filas: d.tipos.map((t) => [t.tipo, t.total]) }}>
            <BarrasH datos={d.tipos.map((t) => ({ clave: t.tipo, etiqueta: t.tipo, valor: t.total }))} ancho={130} />
          </Grafico>
          <Grafico className="lg:col-span-4" titulo="Reportes recibidos por mes" descripcion="Últimos seis meses."
            tabla={{ columnas: ['Mes', 'Reportes'], filas: d.por_mes.map((m) => [m.mes, m.total]) }}>
            <Columnas datos={d.por_mes.map((m) => ({ hasta: `${m.mes}-15`, valor: m.total, etiqueta: MESES[Number(m.mes.slice(5)) - 1] }))} color={AZUL[450]} />
          </Grafico>

          <section className="panel lg:col-span-12" aria-label="Costos por tipo de obra">
            <header className="flex flex-wrap items-end justify-between gap-2 border-b border-linea px-5 py-3">
              <div><h2 className="text-md font-bold">Costos por tipo de obra</h2><p className="text-sm text-tinta-2">{sinCostos ? 'Intervenciones no canceladas. Todavía no hay costos registrados: el backend aún no guarda costo estimado ni real.' : 'Intervenciones no canceladas. El costo real solo existe en las terminadas.'}</p></div>
              {!sinCostos && totalEst > 0 && <p className="text-sm text-tinta-2">Obras terminadas: <span className="num font-semibold text-tinta">{pesos(totalReal)}</span> reales frente a <span className="num">{pesos(totalEst)}</span> estimados</p>}
            </header>
            <div className="overflow-x-auto">
              <table className="tabla min-w-[760px]">
                <thead><tr><th>Tipo de obra</th><th className="text-right">Intervenciones</th><th className="text-right">Terminadas</th><th className="text-right">Estimado total</th><th className="text-right">Real (terminadas)</th><th className="text-right">Diferencia</th><th className="text-right">Área reparada</th></tr></thead>
                <tbody>
                  {d.costos.map((c) => {
                    const dif = c.real && c.estimado_finalizadas ? (c.real - c.estimado_finalizadas) / c.estimado_finalizadas : null;
                    return (
                      <tr key={c.tipo}>
                        <td className="font-semibold">{c.tipo}</td>
                        <td className="num text-right">{c.intervenciones}</td>
                        <td className="num text-right">{c.finalizadas}</td>
                        <td className="num text-right">{c.estimado ? pesos(c.estimado) : '—'}</td>
                        <td className="num text-right">{c.real ? pesos(c.real) : '—'}</td>
                        <td className={`num text-right ${dif > 0.05 ? 'text-[#9e2424]' : ''}`}>{dif == null ? '—' : `${dif > 0 ? '+' : ''}${numero(dif * 100, 0)} %`}</td>
                        <td className="num text-right">{c.area ? `${numero(c.area, 1)} m²` : '—'}</td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </section>
          <p className="text-sm text-tinta-3 lg:col-span-12">{entero(d.exportados)} reportes ya se entregaron a un sistema externo. Exporta la bandeja con sus filtros desde Reportes.</p>
        </div>
      )}
    </div>
  );
}
