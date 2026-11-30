import { useEffect, useState } from 'react';
import { useConsulta, useAccion, useCatalogos, useCambiosSinGuardar } from '../controllers/useConsulta.js';
import { PanelLateral, Boton, Campo, Selector, Aviso, Cargando, Prioridad, useAvisos } from './ui/ui.jsx';
import { prioridadSugerida, PESOS } from '../models/priorizacion.model.js';
import { numero, idCorto } from '../models/formato.js';

const NOMBRES = { severidad: 'Severidad validada', area: 'Área del daño', concentracion: 'Reportes cercanos (30 m)', tipo_via: 'Tipo de vía' };

export default function PanelPriorizar({ reporte, abierto, alCerrar }) {
  const cat = useCatalogos();
  const avisar = useAvisos();
  const { ejecutar, enviando, errorGeneral, erroresCampo } = useAccion(['prioridad_id']);
  const { datos: pts } = useConsulta(abierto ? `reportes/${reporte.id}/puntaje` : null, undefined, { activo: abierto });
  const [prioridad, setPrioridad] = useState('');
  const [justificacion, setJustificacion] = useState('');
  const sugerida = pts ? cat?.prioridades.find((p) => p.codigo === prioridadSugerida(pts.total)) : null;
  useEffect(() => { if (sugerida && !prioridad) setPrioridad(String(sugerida.id)); }, [sugerida]); // eslint-disable-line react-hooks/exhaustive-deps
  const cambia = sugerida && prioridad && Number(prioridad) !== sugerida.id;
  const faltaJustificacion = cambia && !justificacion.trim();

  useCambiosSinGuardar({ prioridad, justificacion });
  const guardar = async () => {
    if (faltaJustificacion) return;
    await ejecutar((api) => api.post(`reportes/${reporte.id}/priorizacion`, { prioridad_id: Number(prioridad), puntaje: pts.total, criterios: pts.criterios, justificacion }));
    avisar(`Prioridad asignada al reporte ${idCorto(reporte.id)}`);
    alCerrar();
  };

  const valor = (k, c) => ({
    severidad: c.nivel ? ['', 'Baja', 'Media', 'Alta'][c.nivel] : 'Sin dato',
    area: `${numero(c.m2, 2)} m²`,
    concentracion: `${c.reportes} ${c.reportes === 1 ? 'reporte' : 'reportes'}`,
    tipo_via: c.nivel ? ['', 'Local', 'Colectora', 'Arterial'][c.nivel] : 'Sin dato',
  }[k]);

  return (
    <PanelLateral
      abierto={abierto}
      alCerrar={alCerrar}
      titulo={`Asignar prioridad al reporte ${idCorto(reporte.id)}`}
      descripcion={`${reporte.tipo_deterioro?.nombre || 'Daño'} en ${reporte.barrio}. ${reporte.prioridad ? `Prioridad actual: ${reporte.prioridad.nombre.toLowerCase()}.` : 'Aún no tiene prioridad.'}`}
      pie={<><Boton onClick={alCerrar}>Cancelar</Boton><Boton variante="primario" onClick={guardar} cargando={enviando} disabled={!pts || faltaJustificacion}>Asignar prioridad</Boton></>}
    >
      {!pts || !cat ? <Cargando /> : (
        <div className="space-y-5">
          <div>
            <h3 className="mb-2 font-bold">Puntaje sugerido</h3>
            <table className="tabla">
              <thead><tr><th>Criterio</th><th>Valor</th><th className="text-right">Aporte</th></tr></thead>
              <tbody>
                {Object.keys(NOMBRES).map((k) => (
                  <tr key={k}>
                    <td>{NOMBRES[k]}<span className="block text-xs text-tinta-3">hasta {PESOS[k]} puntos</span></td>
                    <td>{valor(k, pts.criterios[k])}</td>
                    <td className="num text-right font-semibold">{numero(pts.criterios[k].aporte, 1)}</td>
                  </tr>
                ))}
                <tr><td colSpan={2} className="font-bold">Total</td><td className="num text-right text-lg font-extrabold">{numero(pts.total, 1)}</td></tr>
              </tbody>
            </table>
            <p className="mt-2 text-xs text-tinta-3">Pesos de ejemplo del prototipo. El equipo debe definir la fórmula definitiva.</p>
          </div>
          <div className="rounded-panel border border-linea bg-[#f6f7f6] p-3">
            <p className="text-sm text-tinta-2">Con {numero(pts.total, 1)} puntos, la prioridad sugerida es</p>
            <div className="mt-1 text-md"><Prioridad prioridad={sugerida} /></div>
          </div>
          <Campo etiqueta="Prioridad" error={erroresCampo.prioridad_id}>
            {(p) => <Selector {...p} valor={prioridad} onCambio={setPrioridad} opciones={[...cat.prioridades].reverse().map((x) => ({ valor: String(x.id), texto: x.nombre }))} />}
          </Campo>
          <Campo etiqueta="Justificación" opcional={!cambia} error={faltaJustificacion ? 'Explica por qué no usas la prioridad sugerida.' : null} ayuda="Queda en el historial de priorización.">
            {(p) => <textarea {...p} rows={3} className="control" value={justificacion} onChange={(e) => setJustificacion(e.target.value)} placeholder="Por ejemplo: vía de acceso al hospital." />}
          </Campo>
          {errorGeneral && <Aviso tono="critico">{errorGeneral.message}</Aviso>}
        </div>
      )}
    </PanelLateral>
  );
}
