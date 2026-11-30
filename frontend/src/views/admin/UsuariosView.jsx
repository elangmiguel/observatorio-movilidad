import { useMemo, useState } from 'react';
import { UserPlus, Search, Hourglass, Check } from 'lucide-react';
import { useConsulta, useAccion, useCatalogos, useCambiosSinGuardar } from '../../controllers/useConsulta.js';
import { useSesion } from '../../controllers/useSesion.jsx';
import { Encabezado, Boton, Campo, Selector, PanelLateral, Chip, Iniciales, Cargando, ErrorCarga, Aviso, useAvisos, cx } from '../../components/ui/ui.jsx';
import { fecha, haceCuanto, fechaHora } from '../../models/formato.js';

function PanelUsuario({ u, roles, alCerrar }) {
  const avisar = useAvisos();
  const { perfil } = useSesion();
  const nuevo = !u;
  const { ejecutar, enviando, errorGeneral, erroresCampo } = useAccion(['nombres', 'apellidos', 'correo', 'roles']);
  const [f, setF] = useState({ nombres: u?.nombres || '', apellidos: u?.apellidos || '', correo: u?.correo || '', telefono: u?.telefono || '', entidad: u?.entidad || '', matricula_profesional: u?.matricula_profesional || '', roles: u?.roles || [], activo: u?.activo ?? true });
  const set = (k, v) => setF((x) => ({ ...x, [k]: v }));
  const esYo = u?.id === perfil.id;
  useCambiosSinGuardar(f);
  const guardar = async () => {
    if (nuevo) {
      await ejecutar((a) => a.post('usuarios', f));
      avisar(`Invitación enviada a ${f.correo}`);
    } else {
      await ejecutar(async (a) => {
        await a.patch(`usuarios/${u.id}`, { nombres: f.nombres, apellidos: f.apellidos, telefono: f.telefono, entidad: f.entidad, matricula_profesional: f.matricula_profesional, activo: f.activo });
        if (JSON.stringify([...f.roles].sort()) !== JSON.stringify([...u.roles].sort())) await a.put(`usuarios/${u.id}/roles`, { roles: f.roles });
      });
      avisar('Usuario actualizado');
    }
    alCerrar();
  };
  const [baja, setBaja] = useState(false);
  // DELETE /api/usuarios/{id}: baja lógica (eliminado_en); la persona deja de poder entrar y conserva su historial.
  const darDeBaja = async () => {
    if (!window.confirm(`¿Dar de baja a ${u.nombres} ${u.apellidos}? No podrá volver a entrar, pero su historial se conserva.`)) return;
    setBaja(true);
    try { await ejecutar((a) => a.delete(`usuarios/${u.id}`)); avisar('Usuario dado de baja'); alCerrar(); } catch { /* el error se muestra en el panel */ } finally { setBaja(false); }
  };
  return (
    <PanelLateral abierto alCerrar={alCerrar} titulo={nuevo ? 'Invitar usuario' : `${u.nombres} ${u.apellidos}`} descripcion={nuevo ? 'La persona recibe un correo de Supabase Auth para crear su contraseña.' : u.correo}
      pie={<>
        {!nuevo && !esYo && <Boton variante="peligro" className="mr-auto" onClick={darDeBaja} cargando={baja}>Dar de baja</Boton>}
        <Boton onClick={alCerrar}>Cancelar</Boton><Boton variante="primario" onClick={guardar} cargando={enviando}>{nuevo ? 'Enviar invitación' : 'Guardar cambios'}</Boton>
      </>}>
      <div className="space-y-4">
        <div className="grid grid-cols-2 gap-3">
          <Campo etiqueta="Nombres" error={erroresCampo.nombres}>{(p) => <input {...p} className="control" value={f.nombres} onChange={(e) => set('nombres', e.target.value)} />}</Campo>
          <Campo etiqueta="Apellidos" error={erroresCampo.apellidos}>{(p) => <input {...p} className="control" value={f.apellidos} onChange={(e) => set('apellidos', e.target.value)} />}</Campo>
        </div>
        {nuevo && <Campo etiqueta="Correo" error={erroresCampo.correo}>{(p) => <input {...p} type="email" className="control" value={f.correo} onChange={(e) => set('correo', e.target.value)} placeholder="nombre@correo.test" />}</Campo>}
        <div className="grid grid-cols-2 gap-3">
          <Campo etiqueta="Teléfono" opcional>{(p) => <input {...p} className="control" value={f.telefono} onChange={(e) => set('telefono', e.target.value)} />}</Campo>
          <Campo etiqueta="Entidad" opcional>{(p) => <input {...p} className="control" value={f.entidad} onChange={(e) => set('entidad', e.target.value)} placeholder="Alcaldía de Girardot" />}</Campo>
        </div>
        <Campo etiqueta="Matrícula profesional" opcional ayuda="Para responsables técnicos; respalda sus validaciones.">{(p) => <input {...p} className="control" value={f.matricula_profesional} onChange={(e) => set('matricula_profesional', e.target.value)} />}</Campo>
        <fieldset>
          <legend className="etiqueta-campo">Roles</legend>
          {erroresCampo.roles && <p className="mb-1 text-sm text-[#9e2424]">{erroresCampo.roles}</p>}
          <div className="space-y-1.5">
            {roles.filter((r) => r.activo !== false || f.roles.includes(r.codigo)).map((r) => (
              <label key={r.codigo} className="flex cursor-pointer items-start gap-2 rounded-control p-1.5 hover:bg-black/[.03]">
                <input type="checkbox" className="mt-0.5 h-4 w-4 accent-[#1d5faf]" checked={f.roles.includes(r.codigo)} onChange={(e) => set('roles', e.target.checked ? [...f.roles, r.codigo] : f.roles.filter((x) => x !== r.codigo))} disabled={esYo && r.codigo === 'administrador'} />
                <span><span className="font-semibold">{r.nombre}</span><span className="block text-sm text-tinta-2">{r.descripcion}</span></span>
              </label>
            ))}
          </div>
          {esYo && <p className="mt-1 text-sm text-tinta-3">No puedes quitarte el rol de administrador a ti mismo.</p>}
        </fieldset>
        {!nuevo && (
          <>
            <label className="flex cursor-pointer items-center gap-2"><input type="checkbox" className="h-4 w-4 accent-[#1d5faf]" checked={f.activo} disabled={esYo} onChange={(e) => set('activo', e.target.checked)} />Cuenta activa <span className="text-sm text-tinta-3">(si se desactiva, no puede entrar pero conserva su historial)</span></label>
            <div>
              <h3 className="etiqueta-campo">Historial de roles</h3>
              <ul className="space-y-1 text-sm">
                {u.asignaciones.map((a) => (
                  <li key={a.id} className={cx(a.revocado_en && 'text-tinta-3')}>
                    {a.rol.nombre}: desde el {fecha(a.asignado_en)}{a.revocado_en ? `, retirado el ${fecha(a.revocado_en)}` : ', vigente'}
                  </li>
                ))}
              </ul>
            </div>
          </>
        )}
        {errorGeneral && <Aviso tono="critico">{errorGeneral.message}</Aviso>}
      </div>
    </PanelLateral>
  );
}

export default function UsuariosView() {
  const { datos, error, cargando } = useConsulta('usuarios');
  const cat = useCatalogos();
  const avisar = useAvisos();
  const { ejecutar } = useAccion();
  const [q, setQ] = useState('');
  const [rol, setRol] = useState('');
  const [panel, setPanel] = useState(null);
  const roles = cat?.roles || [];
  const pendientes = (datos?.data || []).filter((u) => u.pendiente);
  const lista = useMemo(() => (datos?.data || []).filter((u) => !u.pendiente && (!rol || u.roles.includes(rol)) && (!q || `${u.nombres} ${u.apellidos} ${u.correo} ${u.entidad || ''}`.toLowerCase().includes(q.toLowerCase()))), [datos, rol, q]);
  const nombreRol = (c) => roles.find((r) => r.codigo === c)?.nombre || c;

  return (
    <div>
      <Encabezado titulo="Usuarios" descripcion="Personas con acceso al observatorio y sus roles. Los permisos se asignan al rol, no a la persona." acciones={<Boton variante="primario" icono={UserPlus} onClick={() => setPanel('nuevo')}>Invitar usuario</Boton>} />
      {error ? <ErrorCarga error={error} /> : cargando ? <Cargando filas={8} /> : (
        <>
          {pendientes.length > 0 && (
            <section className="panel mb-4 border-[#efd38a]" aria-label="Cuentas por aprobar">
              <header className="flex items-center gap-2 border-b border-linea px-4 py-3"><Hourglass className="h-[18px] w-[18px] text-[#c98500]" aria-hidden /><h2 className="text-md font-bold">Cuentas por aprobar</h2><span className="num rounded-full bg-demarcacion px-2 text-sm font-bold text-asfalto">{pendientes.length}</span></header>
              <ul className="divide-y divide-linea">
                {pendientes.map((u) => (
                  <li key={u.id} className="flex flex-wrap items-center gap-3 px-4 py-3">
                    <Iniciales nombre={`${u.nombres} ${u.apellidos}`} />
                    <div className="min-w-0 flex-1"><p className="font-semibold">{u.nombres} {u.apellidos}</p><p className="text-sm text-tinta-2">{u.correo}. Se registró en la app {haceCuanto(u.creado_en)}.</p></div>
                    <Boton variante="exito" tam="sm" icono={Check} onClick={async () => { await ejecutar((a) => a.post(`usuarios/${u.id}/aprobar`)); avisar(`Cuenta de ${u.nombres} aprobada como ciudadano`); }}>Aprobar como ciudadano</Boton>
                  </li>
                ))}
              </ul>
            </section>
          )}
          <div className="panel">
            <div className="flex flex-wrap items-center gap-2 border-b border-linea p-3">
              <div className="relative min-w-[240px] flex-1"><Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-tinta-3" aria-hidden /><input className="control pl-9" value={q} onChange={(e) => setQ(e.target.value)} placeholder="Nombre, correo o entidad" aria-label="Buscar usuarios" /></div>
              <div className="w-60"><Selector valor={rol} onCambio={setRol} vacio="Todos los roles" opciones={roles.map((r) => ({ valor: r.codigo, texto: r.nombre }))} aria-label="Rol" /></div>
              <p className="ml-auto text-sm text-tinta-2"><span className="num font-semibold text-tinta">{lista.length}</span> usuarios</p>
            </div>
            <div className="overflow-x-auto">
              <table className="tabla min-w-[900px]">
                <thead><tr><th>Persona</th><th>Roles</th><th>Entidad</th><th>Último acceso</th><th className="text-right">Reportes enviados</th><th>Estado</th></tr></thead>
                <tbody>
                  {lista.map((u) => (
                    <tr key={u.id} className="fila-clic" onClick={() => setPanel(u)} tabIndex={0} onKeyDown={(e) => e.key === 'Enter' && setPanel(u)}>
                      <td><div className="flex items-center gap-3"><Iniciales nombre={`${u.nombres} ${u.apellidos}`} /><div><p className="font-semibold">{u.nombres} {u.apellidos}</p><p className="text-xs text-tinta-3">{u.correo}</p></div></div></td>
                      <td><div className="flex flex-wrap gap-1">{u.roles.map((r) => <Chip key={r} tono={r === 'ciudadano' ? 'neutro' : 'info'}>{nombreRol(r)}</Chip>)}</div></td>
                      <td className="text-sm">{u.entidad || '—'}</td>
                      <td className="whitespace-nowrap text-sm" title={fechaHora(u.ultimo_acceso_en)}>{u.ultimo_acceso_en ? haceCuanto(u.ultimo_acceso_en) : 'Nunca'}</td>
                      <td className="num text-right">{u.reportes || '—'}</td>
                      <td>{u.activo ? <Chip tono="ok">Activa</Chip> : <Chip tono="neutro">Desactivada</Chip>}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </>
      )}
      {panel && roles.length > 0 && <PanelUsuario u={panel === 'nuevo' ? null : panel} roles={roles} alCerrar={() => setPanel(null)} />}
    </div>
  );
}
