import { useEffect, useMemo, useState } from 'react';
import { Save, Undo2 } from 'lucide-react';
import { useConsulta, useAccion } from '../../controllers/useConsulta.js';
import { Encabezado, Boton, Cargando, ErrorCarga, Aviso, useAvisos, cx } from '../../components/ui/ui.jsx';

const MODULOS = { dashboard: 'Panorama', mapa: 'Mapa', reportes: 'Reportes', priorizacion: 'Priorización', intervenciones: 'Intervenciones', administracion: 'Administración' };

// Matriz de permisos_rol: filas = permisos, columnas = roles.
export default function RolesView() {
  const roles = useConsulta('roles');
  const permisos = useConsulta('permisos');
  const asignados = useConsulta('permisos-rol');
  const avisar = useAvisos();
  const { ejecutar, enviando, error } = useAccion();
  const [matriz, setMatriz] = useState(null);
  const original = useMemo(() => {
    if (!asignados.datos || !permisos.datos) return null;
    const m = {};
    for (const pr of asignados.datos) (m[pr.rol_id] ||= new Set()).add(permisos.datos.find((p) => p.id === pr.permiso_id)?.codigo);
    return m;
  }, [asignados.datos, permisos.datos]);
  const clonar = (o) => Object.fromEntries(Object.entries(o).map(([k, v]) => [k, new Set(v)]));
  useEffect(() => { if (original) setMatriz(clonar(original)); }, [original]);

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
        descripcion="Qué puede hacer cada rol. La API revisa estos permisos en cada servicio; un usuario con varios roles suma los permisos de todos."
        acciones={cambiados.length > 0 && <><Boton icono={Undo2} onClick={() => setMatriz(clonar(original))}>Descartar</Boton><Boton variante="primario" icono={Save} onClick={guardar} cargando={enviando} disabled={quitaGestion}>Guardar {cambiados.length} {cambiados.length === 1 ? 'rol' : 'roles'}</Boton></>}
      />
      {quitaGestion && <Aviso tono="critico" className="mb-4">El administrador no puede perder el permiso de gestionar roles: nadie podría volver a cambiarlos.</Aviso>}
      {error && <Aviso tono="critico" className="mb-4">{error.message}</Aviso>}
      <div className="panel overflow-x-auto">
        <table className="tabla min-w-[900px]">
          <thead>
            <tr>
              <th className="min-w-[240px]">Permiso</th>
              {roles.datos.map((r) => <th key={r.id} className={cx('text-center', cambiados.includes(r) && 'bg-[#fff4d6]')}>{r.nombre}</th>)}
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
                      <input type="checkbox" className="h-4 w-4 accent-[#1d5faf]" checked={!!matriz[r.id]?.has(p.codigo)} onChange={() => alternar(r.id, p.codigo)} aria-label={`${p.nombre} para ${r.nombre}`} />
                    </td>
                  ))}
                </tr>
              )),
            ])}
          </tbody>
        </table>
      </div>
    </div>
  );
}
