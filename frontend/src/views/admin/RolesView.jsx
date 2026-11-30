import { useEffect, useMemo, useRef, useState } from 'react';
import { Save, Undo2, Plus, Pencil } from 'lucide-react';
import { useConsulta, useAccion } from '../../controllers/useConsulta.js';
import { useSesion } from '../../controllers/useSesion.jsx';
import { Encabezado, Boton, Campo, Chip, PanelLateral, Cargando, ErrorCarga, Aviso, useAvisos, cx } from '../../components/ui/ui.jsx';

const MODULOS = { dashboard: 'Panorama', mapa: 'Mapa', reportes: 'Reportes', priorizacion: 'Priorización', intervenciones: 'Intervenciones', administracion: 'Administración' };


const CODIGO_VALIDO = /^[a-z][a-z0-9_]{2,39}$/;
const aCodigo = (texto) => texto.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, '_').replace(/^_+|_+$/g, '').slice(0, 40);

// Crear un rol nuevo o editar uno existente. El código no cambia después: lo usan la API y los permisos.
function PanelRol({ rol, alCerrar }) {
  const avisar = useAvisos();
  const { ejecutar, enviando, errorGeneral, erroresCampo } = useAccion(['codigo', 'nombre', 'descripcion', 'activo']);
  const nuevo = !rol;
  const [f, setF] = useState({ codigo: rol?.codigo || '', nombre: rol?.nombre || '', descripcion: rol?.descripcion || '', activo: rol?.activo ?? true });
  const [codigoManual, setCodigoManual] = useState(false);
  const [errores, setErrores] = useState({});
  const set = (k, v) => setF((x) => ({ ...x, [k]: v }));
  const esAdmin = rol?.codigo === 'administrador';
  const cambiaNombre = (nombre) => setF((x) => ({ ...x, nombre, ...(nuevo && !codigoManual ? { codigo: aCodigo(nombre) } : {}) }));
  const guardar = async () => {
    const e = {};
    if (!f.nombre.trim()) e.nombre = 'Escribe el nombre del rol.';
    if (nuevo && !CODIGO_VALIDO.test(f.codigo)) e.codigo = 'Usa de 3 a 40 caracteres: minúsculas, números y guion bajo, empezando por una letra.';
    setErrores(e);
    if (Object.keys(e).length) return;
    const cuerpo = { nombre: f.nombre.trim(), descripcion: f.descripcion.trim() || null };
    try {
      if (nuevo) await ejecutar((a) => a.post('roles', { ...cuerpo, codigo: f.codigo }));
      else await ejecutar((a) => a.patch(`roles/${rol.id}`, { ...cuerpo, ...(esAdmin ? {} : { activo: f.activo }) }));
    } catch { return; } // el error queda en el formulario
    avisar(nuevo ? `Rol «${cuerpo.nombre}» creado. Ahora marca sus permisos en la matriz.` : 'Rol actualizado');
    alCerrar();
  };
  const err = { ...erroresCampo, ...errores };
  return (
    <PanelLateral abierto alCerrar={alCerrar} titulo={nuevo ? 'Nuevo rol' : `Editar rol: ${rol.nombre}`}
      descripcion={nuevo ? 'El rol nace sin permisos. Después los marcas en la matriz y guardas.' : undefined}
      pie={<><Boton onClick={alCerrar}>Cancelar</Boton><Boton variante="primario" icono={Save} onClick={guardar} cargando={enviando}>{nuevo ? 'Crear rol' : 'Guardar cambios'}</Boton></>}>
      <div className="space-y-4">
        <Campo etiqueta="Nombre del rol" error={err.nombre}>{(p) => <input {...p} className="control" value={f.nombre} onChange={(e) => cambiaNombre(e.target.value)} />}</Campo>
        <Campo etiqueta="Código" error={err.codigo} ayuda={nuevo ? 'Minúsculas y guion bajo. No se puede cambiar después: lo usan la API y la app.' : 'El código no cambia: lo usan la API y la app.'}>
          {(p) => <input {...p} className="control num" value={f.codigo} disabled={!nuevo} onChange={(e) => { setCodigoManual(true); set('codigo', e.target.value.toLowerCase().replace(/[^a-z0-9_]/g, '_')); }} />}
        </Campo>
        <Campo etiqueta="Descripción" opcional ayuda="Qué hace este rol dentro del observatorio." error={err.descripcion}>{(p) => <textarea {...p} rows={3} className="control" value={f.descripcion} onChange={(e) => set('descripcion', e.target.value)} />}</Campo>
        {!nuevo && (
          <label className="flex cursor-pointer items-start gap-2">
            <input type="checkbox" className="mt-0.5 h-4 w-4 accent-[#1d5faf]" checked={f.activo} disabled={esAdmin} onChange={(e) => set('activo', e.target.checked)} />
            <span>Rol activo<span className="block text-sm text-tinta-3">{esAdmin ? 'El rol Administrador no se puede desactivar.' : 'Un rol inactivo no se ofrece al asignar usuarios y deja de dar permisos.'}</span></span>
          </label>
        )}
        {err.activo && <Aviso tono="critico">{err.activo}</Aviso>}
        {errorGeneral && <Aviso tono="critico">{errorGeneral.message}</Aviso>}
      </div>
    </PanelLateral>
  );
}

// Matriz de permisos_rol: filas = permisos, columnas = roles.
export default function RolesView() {
  const roles = useConsulta('roles');
  const permisos = useConsulta('permisos');
  const asignados = useConsulta('permisos-rol');
  const avisar = useAvisos();
  const { puede } = useSesion();
  const puedeMatriz = puede('roles.gestionar');       // marcar qué permisos tiene cada rol
  const puedeRoles = puede('roles.crear_editar');     // crear roles nuevos y editar nombre, descripción y estado
  const { ejecutar, enviando, error } = useAccion();
  const [matriz, setMatriz] = useState(null);
  const [panel, setPanel] = useState(null);           // 'nuevo' | fila de rol | null
  const original = useMemo(() => {
    if (!asignados.datos || !permisos.datos) return null;
    const m = {};
    for (const pr of asignados.datos) (m[pr.rol_id] ||= new Set()).add(permisos.datos.find((p) => p.id === pr.permiso_id)?.codigo);
    return m;
  }, [asignados.datos, permisos.datos]);
  const clonar = (o) => Object.fromEntries(Object.entries(o).map(([k, v]) => [k, new Set(v)]));
  // La matriz solo se rehace cuando los permisos guardados cambian de verdad; una recarga en segundo plano
  // (por ejemplo, después de crear o editar un rol) no puede borrar las casillas que el usuario ya marcó.
  const previo = useRef(null);
  useEffect(() => {
    if (!original) return;
    const firma = JSON.stringify(Object.entries(original).map(([k, v]) => [k, [...v].sort()]).sort());
    if (firma === previo.current?.firma) return;
    setMatriz((actual) => {
      const nueva = clonar(original);
      if (actual && previo.current) {
        for (const [rolId, marcados] of Object.entries(actual)) {
          const guardado = [...(previo.current.valor[rolId] || [])].sort().join();
          if ([...marcados].sort().join() !== guardado) nueva[rolId] = marcados; // este rol tenía cambios sin guardar: se conservan
        }
      }
      return nueva;
    });
    previo.current = { firma, valor: clonar(original) };
  }, [original]);

  if (roles.error || permisos.error) return <ErrorCarga error={roles.error || permisos.error} />;
  if (!matriz || !roles.datos || !permisos.datos) return <Cargando filas={10} />;

  const cambiados = roles.datos.filter((r) => {
    const a = [...(original[r.id] || [])].sort().join();
    const b = [...(matriz[r.id] || [])].sort().join();
    return a !== b;
  });
  const alternar = (rolId, codigo) => setMatriz((m) => {
    const n = { ...m, [rolId]: new Set(m[rolId] || []) };
    n[rolId].has(codigo) ? n[rolId].delete(codigo) : n[rolId].add(codigo);
    return n;
  });
  const admin = roles.datos.find((r) => r.codigo === 'administrador');
  const quitaGestion = admin && !matriz[admin.id]?.has('roles.gestionar');
  const guardar = async () => {
    await ejecutar(async (api) => { for (const r of cambiados) await api.put(`roles/${r.id}/permisos`, { permisos: [...matriz[r.id]] }); });
    avisar(`Permisos actualizados en ${cambiados.length} ${cambiados.length === 1 ? 'rol' : 'roles'}`);
  };
  const grupos = Object.keys(MODULOS).map((m) => [m, permisos.datos.filter((p) => p.modulo === m)]);

  return (
    <div>
      <Encabezado
        titulo="Roles y permisos"
        descripcion={`Qué puede hacer cada rol. La API revisa estos permisos en cada servicio; un usuario con varios roles suma los permisos de todos.${puedeMatriz ? '' : ' Tu cuenta puede crear y editar roles, pero no cambiar sus permisos.'}`}
        acciones={<>
          {puedeRoles && <Boton icono={Plus} onClick={() => setPanel('nuevo')} disabled={cambiados.length > 0} title={cambiados.length > 0 ? 'Guarda o descarta los cambios de la matriz antes de crear un rol' : undefined}>Nuevo rol</Boton>}
          {puedeMatriz && cambiados.length > 0 && <><Boton icono={Undo2} onClick={() => setMatriz(clonar(original))}>Descartar</Boton><Boton variante="primario" icono={Save} onClick={guardar} cargando={enviando} disabled={quitaGestion}>Guardar {cambiados.length} {cambiados.length === 1 ? 'rol' : 'roles'}</Boton></>}
        </>}
      />
      {quitaGestion && <Aviso tono="critico" className="mb-4">El administrador no puede perder el permiso de gestionar roles: nadie podría volver a cambiarlos.</Aviso>}
      {error && <Aviso tono="critico" className="mb-4">{error.message}</Aviso>}
      <div className="panel overflow-x-auto">
        <table className="tabla min-w-[900px]">
          <thead>
            <tr>
              <th className="min-w-[240px]">Permiso</th>
              {roles.datos.map((r) => (
                <th key={r.id} className={cx('text-center', cambiados.includes(r) && 'bg-[#fff4d6]')}>
                  <div className="flex flex-col items-center gap-1">
                    <span className={cx(r.activo === false && 'text-tinta-3 line-through')}>{r.nombre}</span>
                    {r.activo === false && <Chip>Inactivo</Chip>}
                    {puedeRoles && <button type="button" className="inline-flex items-center gap-1 text-xs font-semibold text-senal hover:underline" onClick={() => setPanel(r)} aria-label={`Editar rol ${r.nombre}`}><Pencil className="h-3 w-3" aria-hidden />Editar</button>}
                  </div>
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {grupos.map(([m, lista]) => [
              <tr key={m}><td colSpan={roles.datos.length + 1} className="bg-[#f6f7f6] py-1.5 text-sm font-bold text-tinta-2">{MODULOS[m]}</td></tr>,
              ...lista.map((p) => (
                <tr key={p.id}>
                  <td><p className="font-semibold">{p.nombre}</p><p className="num text-xs text-tinta-3">{p.codigo}</p></td>
                  {roles.datos.map((r) => (
                    <td key={r.id} className="text-center">
                      <input type="checkbox" className="h-4 w-4 accent-[#1d5faf]" checked={!!matriz[r.id]?.has(p.codigo)} disabled={!puedeMatriz} onChange={() => alternar(r.id, p.codigo)} aria-label={`${p.nombre} para ${r.nombre}`} />
                    </td>
                  ))}
                </tr>
              )),
            ])}
          </tbody>
        </table>
      </div>
      {panel && <PanelRol key={panel === 'nuevo' ? 'nuevo' : panel.id} rol={panel === 'nuevo' ? null : panel} alCerrar={() => setPanel(null)} />}
    </div>
  );
}
