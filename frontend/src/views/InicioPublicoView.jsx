import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { Crosshair, Table2, TrendingUp, Clock, CheckCircle2, Smartphone, LogIn, UserPlus, ArrowDown } from 'lucide-react';
import { BotonEnlace } from '../components/ui/ui.jsx';
import GeovisorPublico from '../components/mapa/GeovisorPublico.jsx';
import { Marca, Logos } from './LoginView.jsx';

// Página pública (sin sesión). Los indicadores salen de GET /api/publico/resumen, que solo devuelve conteos agregados.
const API_BASE = import.meta.env.VITE_API_URL ?? '';
const URL_INDICADORES = `${API_BASE}/api/publico/resumen`;

const ENLACES = [
  ['#proyecto', 'El proyecto'],
  ['#indicadores', 'Indicadores'],
  ['#geovisor', 'Geovisor'],
  ['#metodologia', 'Metodología'],
];

const HECHOS = [
  ['Girardot', 'Territorio de estudio'],
  ['Malla vial', 'Componente observado'],
  ['Datos geográficos', 'Información espacial'],
  ['Transformación digital', 'Enfoque tecnológico'],
];

const PILARES = [
  [Crosshair, 'Conocimiento del territorio', 'Identificación y consulta de información asociada a la red vial urbana.'],
  [Table2, 'Información estructurada', 'Consolidación de reportes e indicadores para su análisis y seguimiento.'],
  [TrendingUp, 'Decisiones basadas en datos', 'Insumos para comprender necesidades y orientar acciones de mejoramiento.'],
];

// [icono, título, clave en la respuesta de la API, nota]
const INDICADORES = [
  [Table2, 'Reportes registrados', 'reportes', 'Daños únicos recibidos, sin duplicados ni rechazados'],
  [Crosshair, 'Reportes del último mes', 'ultimos30Dias', 'Recibidos en los últimos 30 días'],
  [Clock, 'Reportes en seguimiento', 'enSeguimiento', 'Recibidos, en revisión o aprobados'],
  [CheckCircle2, 'Intervenciones terminadas', 'intervencionesTerminadas', 'Obras de reparación concluidas'],
];

const ETAPAS = [
  ['Captura en campo', 'La aplicación móvil permite registrar información vial desde el territorio y enviarla al observatorio.'],
  ['Almacenamiento y procesamiento', 'La información se integra en la base de datos y en los servicios que ya soportan la operación del proyecto.'],
  ['Consulta y visualización', 'Los indicadores y el geovisor presentan la información de forma comprensible para la comunidad y los actores interesados.'],
];

function useIndicadoresPublicos() {
  const [estado, setEstado] = useState({ cargando: true, datos: null });

  useEffect(() => {
    const control = new AbortController();
    // fetch directo (sin el cliente de la app) para no enviar credenciales ni disparar redirecciones por 401.
    fetch(URL_INDICADORES, { signal: control.signal, credentials: 'omit', headers: { Accept: 'application/json' } })
      .then((r) => {
        if (!r.ok) throw new Error(`HTTP ${r.status}`);
        return r.json();
      })
      .then((datos) => setEstado({ cargando: false, datos }))
      .catch((e) => {
        if (e.name !== 'AbortError') setEstado({ cargando: false, datos: null });
      });
    return () => control.abort();
  }, []);

  return estado;
}

const formatear = (n) => (Number.isFinite(n) ? n.toLocaleString('es-CO') : '—');

function Rombo({ n }) {
  return (
    <span className="relative grid h-11 w-11 shrink-0 place-items-center" aria-hidden>
      <span className="absolute inset-1.5 rotate-45 rounded-[4px] bg-demarcacion" />
      <span className="relative text-md font-extrabold text-asfalto">{n}</span>
    </span>
  );
}

function Seccion({ id, titulo, intro, children, primera = false }) {
  return (
    <section id={id} aria-labelledby={`t-${id}`} className={`scroll-mt-4 py-14 ${primera ? '' : 'border-t border-linea'}`}>
      <div className="flex flex-col gap-2 md:flex-row md:items-end md:justify-between md:gap-10">
        <h2 id={`t-${id}`} className="text-2xl font-extrabold">{titulo}</h2>
        {intro && <p className="max-w-xl text-tinta-2">{intro}</p>}
      </div>
      <div className="mt-8">{children}</div>
    </section>
  );
}

export default function InicioPublicoView() {
  const { cargando, datos } = useIndicadoresPublicos();
  const sinDatos = !cargando && !datos;

  return (
    <div className="min-h-screen bg-concreto">
      <header className="asfalto text-white">
        <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-4 px-4 py-5 sm:px-6">
          <Marca />
          <div className="flex flex-wrap items-center gap-x-6 gap-y-3">
            <nav className="hidden gap-5 text-sm font-semibold text-asfalto-texto lg:flex" aria-label="Secciones de la página">
              {ENLACES.map(([href, texto]) => <a key={href} href={href} className="hover:text-white">{texto}</a>)}
            </nav>
            <nav className="flex gap-2" aria-label="Acceso">
              <BotonEnlace to="/ingresar" variante="primario" icono={LogIn}>Iniciar sesión</BotonEnlace>
              <Link to="/registro" className="inline-flex items-center gap-2 rounded-control border border-white/30 px-3.5 py-2 font-semibold text-white hover:bg-white/10"><UserPlus className="h-4 w-4" aria-hidden />Crear cuenta</Link>
            </nav>
          </div>
        </div>

        <div className="mx-auto grid max-w-6xl gap-10 px-4 pb-14 pt-10 sm:px-6 sm:pb-20 sm:pt-16 lg:grid-cols-[1.15fr_0.85fr] lg:items-center">
          <div>
            <h1 className="max-w-3xl text-[2.3rem] font-extrabold leading-[1.05] text-white sm:text-[3.4rem]">Conocer nuestras vías es transformar la movilidad.</h1>
            <p className="mt-5 max-w-2xl text-md text-asfalto-texto sm:text-lg">
              El Observatorio de Movilidad 2026 – Malla Vial recopila, organiza y visualiza información de la infraestructura vial de Girardot, Cundinamarca, para fortalecer el conocimiento del territorio y apoyar la toma de decisiones.
            </p>
            <div className="mt-7 flex flex-wrap gap-3">
              <a href="#geovisor" className="inline-flex items-center gap-2 rounded-control bg-senal px-3.5 py-2 font-semibold text-white hover:brightness-110">Conocer el geovisor<ArrowDown className="h-4 w-4" aria-hidden /></a>
              <a href="#proyecto" className="inline-flex items-center gap-2 rounded-control border border-white/30 px-3.5 py-2 font-semibold text-white hover:bg-white/10">Descubrir el proyecto</a>
            </div>
          </div>

          <aside className="rounded-panel border border-white/15 bg-white/5 p-6" aria-label="Resumen del observatorio">
            <p className="text-sm font-semibold text-asfalto-texto">Observatorio de Movilidad 2026</p>
            <h2 className="mt-2 text-xl font-extrabold !text-white">Malla vial de Girardot</h2>
            <p className="mt-2 text-sm text-asfalto-texto">Plataforma de información territorial que articula captura de datos en campo, procesamiento y consulta geográfica.</p>
            <dl className="mt-5 grid grid-cols-2 gap-x-4 gap-y-4">
              {HECHOS.map(([titulo, texto]) => (
                <div key={titulo} className="border-t border-white/20 pt-3">
                  <dt className="text-sm font-bold text-white">{titulo}</dt>
                  <dd className="text-sm text-asfalto-texto">{texto}</dd>
                </div>
              ))}
            </dl>
          </aside>
        </div>

        <div className="h-[6px]" aria-hidden style={{ backgroundImage: 'repeating-linear-gradient(to right, #f2b300 0 46px, transparent 46px 74px)' }} />
        <div className="h-8" />
      </header>

      <main className="mx-auto max-w-6xl px-4 sm:px-6">
        <Seccion id="proyecto" primera titulo="¿Qué es el Observatorio?" intro="Una herramienta de observación y consulta para comprender la infraestructura vial desde una perspectiva territorial, tecnológica y académica.">
          <div className="grid gap-4 lg:grid-cols-[1.2fr_0.8fr]">
            <article className="panel p-6">
              <h3 className="text-lg font-bold">Observatorio de Movilidad 2026 – Malla Vial</h3>
              <p className="mt-3 text-tinta-2">
                El proyecto desarrolla un entorno digital para observar la malla vial de Girardot. Integra la información recolectada en campo con procesos de almacenamiento, organización y visualización geográfica. Su propósito es facilitar la consulta de reportes viales, reconocer patrones del territorio y disponer de información útil para el análisis y la planificación de la infraestructura vial del municipio.
              </p>
              <ul className="mt-6 grid gap-4">
                {PILARES.map(([Icono, titulo, texto]) => (
                  <li key={titulo} className="flex gap-3">
                    <span className="grid h-9 w-9 shrink-0 place-items-center rounded-control bg-senal-suave text-senal"><Icono className="h-[18px] w-[18px]" aria-hidden /></span>
                    <div><h4 className="font-bold">{titulo}</h4><p className="text-sm text-tinta-2">{texto}</p></div>
                  </li>
                ))}
              </ul>
            </article>

            <article className="asfalto rounded-panel p-6 text-white">
              <p className="text-sm font-semibold text-asfalto-texto">Propósito del proyecto</p>
              <h3 className="mt-2 text-xl font-extrabold !text-white">Observar para comprender y planificar</h3>
              <p className="mt-3 text-asfalto-texto">
                Disponer de información organizada y georreferenciada sobre la malla vial de Girardot, que permita consultar reportes, analizar indicadores y reconocer las condiciones del territorio como apoyo a la gestión y a la toma de decisiones.
              </p>
              <div className="mt-6 h-12 w-1.5 rounded-full carril" aria-hidden />
            </article>
          </div>
        </Seccion>

        <Seccion id="indicadores" titulo="La malla vial en cifras" intro="Indicadores públicos construidos con la información consolidada en la plataforma.">
          <div className="grid grid-cols-2 gap-3 lg:grid-cols-4" aria-busy={cargando}>
            {INDICADORES.map(([Icono, titulo, clave, nota]) => (
              <div key={clave} className="panel p-4">
                <div className="flex items-start justify-between gap-2">
                  <h3 className="text-sm font-semibold text-tinta-2">{titulo}</h3>
                  <Icono className="h-4 w-4 shrink-0 text-senal" aria-hidden />
                </div>
                <p className="num mt-3 text-[2rem] font-extrabold leading-none">
                  {cargando ? <span className="inline-block h-7 w-14 animate-pulse rounded bg-linea align-middle" role="status" aria-label="Cargando" /> : formatear(datos?.[clave])}
                </p>
                <p className="mt-2 text-sm text-tinta-3">{nota}</p>
              </div>
            ))}
          </div>
          <p className="mt-3 text-sm text-tinta-3" role={sinDatos ? 'alert' : undefined}>
            {sinDatos
              ? 'No se pudieron cargar los indicadores. Recarga la página en unos minutos.'
              : 'Cifras agregadas y públicas. No incluyen datos personales.'}
          </p>
        </Seccion>

        <Seccion id="geovisor" titulo="Geovisor de la malla vial" intro="Daños reportados por la ciudadanía en Girardot. Busca una calle para ver cuántos reportes hay a menos de 100 m.">
          <div className="panel overflow-hidden shadow-elevado">
            <div className="border-b border-linea px-5 py-4">
              <h3 className="text-lg font-bold">Girardot, Cundinamarca</h3>
              <p className="text-sm text-tinta-2">Cada punto es un daño; el color indica su severidad.</p>
            </div>
            <GeovisorPublico />
            <p className="border-t border-linea px-5 py-3 text-sm text-tinta-3">Las ubicaciones son aproximadas. El mapa no incluye fotos, fechas ni datos de quien reportó.</p>
          </div>
        </Seccion>

        <Seccion id="metodologia" titulo="De la captura al conocimiento" intro="Esta página explica el proceso y dirige a las herramientas existentes; no reemplaza la aplicación móvil ni el sistema de gestión.">
          <ol className="grid gap-6 md:grid-cols-3 md:gap-4">
            {ETAPAS.map(([titulo, texto], i) => (
              <li key={titulo} className="relative">
                <div className="flex items-center gap-3 md:flex-col md:items-start">
                  <Rombo n={i + 1} />
                  {i < ETAPAS.length - 1 && <span className="absolute left-[3.25rem] right-0 top-[1.35rem] hidden h-0.5 md:block" style={{ backgroundImage: 'repeating-linear-gradient(to right, #9aa3a8 0 10px, transparent 10px 18px)' }} aria-hidden />}
                  <h3 className="text-md font-bold md:mt-3">{titulo}</h3>
                </div>
                <p className="mt-2 text-sm text-tinta-2 md:pr-4">{texto}</p>
              </li>
            ))}
          </ol>
        </Seccion>

        <section className="mb-14 flex flex-col items-start gap-4 rounded-panel bg-superficie px-6 py-6 shadow-elevado sm:flex-row sm:items-center" aria-label="Participa">
          <Smartphone className="h-8 w-8 shrink-0 text-senal" aria-hidden />
          <p className="flex-1 text-tinta-2"><span className="font-bold text-tinta">Los reportes con foto se hacen desde la app móvil.</span> Esta página no toma fotos: sirve para revisar, decidir y hacer seguimiento.</p>
          <BotonEnlace to="/registro" icono={UserPlus}>Crear cuenta</BotonEnlace>
        </section>
      </main>

      <footer className="border-t border-linea bg-superficie">
        <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-4 px-4 py-6 sm:px-6">
          <Logos className="!px-0 !py-0" />
          <p className="text-sm text-tinta-3">Observatorio de Movilidad Girardot 2026. Universidad Piloto de Colombia, Seccional del Alto Magdalena.</p>
        </div>
      </footer>
    </div>
  );
}
