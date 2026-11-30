import { useEffect, useMemo, useRef, useState } from 'react';
import { Save, Undo2, Plus, Pencil, Trash2, Search } from 'lucide-react';
import { useConsulta, useAccion } from '../../controllers/useConsulta.js';
import { useSesion } from '../../controllers/useSesion.jsx';
import { Encabezado, Boton, Campo, Chip, PanelLateral, Cargando, ErrorCarga, Aviso, useAvisos, cx } from '../../components/ui/ui.jsx';
 
// Nombre visible de cada módulo y orden en que se muestran. Un módulo que no esté aquí
// se muestra igual, al final y con su nombre técnico, para que ningún permiso quede oculto.
const MODULOS = { dashboard: 'Panorama', mapa: 'Mapa', reportes: 'Reportes', priorizacion: 'Priorización', intervenciones: 'Intervenciones', administracion: 'Administración' };
const ORDEN_MODULOS = Object.keys(MODULOS);
const nombreModulo = (m) => MODULOS[m] || (m ? m.charAt(0).toUpperCase() + m.slice(1).replace(/_/g, ' ') : 'Otros');
const posicionModulo = (m) => (ORDEN_MODULOS.includes(m) ? ORDEN_MODULOS.indexOf(m) : ORDEN_MODULOS.length);
 
const CODIGO_VALIDO = /^[a-z][a-z0-9_]{2,39}$/;
const aCodigo = (texto) => texto.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, '_').replace(/^_+|_+$/g, '').slice(0, 40);
 
// Búsqueda sin distinguir mayúsculas ni tildes.
const normalizar = (t) => String(t ?? '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
const coincide = (busqueda, ...campos) => {
  const q = normalizar(busqueda).trim();
  return !q || campos.some((c) => normalizar(c).includes(q));
};
 
const firma = (conjunto) => [...(conjunto || [])].sort().join();
const clonar = (o) => Object.fromEntries(Object.entries(o).map(([k, v]) => [k, new Set(v)]));
 
/** Casilla con estado intermedio (para marcar o desmarcar un módulo completo). */
function Casilla({ marcado, parcial = false, ...props }) {
  const ref = useRef(null);
  useEffect(() => { if (ref.current) ref.current.indeterminate = parcial; }, [parcial]);
  return <input ref={ref} type="checkbox" className="h-4 w-4 accent-[#1d5faf]" checked={marcado} {...props} />;
}
 
/** Campo de búsqueda con icono. */
function Buscador({ valor, onCambio, placeholder, etiqueta }) {
  return (
    <div className="relative">
      <Search className="pointer-events-none absolute left-2.5 top-1/2 h-4 w-4 -translate-y-1/2 text-tinta-3" aria-hidden />
      <input type="search" className="control pl-8" value={valor} onChange={(e) => onCambio(e.target.value)} placeholder={placeholder} aria-label={etiqueta} />
    </div>
  );
}
 
// Crear un rol, editar sus datos o eliminarlo. El código no cambia después: lo usan la API y los permisos.
function PanelRol({ rol, alCerrar, alGuardar }) {
  const avisar = useAvisos();
  const { ejecutar, enviando, errorGeneral, erroresCampo } = useAccion(['codigo', 'nombre', 'descripcion', 'activo']);
  const nuevo = !rol;
  const esAdmin = rol?.codigo === 'administrador';
  const [f, setF] = useState({ codigo: rol?.codigo || '', nombre: rol?.nombre || '', descripcion: rol?.descripcion || '', activo: rol?.activo ?? true });
  const [codigoManual, setCodigoManual] = useState(false);
  const [errores, setErrores] = useState({});
  const [confirmando, setConfirmando] = useState(false);
  const set = (k, v) => setF((x) => ({ ...x, [k]: v }));
  const cambiaNombre = (nombre) => setF((x) => ({ ...x, nombre, ...(nuevo && !codigoManual ? { codigo: aCodigo(nombre) } : {}) }));
 
  const guardar = async () => {
    const e = {};
    if (!f.nombre.trim()) e.nombre = 'Escribe el nombre del rol.';
    if (nuevo && !CODIGO_VALIDO.test(f.codigo)) e.codigo = 'Usa de 3 a 40 caracteres: minúsculas, números y guion bajo, empezando por una letra.';
    setErrores(e);
    if (Object.keys(e).length) return;
    const cuerpo = { nombre: f.nombre.trim(), descripcion: f.descripcion.trim() || null };
    let guardado;
    try {
      guardado = nuevo
        ? await ejecutar((a) => a.post('roles', { ...cuerpo, codigo: f.codigo }))
        : await ejecutar((a) => a.patch(`roles/${rol.id}`, { ...cuerpo, ...(esAdmin ? {} : { activo: f.activo }) }));
    } catch { return; } // el error queda en el formulario
    avisar(nuevo ? `Rol «${cuerpo.nombre}» creado. Ahora marca sus permisos.` : 'Rol actualizado');
    alGuardar?.(guardado);
    alCerrar();
  };
 
  const eliminar = async () => {
    if (!confirmando) { setConfirmando(true); return; }
    try {
      await ejecutar((a) => a.delete(`roles/${rol.id}`));
    } catch { setConfirmando(false); return; } // por ejemplo, el rol tiene usuarios: el motivo queda en el formulario
    avisar(`Rol «${rol.nombre}» eliminado`);
    alCerrar();
  };
 
  const err = { ...erroresCampo, ...errores };
  return (
    <PanelLateral abierto alCerrar={alCerrar} titulo={nuevo ? 'Nuevo rol' : `Editar rol: ${rol.nombre}`}
      descripcion={nuevo ? 'El rol se crea sin permisos. Después los marcas y guardas.' : undefined}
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
 
        {!nuevo && !esAdmin && (
          <div className="border-t border-[#e3e6e3] pt-4">
            <p className="font-semibold">Eliminar rol</p>
            <p className="mb-3 text-sm text-tinta-3">
              Solo se puede eliminar un rol que nunca se ha asignado a nadie. Si ya tuvo usuarios, desactívalo: así se conserva el historial.
            </p>
            {confirmando && <Aviso tono="critico" className="mb-3">Se eliminará «{rol.nombre}» con todos sus permisos. Esta acción no se puede deshacer.</Aviso>}
            <div className="flex gap-2">
              <Boton icono={Trash2} onClick={eliminar} cargando={enviando && confirmando}>{confirmando ? 'Confirmar eliminación' : 'Eliminar rol'}</Boton>
              {confirmando && <Boton onClick={() => setConfirmando(false)}>No eliminar</Boton>}
            </div>
          </div>
        )}
      </div>
    </PanelLateral>
  );
}
 
// Roles a la izquierda; permisos del rol elegido a la derecha. Crece hacia abajo, no hacia los lados,
// así que la vista sigue siendo usable aunque se creen muchos roles.
export default function RolesView() {
  const roles = useConsulta('roles');
  const permisos = useConsulta('permisos');
  const asignados = useConsulta('permisos-rol');
  const avisar = useAvisos();
  const { puede } = useSesion();
  const puedeMatriz = puede('roles.gestionar');       // marcar qué permisos tiene cada rol
  const puedeRoles = puede('roles.crear_editar');     // crear, editar y eliminar roles
  const { ejecutar, enviando, error } = useAccion();
 
  const [matriz, setMatriz] = useState(null);
  const [panel, setPanel] = useState(null);           // 'nuevo' | fila de rol | null
  const [seleccion, setSeleccion] = useState(null);   // id del rol elegido
  const [buscarRol, setBuscarRol] = useState('');
  const [buscarPermiso, setBuscarPermiso] = useState('');
  const [verInactivos, setVerInactivos] = useState(false);
  const [soloMarcados, setSoloMarcados] = useState(false);
 
  const original = useMemo(() => {
    if (!asignados.datos || !permisos.datos) return null;
    const m = {};
    for (const pr of asignados.datos) (m[pr.rol_id] ||= new Set()).add(permisos.datos.find((p) => p.id === pr.permiso_id)?.codigo);
    return m;
  }, [asignados.datos, permisos.datos]);
 
  // La matriz solo se rehace cuando los permisos guardados cambian de verdad; una recarga en segundo plano
  // (por ejemplo, después de crear o editar un rol) no puede borrar las casillas que el usuario ya marcó.
  const previo = useRef(null);
  useEffect(() => {
    if (!original) return;
    const nuevaFirma = JSON.stringify(Object.entries(original).map(([k, v]) => [k, [...v].sort()]).sort());
    if (nuevaFirma === previo.current?.firma) return;
    setMatriz((actual) => {
      const nueva = clonar(original);
      if (actual && previo.current) {
        for (const [rolId, marcados] of Object.entries(actual)) {
          if (firma(marcados) !== firma(previo.current.valor[rolId])) nueva[rolId] = marcados; // cambios sin guardar: se conservan
        }
      }
      return nueva;
    });
    previo.current = { firma: nuevaFirma, valor: clonar(original) };
  }, [original]);
 
  // Si el rol elegido desaparece (eliminado) o aún no hay ninguno, se elige el primero activo.
  useEffect(() => {
    if (!roles.datos?.length) return;
    if (!roles.datos.some((r) => r.id === seleccion)) {
      setSeleccion((roles.datos.find((r) => r.activo !== false) || roles.datos[0]).id);
    }
  }, [roles.datos, seleccion]);
 
  const listaRoles = useMemo(
    () => (roles.datos || []).filter((r) => (verInactivos || r.activo !== false || r.id === seleccion) && coincide(buscarRol, r.nombre, r.codigo, r.descripcion)),
    [roles.datos, verInactivos, buscarRol, seleccion],
  );
 
  if (roles.error || permisos.error || asignados.error) return <ErrorCarga error={roles.error || permisos.error || asignados.error} />;
  if (!matriz || !roles.datos || !permisos.datos) return <Cargando filas={10} />;
 
  const cambiados = roles.datos.filter((r) => firma(original[r.id]) !== firma(matriz[r.id]));
  const rol = roles.datos.find((r) => r.id === seleccion) || null;
  const marcados = (rol && matriz[rol.id]) || new Set();
  const inactivos = roles.datos.filter((r) => r.activo === false).length;
 
  const admin = roles.datos.find((r) => r.codigo === 'administrador');
  const quitaGestion = admin && !matriz[admin.id]?.has('roles.gestionar');
 
  const alternar = (codigo) => setMatriz((m) => {
    const n = { ...m, [rol.id]: new Set(m[rol.id] || []) };
    n[rol.id].has(codigo) ? n[rol.id].delete(codigo) : n[rol.id].add(codigo);
    return n;
  });
  const alternarGrupo = (lista) => setMatriz((m) => {
    const actual = new Set(m[rol.id] || []);
    const todos = lista.every((p) => actual.has(p.codigo));
    lista.forEach((p) => (todos ? actual.delete(p.codigo) : actual.add(p.codigo)));
    return { ...m, [rol.id]: actual };
  });
 
  const guardar = async () => {
    await ejecutar(async (api) => { for (const r of cambiados) await api.put(`roles/${r.id}/permisos`, { permisos: [...matriz[r.id]] }); });
    avisar(`Permisos actualizados en ${cambiados.length} ${cambiados.length === 1 ? 'rol' : 'roles'}`);
  };
 
  // Permisos visibles del rol elegido, agrupados por módulo.
  const visibles = permisos.datos.filter((p) => coincide(buscarPermiso, p.nombre, p.codigo, p.descripcion, nombreModulo(p.modulo)) && (!soloMarcados || marcados.has(p.codigo)));
  const modulos = [...new Set(permisos.datos.map((p) => p.modulo))].sort((a, b) => posicionModulo(a) - posicionModulo(b) || String(a).localeCompare(String(b)));
  const grupos = modulos.map((m) => [m, visibles.filter((p) => p.modulo === m)]).filter(([, lista]) => lista.length);
 
  return (
    <div>
      <Encabezado
        titulo="Roles y permisos"
        descripcion={`Elige un rol para ver y cambiar sus permisos. Un usuario con varios roles suma los permisos de todos.${puedeMatriz ? '' : ' Tu cuenta puede administrar roles, pero no cambiar sus permisos.'}`}
        acciones={<>
          {puedeRoles && <Boton icono={Plus} onClick={() => setPanel('nuevo')} disabled={cambiados.length > 0} title={cambiados.length > 0 ? 'Guarda o descarta los cambios de permisos antes de crear un rol' : undefined}>Nuevo rol</Boton>}
          {puedeMatriz && cambiados.length > 0 && <>
            <Boton icono={Undo2} onClick={() => setMatriz(clonar(original))}>Descartar</Boton>
            <Boton variante="primario" icono={Save} onClick={guardar} cargando={enviando} disabled={quitaGestion}>Guardar {cambiados.length} {cambiados.length === 1 ? 'rol' : 'roles'}</Boton>
          </>}
        </>}
      />
      {quitaGestion && <Aviso tono="critico" className="mb-4">El administrador no puede perder el permiso de gestionar roles: nadie podría volver a cambiarlos.</Aviso>}
      {error && <Aviso tono="critico" className="mb-4">{error.message}</Aviso>}
 
      <div className="grid gap-4 lg:grid-cols-[300px_minmax(0,1fr)]">
        {/* Roles */}
        <aside className="panel space-y-3 p-3 lg:sticky lg:top-4 lg:self-start">
          <Buscador valor={buscarRol} onCambio={setBuscarRol} placeholder="Buscar rol" etiqueta="Buscar rol por nombre o código" />
          {inactivos > 0 && (
            <label className="flex cursor-pointer items-center gap-2 text-sm text-tinta-2">
              <input type="checkbox" className="h-4 w-4 accent-[#1d5faf]" checked={verInactivos} onChange={(e) => setVerInactivos(e.target.checked)} />
              Mostrar inactivos ({inactivos})
            </label>
          )}
          <nav aria-label="Roles" className="max-h-[60vh] space-y-1 overflow-y-auto">
            {listaRoles.length === 0 && <p className="px-2 py-4 text-sm text-tinta-3">Ningún rol coincide con la búsqueda.</p>}
            {listaRoles.map((r) => {
              const activo = r.id === seleccion;
              return (
                <button key={r.id} type="button" onClick={() => setSeleccion(r.id)} aria-current={activo ? 'true' : undefined}
                  className={cx('w-full rounded-md px-3 py-2 text-left transition-colors hover:bg-[#f6f7f6]', activo && 'bg-[#e8f0fa] hover:bg-[#e8f0fa]')}>
                  <span className="flex items-center justify-between gap-2">
                    <span className={cx('font-semibold', r.activo === false && 'text-tinta-3 line-through')}>{r.nombre}</span>
                    <span className="flex shrink-0 gap-1">
                      {cambiados.includes(r) && <Chip>Sin guardar</Chip>}
                      {r.activo === false && <Chip>Inactivo</Chip>}
                    </span>
                  </span>
                  <span className="num block text-xs text-tinta-3">{r.codigo} · {(matriz[r.id]?.size ?? 0)} permisos</span>
                </button>
              );
            })}
          </nav>
        </aside>
 
        {/* Permisos del rol elegido */}
        <section className="panel p-4" aria-label="Permisos del rol">
          {!rol ? (
            <p className="py-8 text-center text-tinta-3">Elige un rol de la lista.</p>
          ) : (
            <>
              <div className="mb-4 flex flex-wrap items-start justify-between gap-3">
                <div className="min-w-0">
                  <h2 className="flex flex-wrap items-center gap-2 text-lg font-bold">
                    {rol.nombre}
                    {rol.activo === false && <Chip>Inactivo</Chip>}
                  </h2>
                  <p className="num text-xs text-tinta-3">{rol.codigo}</p>
                  {rol.descripcion && <p className="mt-1 text-sm text-tinta-2">{rol.descripcion}</p>}
                </div>
                {puedeRoles && <Boton icono={Pencil} tam="sm" onClick={() => setPanel(rol)}>Editar rol</Boton>}
              </div>
 
              <div className="mb-4 flex flex-wrap items-center gap-3">
                <div className="min-w-[220px] flex-1">
                  <Buscador valor={buscarPermiso} onCambio={setBuscarPermiso} placeholder="Buscar permiso" etiqueta="Buscar permiso por nombre, código o módulo" />
                </div>
                <label className="flex cursor-pointer items-center gap-2 text-sm text-tinta-2">
                  <input type="checkbox" className="h-4 w-4 accent-[#1d5faf]" checked={soloMarcados} onChange={(e) => setSoloMarcados(e.target.checked)} />
                  Solo los que tiene ({marcados.size})
                </label>
              </div>
 
              {grupos.length === 0 && <p className="py-6 text-center text-sm text-tinta-3">Ningún permiso coincide con la búsqueda.</p>}
 
              <div className="space-y-4">
                {grupos.map(([m, lista]) => {
                  const enGrupo = lista.filter((p) => marcados.has(p.codigo)).length;
                  return (
                    <fieldset key={m} className="rounded-md border border-[#e3e6e3]">
                      <legend className="sr-only">{nombreModulo(m)}</legend>
                      <div className="flex items-center justify-between gap-2 rounded-t-md bg-[#f6f7f6] px-3 py-2">
                        <label className="flex cursor-pointer items-center gap-2 text-sm font-bold text-tinta-2">
                          <Casilla marcado={enGrupo === lista.length} parcial={enGrupo > 0 && enGrupo < lista.length}
                            disabled={!puedeMatriz} onChange={() => alternarGrupo(lista)} aria-label={`Marcar todos los permisos de ${nombreModulo(m)}`} />
                          {nombreModulo(m)}
                        </label>
                        <span className="num text-xs text-tinta-3">{enGrupo} de {lista.length}</span>
                      </div>
                      <ul className="divide-y divide-[#eef0ee]">
                        {lista.map((p) => (
                          <li key={p.id}>
                            <label className={cx('flex items-start gap-3 px-3 py-2', puedeMatriz && 'cursor-pointer hover:bg-[#fafbfa]')}>
                              <Casilla marcado={marcados.has(p.codigo)} disabled={!puedeMatriz} onChange={() => alternar(p.codigo)} className="mt-0.5 h-4 w-4 accent-[#1d5faf]" />
                              <span className="min-w-0">
                                <span className="block font-semibold">{p.nombre}</span>
                                <span className="num block text-xs text-tinta-3">{p.codigo}</span>
                                {p.descripcion && <span className="block text-sm text-tinta-3">{p.descripcion}</span>}
                              </span>
                            </label>
                          </li>
                        ))}
                      </ul>
                    </fieldset>
                  );
                })}
              </div>
            </>
          )}
        </section>
      </div>
 
      {panel && (
        <PanelRol key={panel === 'nuevo' ? 'nuevo' : panel.id} rol={panel === 'nuevo' ? null : panel}
          alCerrar={() => setPanel(null)}
          alGuardar={(r) => { if (r?.id) setSeleccion(r.id); }} />
      )}
    </div>
  );
}
 
