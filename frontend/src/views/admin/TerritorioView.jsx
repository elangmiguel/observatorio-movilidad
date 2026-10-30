import { useMemo, useState } from 'react';
import { Search } from 'lucide-react';
import { useConsulta, useAccion } from '../../controllers/useConsulta.js';
import { Encabezado, Chip, Cargando, ErrorCarga, Aviso, Vacio, useAvisos } from '../../components/ui/ui.jsx';
import { entero } from '../../models/formato.js';
import { coincide } from '../../services/geocodificador.js';

// Barrios de Girardot. Cada reporte se asigna a su barrio según la ubicación de la foto.
export default function TerritorioView() {
  const barrios = useConsulta('barrios');
  const avisar = useAvisos();
  const { ejecutar } = useAccion();
  const [q, setQ] = useState('');
  const [orden, setOrden] = useState('reportes');
  const lista = useMemo(() => (barrios.datos || [])
    .filter((b) => !q.trim() || coincide(b.nombre, q.trim()) || coincide(b.codigo, q.trim()))
    .sort((a, b) => (orden === 'reportes' ? (b.reportes || 0) - (a.reportes || 0) : 0) || a.nombre.localeCompare(b.nombre, 'es')), [barrios.datos, q, orden]);

  if (barrios.error) return <ErrorCarga error={barrios.error} />;
  if (!barrios.datos) return <Cargando filas={6} />;
  const activos = barrios.datos.filter((b) => b.activo !== false).length;
  const alternar = async (fila) => {
    await ejecutar((a) => a.patch(`barrios/${fila.id}`, { activo: !fila.activo }));
    avisar(`${fila.nombre}: ${!fila.activo ? 'se vuelve a ofrecer' : 'ya no se ofrece'} en los filtros`);
  };

  return (
    <div>
      <Encabezado titulo="Barrios" descripcion="Los barrios de Girardot con los que se agrupan los reportes. Un barrio inactivo deja de aparecer en filtros, pero sus reportes se conservan." />
      <Aviso tono="aviso" className="mb-4" titulo="Límites de cada barrio">El barrio de un reporte lo asigna la base de datos con el polígono del barrio. Antes de producción hay que cargar los polígonos oficiales del municipio.</Aviso>
      <section className="panel" aria-label="Barrios">
        <header className="flex flex-wrap items-center gap-3 border-b border-linea p-3">
          <div className="relative min-w-[220px] flex-1">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-tinta-3" aria-hidden />
            <input className="control pl-9" value={q} onChange={(e) => setQ(e.target.value)} placeholder="Buscar barrio" aria-label="Buscar barrio" />
          </div>
          <label className="flex items-center gap-2 text-sm">Ordenar por
            <select className="control !w-auto !py-1.5" value={orden} onChange={(e) => setOrden(e.target.value)}>
              <option value="reportes">Más reportes</option>
              <option value="nombre">Nombre</option>
            </select>
          </label>
          <p className="ml-auto text-sm text-tinta-2"><span className="num font-semibold text-tinta">{activos}</span> de {barrios.datos.length} activos</p>
        </header>
        {!lista.length ? <Vacio icono={Search} titulo="Ningún barrio coincide">Prueba con otro nombre.</Vacio> : (
          <div className="overflow-x-auto">
            <table className="tabla min-w-[560px]">
              <thead><tr><th>Código</th><th>Barrio</th><th className="text-right">Reportes</th><th>Estado</th></tr></thead>
              <tbody>
                {lista.map((b) => (
                  <tr key={b.id}>
                    <td className="num text-tinta-2">{b.codigo || '—'}</td>
                    <td className="font-semibold">{b.nombre}</td>
                    <td className="num text-right">{entero(b.reportes || 0)}</td>
                    <td>
                      <label className="flex cursor-pointer items-center gap-2">
                        <input type="checkbox" className="h-4 w-4 accent-[#1d5faf]" checked={b.activo !== false} onChange={() => alternar(b)} aria-label={`${b.nombre} activo`} />
                        {b.activo !== false ? <Chip tono="ok">Activo</Chip> : <Chip tono="neutro">Inactivo</Chip>}
                      </label>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </div>
  );
}
