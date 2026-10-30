import { Fragment, useState } from 'react';
import { ChevronDown, ChevronRight } from 'lucide-react';
import { useConsulta } from '../../controllers/useConsulta.js';
import { Encabezado, Selector, Paginacion, Cargando, ErrorCarga } from '../../components/ui/ui.jsx';
import { fechaHora } from '../../models/formato.js';

const ACCIONES = {
  iniciar_sesion: 'Inició sesión', aprobar: 'Aprobó un reporte', corregir: 'Aprobó con correcciones', rechazar: 'Rechazó un reporte', marcar_duplicado: 'Marcó un duplicado',
  abrir_revision: 'Abrió una revisión', priorizar: 'Asignó prioridad', crear: 'Creó un registro', cambiar_estado: 'Cambió un estado', cargar_evidencia: 'Cargó una evidencia',
  aprobar_cuenta: 'Aprobó una cuenta', asignar_rol: 'Cambió roles', invitar_usuario: 'Invitó a un usuario', actualizar: 'Actualizó un registro', clasificar: 'Clasificó una foto',
  sincronizar_permisos: 'Cambió permisos de un rol', exportar: 'Exportó reportes', retirar_reporte: 'Retiró un reporte de una obra',
};

function Json({ v }) {
  if (v == null) return <span className="text-tinta-3">Sin datos</span>;
  return <pre className="num max-h-40 overflow-auto whitespace-pre-wrap rounded-control bg-[#f4f5f5] p-2 text-xs">{JSON.stringify(v, null, 2)}</pre>;
}

export default function AuditoriaView() {
  const [f, setF] = useState({ accion: '', entidad: '' });
  const [pagina, setPagina] = useState(1);
  const [abierta, setAbierta] = useState(null);
  const { datos, error, cargando } = useConsulta('auditoria', { accion: f.accion || undefined, entidad: f.entidad || undefined, page: pagina });
  const set = (k, v) => { setF((x) => ({ ...x, [k]: v })); setPagina(1); };
  return (
    <div>
      <Encabezado titulo="Auditoría" descripcion="Registro de las acciones de los usuarios y de los procesos automáticos. Sirve para reconstruir quién cambió qué y cuándo." />
      <div className="panel">
        <div className="flex flex-wrap gap-2 border-b border-linea p-3">
          <div className="w-64"><Selector valor={f.accion} onCambio={(v) => set('accion', v)} vacio="Todas las acciones" opciones={(datos?.acciones || []).map((a) => ({ valor: a, texto: ACCIONES[a] || a }))} aria-label="Acción" /></div>
          <div className="w-64"><Selector valor={f.entidad} onCambio={(v) => set('entidad', v)} vacio="Todas las tablas" opciones={(datos?.entidades || []).map((e) => ({ valor: e, texto: e }))} aria-label="Tabla" /></div>
        </div>
        {error ? <ErrorCarga error={error} /> : cargando ? <Cargando filas={10} /> : (
          <>
            <div className="overflow-x-auto">
              <table className="tabla min-w-[860px]">
                <thead><tr><th className="w-8" /><th>Fecha</th><th>Quién</th><th>Acción</th><th>Tabla</th><th>Registro</th><th>IP</th></tr></thead>
                <tbody>
                  {datos.data.map((a) => (
                    <Fragment key={a.id}>
                      <tr className="fila-clic" onClick={() => setAbierta(abierta === a.id ? null : a.id)} aria-expanded={abierta === a.id}>
                        <td>{abierta === a.id ? <ChevronDown className="h-4 w-4" aria-hidden /> : <ChevronRight className="h-4 w-4 text-tinta-3" aria-hidden />}</td>
                        <td className="whitespace-nowrap text-sm">{fechaHora(a.creado_en)}</td>
                        <td className="text-sm">{a.usuario || <span className="text-tinta-3">Proceso automático</span>}</td>
                        <td className="text-sm font-semibold">{ACCIONES[a.accion] || a.accion}</td>
                        <td className="num text-sm">{a.entidad}</td>
                        <td className="num text-xs text-tinta-3">{a.entidad_id?.slice(0, 8)}</td>
                        <td className="num text-xs text-tinta-3">{a.direccion_ip || '—'}</td>
                      </tr>
                      {abierta === a.id && (
                        <tr><td /><td colSpan={6} className="bg-[#fafbfa]"><div className="grid gap-3 md:grid-cols-2"><div><p className="etiqueta-campo">Antes</p><Json v={a.datos_anteriores} /></div><div><p className="etiqueta-campo">Después</p><Json v={a.datos_nuevos} /></div></div></td></tr>
                      )}
                    </Fragment>
                  ))}
                </tbody>
              </table>
            </div>
            <Paginacion pagina={datos.current_page} ultima={datos.last_page} total={datos.total} alCambiar={setPagina} unidad="eventos" />
          </>
        )}
      </div>
    </div>
  );
}
