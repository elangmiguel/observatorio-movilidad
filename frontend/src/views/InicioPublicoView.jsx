import { Link } from 'react-router-dom';
import { Camera, Cpu, ClipboardCheck, ListOrdered, HardHat, LayoutGrid, Map as MapIcon, Inbox, BarChart3, ShieldCheck, Smartphone, LogIn, UserPlus } from 'lucide-react';
import { BotonEnlace } from '../components/ui/ui.jsx';
import { Marca, Logos } from './LoginView.jsx';

// Página pública: qué es el observatorio y cómo viaja un reporte. Sin datos (la API exige sesión).
const PASOS = [
  [Camera, 'Un ciudadano reporta', 'Toma la foto del daño con la app móvil. El celular guarda el GPS y envía el reporte cuando hay señal.'],
  [Cpu, 'La IA sugiere', 'El modelo propone el tipo de deterioro y su severidad. Es una sugerencia, no una decisión.'],
  [ClipboardCheck, 'Se valida', 'Un responsable técnico revisa la foto, corrige si hace falta y aprueba, rechaza o marca duplicados.'],
  [ListOrdered, 'Se prioriza', 'El gestor vial ordena los daños aprobados por severidad, área, concentración y tipo de vía.'],
  [HardHat, 'Se repara', 'Mantenimiento ejecuta la obra y carga fotos de antes, durante y después.'],
];

const MODULOS = [
  [LayoutGrid, 'Panorama', 'Cuántos reportes hay, cuántos esperan revisión y qué tan graves son.'],
  [MapIcon, 'Mapa de daños', 'Cada daño en su punto, con buscador de calles y barrios de Girardot.'],
  [Inbox, 'Bandeja de reportes', 'Revisión técnica con la foto, la sugerencia de la IA y los reportes cercanos.'],
  [HardHat, 'Intervenciones', 'Obras programadas, en ejecución y terminadas, con sus evidencias.'],
  [BarChart3, 'Informes', 'Tiempos de respuesta, barrios y vías más afectados, aciertos de la IA.'],
  [ShieldCheck, 'Administración', 'Usuarios, roles, permisos, catálogos y auditoría de cada cambio.'],
];

function Rombo({ n }) {
  return (
    <span className="relative grid h-11 w-11 shrink-0 place-items-center" aria-hidden>
      <span className="absolute inset-1.5 rotate-45 rounded-[4px] bg-demarcacion" />
      <span className="relative text-md font-extrabold text-asfalto">{n}</span>
    </span>
  );
}

export default function InicioPublicoView() {
  return (
    <div className="min-h-screen bg-concreto">
      <header className="asfalto text-white">
        <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-4 px-4 py-5 sm:px-6">
          <Marca />
          <nav className="flex gap-2" aria-label="Acceso">
            <BotonEnlace to="/ingresar" variante="primario" icono={LogIn}>Iniciar sesión</BotonEnlace>
            <Link to="/registro" className="inline-flex items-center gap-2 rounded-control border border-white/30 px-3.5 py-2 font-semibold text-white hover:bg-white/10"><UserPlus className="h-4 w-4" aria-hidden />Crear cuenta</Link>
          </nav>
        </div>
        <div className="mx-auto max-w-6xl px-4 pb-14 pt-10 sm:px-6 sm:pb-20 sm:pt-16">
          <h1 className="max-w-3xl text-[2.3rem] font-extrabold leading-[1.05] text-white sm:text-[3.4rem]">Cada hueco reportado es una vía que se puede reparar.</h1>
          <p className="mt-5 max-w-2xl text-md text-asfalto-texto sm:text-lg">
            El Observatorio de Movilidad de Girardot recibe los daños de la malla vial que reportan los ciudadanos, los valida, los prioriza y sigue cada obra hasta el final.
          </p>
        </div>
        <div className="h-[6px]" aria-hidden style={{ backgroundImage: 'repeating-linear-gradient(to right, #f2b300 0 46px, transparent 46px 74px)' }} />
        <div className="h-8" />
      </header>

      <main className="mx-auto max-w-6xl px-4 sm:px-6">
        <section className="py-14" aria-labelledby="como">
          <h2 id="como" className="text-2xl font-extrabold">Cómo viaja un reporte</h2>
          <ol className="mt-8 grid gap-6 md:grid-cols-5 md:gap-4">
            {PASOS.map(([Icono, titulo, texto], i) => (
              <li key={titulo} className="relative">
                <div className="flex items-center gap-3 md:flex-col md:items-start">
                  <Rombo n={i + 1} />
                  {i < PASOS.length - 1 && <span className="absolute left-[3.25rem] right-0 top-[1.35rem] hidden h-0.5 md:block" style={{ backgroundImage: 'repeating-linear-gradient(to right, #9aa3a8 0 10px, transparent 10px 18px)' }} aria-hidden />}
                  <h3 className="flex items-center gap-2 text-md font-bold md:mt-3"><Icono className="h-4 w-4 text-senal" aria-hidden />{titulo}</h3>
                </div>
                <p className="mt-2 text-sm text-tinta-2 md:pr-2">{texto}</p>
              </li>
            ))}
          </ol>
        </section>

        <section className="border-t border-linea py-14" aria-labelledby="modulos">
          <h2 id="modulos" className="text-2xl font-extrabold">Qué hay en esta página</h2>
          <p className="mt-2 max-w-2xl text-tinta-2">Cada persona ve las secciones que le permite su rol. El ciudadano sigue sus propios reportes; el personal de la Alcaldía gestiona el resto.</p>
          <ul className="mt-8 grid gap-x-8 gap-y-6 sm:grid-cols-2 lg:grid-cols-3">
            {MODULOS.map(([Icono, titulo, texto]) => (
              <li key={titulo} className="flex gap-3">
                <Icono className="mt-1 h-5 w-5 shrink-0 text-tinta-2" aria-hidden />
                <div><h3 className="font-bold">{titulo}</h3><p className="text-sm text-tinta-2">{texto}</p></div>
              </li>
            ))}
          </ul>
        </section>

        <section className="mb-14 flex flex-col items-start gap-4 rounded-panel bg-superficie px-6 py-6 shadow-elevado sm:flex-row sm:items-center" aria-label="La app móvil">
          <Smartphone className="h-8 w-8 shrink-0 text-senal" aria-hidden />
          <p className="flex-1 text-tinta-2"><span className="font-bold text-tinta">Los reportes con foto se hacen desde la app móvil.</span> Esta página no toma fotos: sirve para revisar, decidir y hacer seguimiento.</p>
          <BotonEnlace to="/registro" icono={UserPlus}>Crear cuenta</BotonEnlace>
        </section>
      </main>

      <footer className="border-t border-linea bg-superficie">
        <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-4 px-4 py-6 sm:px-6">
          <Logos className="!px-0 !py-0" />
          <p className="text-sm text-tinta-3">Observatorio de Movilidad Girardot 2026. Proyecto académico, Universidad Piloto de Colombia, Seccional del Alto Magdalena.</p>
        </div>
      </footer>
    </div>
  );
}
