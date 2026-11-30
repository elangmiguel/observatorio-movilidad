// Generador de datos de prueba. Llena TODAS las tablas del diccionario de datos con registros coherentes
// entre sí (llaves foráneas, estados, historiales). Es determinista: la misma semilla da los mismos datos.
// Las fechas se calculan hacia atrás desde el momento de la primera carga.

import { crearAzar, distanciaM, puntoEnPoligono, cajaDe, desplazar, agruparDBSCAN, DIA, HORA, MINUTO, iso, soloFecha, redondear } from './util.js';
import { CATALOGOS, ROLES, PERMISOS, MATRIZ_PERMISOS } from './catalogos.js';
import { COMUNAS_BASE, CALLES } from './territorio.js';
import { semillaDe, segmentacionNormalizada } from '../models/geometriaDano.js';
import { calcularPuntaje, prioridadSugerida } from '../models/priorizacion.model.js';

export const VERSION_DATOS = 6;

const NOMBRES = ['Andrea', 'Camilo', 'Daniela', 'Esteban', 'Fernanda', 'Gustavo', 'Héctor', 'Isabel', 'Jorge', 'Karen', 'Luis Carlos', 'María José', 'Nicolás', 'Natalia', 'Paola', 'Rodrigo', 'Sebastián', 'Tatiana', 'Valentina', 'Wilmer', 'Yuliana', 'Alejandro', 'Brenda', 'César', 'Erika', 'Felipe', 'Gloria', 'Iván', 'Juliana', 'Kevin', 'Liliana', 'Mauricio', 'Nelson', 'Omar', 'Patricia', 'Rocío', 'Sergio', 'Viviana', 'Zulma', 'Adriana'];
const APELLIDOS = ['Gómez', 'Rodríguez', 'Martínez', 'López', 'García', 'Hernández', 'Ramírez', 'Sánchez', 'Díaz', 'Torres', 'Moreno', 'Rojas', 'Vargas', 'Castro', 'Ortiz', 'Rubio', 'Guzmán', 'Pinzón', 'Barrera', 'Cifuentes', 'Lozano', 'Acosta', 'Bermúdez', 'Cárdenas', 'Duarte', 'Escobar', 'Forero', 'Galindo', 'León', 'Medina', 'Nieto', 'Ospina', 'Parra', 'Quiroga', 'Salazar', 'Téllez', 'Urrego', 'Valencia', 'Zapata', 'Aldana'];

const PERSONAL = [
  // [nombres, apellidos, rol, entidad, matrícula]
  ['Laura Patricia', 'Rincón Vargas', 'administrador', 'Universidad Piloto de Colombia', null],
  ['Andrés Felipe', 'Molina Cárdenas', 'responsable_tecnico', 'Alcaldía de Girardot', 'CND 25202-118743'],
  ['Diana Marcela', 'Quintero Rojas', 'responsable_tecnico', 'Alcaldía de Girardot', 'CND 25202-120561'],
  ['Julián Esteban', 'Torres Peña', 'responsable_tecnico', 'Universidad Piloto de Colombia', 'CND 25202-131902'],
  ['Mónica Alejandra', 'Prieto León', 'gestor_vial', 'Alcaldía de Girardot', null],
  ['Hernán Darío', 'Castaño Ruiz', 'gestor_vial', 'Alcaldía de Girardot', null],
  ['Óscar Iván', 'Beltrán Gómez', 'responsable_mantenimiento', 'Alcaldía de Girardot', null],
  ['Wilson Ferney', 'Arias Lozano', 'responsable_mantenimiento', 'Contratista de mantenimiento', null],
  ['Yesid Alberto', 'Murcia Ortiz', 'responsable_mantenimiento', 'Alcaldía de Girardot', null],
  ['Sandra Milena', 'Ospina Ríos', 'consulta', 'Alcaldía de Girardot', null],
  ['Ricardo José', 'Mendoza Villa', 'consulta', 'Universidad Piloto de Colombia', null],
];

const MODELOS = [
  ['android', 'Samsung Galaxy A14', 18], ['android', 'Xiaomi Redmi Note 12', 16], ['android', 'Motorola Moto G32', 14],
  ['android', 'Samsung Galaxy A34', 10], ['android', 'Xiaomi Redmi 12C', 10], ['android', 'Motorola Edge 30', 6],
  ['ios', 'iPhone 11', 8], ['ios', 'iPhone 13', 6],
];

const TIPOS_PESO = [['hueco', 30], ['grieta_longitudinal', 12], ['grieta_transversal', 10], ['piel_de_cocodrilo', 14], ['hundimiento', 9], ['desprendimiento', 10], ['parche_deteriorado', 10], ['otro', 5]];

const SEVERIDAD_POR_TIPO = {
  hueco: [['baja', 1], ['media', 4], ['alta', 5]],
  grieta_longitudinal: [['baja', 5], ['media', 4], ['alta', 1]],
  grieta_transversal: [['baja', 5], ['media', 4], ['alta', 1]],
  piel_de_cocodrilo: [['baja', 1], ['media', 5], ['alta', 4]],
  hundimiento: [['baja', 1], ['media', 5], ['alta', 4]],
  desprendimiento: [['baja', 5], ['media', 4], ['alta', 1]],
  parche_deteriorado: [['baja', 4], ['media', 5], ['alta', 1]],
  otro: [['baja', 6], ['media', 3], ['alta', 1]],
};

const MEDIDAS = {
  // largo, ancho, profundidad en cm
  hueco: [[30, 140], [25, 110], [3, 18]],
  grieta_longitudinal: [[150, 900], [0.3, 3], [0.5, 4]],
  grieta_transversal: [[100, 700], [0.3, 2.5], [0.5, 3]],
  piel_de_cocodrilo: [[120, 500], [100, 350], [0.5, 3]],
  hundimiento: [[80, 400], [60, 250], [2, 12]],
  desprendimiento: [[60, 300], [50, 200], [0.5, 3]],
  parche_deteriorado: [[80, 350], [60, 250], [1, 6]],
  otro: [[40, 200], [30, 150], [1, 5]],
};

const DESCRIPCIONES = {
  hueco: ['Hueco grande que ocupa medio carril; los carros lo esquivan por el otro lado.', 'Hay un hueco hondo, cuando llueve se llena de agua y no se ve.', 'Hueco frente a la casa, ya se han caído dos motos.', 'Se abrió un hueco después del aguacero de la semana pasada.'],
  grieta_longitudinal: ['Grieta larga por todo el carril, se está abriendo.', 'Raja a lo largo de la vía, cerca del andén.'],
  grieta_transversal: ['Grieta atravesada en toda la calle.', 'Se partió el pavimento de lado a lado.'],
  piel_de_cocodrilo: ['El pavimento está todo cuarteado en ese tramo.', 'Asfalto agrietado en cuadritos, se está soltando.'],
  hundimiento: ['La vía está hundida, se empoza el agua.', 'Hundimiento cerca de la alcantarilla.'],
  desprendimiento: ['Se está soltando la piedra del asfalto.', 'Mucha gravilla suelta, las motos patinan.'],
  parche_deteriorado: ['El parche que hicieron ya se está levantando.', 'Remiendo viejo que quedó desnivelado.'],
  otro: ['Daño en la vía, no sé qué tipo es.', 'Tapa de alcantarilla hundida y pavimento roto alrededor.'],
};

const REFERENCIAS = ['Frente al parque', 'Junto a la tienda de la esquina', 'Diagonal al colegio', 'Frente a la estación de servicio', 'Cerca al paradero del bus', 'Al lado de la droguería', 'Frente a la iglesia', 'A la entrada del conjunto', null, null, null];

const OBS_VALIDACION = {
  aprobado: ['Coincide con la sugerencia de IA. Medidas tomadas sobre la fotografía con referencia del bordillo.', 'Daño confirmado; requiere intervención.', 'Clasificación correcta. Se recomienda revisar el drenaje de la zona.'],
  corregido: ['Se corrige la clasificación de la IA según la fotografía.', 'La severidad es mayor que la sugerida: el daño ocupa todo el carril.', 'Corregido el tipo de daño; la IA confundió el parche con un hueco.'],
  rechazado: ['La fotografía no muestra la vía.', 'Imagen borrosa; no permite identificar el daño.', 'Ubicación fuera del perímetro urbano.', 'No se observa daño en la superficie.'],
  duplicado: ['Mismo daño reportado antes por otro ciudadano.', 'Duplicado del reporte vigente a menos de 15 m.'],
};

const PRECIO_M2 = { bacheo: 185000, sellado_fisuras: 45000, parcheo_profundo: 260000, fresado_y_reposicion: 210000, reposicion_losa: 420000, nivelacion_adoquin: 120000, otro: 150000 };

const slug = (t) => t.toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[^a-z]+/g, '');

export function generarDatos(ahora = Date.now()) {
  const az = crearAzar(20261103);
  const db = { auditoria: [] };
  let auditoriaId = 0, historialId = 0, intHistId = 0, sincId = 0;
  const auditoria = (fila) => db.auditoria.push({ id: ++auditoriaId, ...fila });
  const ip = () => `${az.elegir(['198.51.100', '203.0.113'])}.${az.entero(2, 250)}`;

  // --- Catálogos, roles y permisos
  for (const [tabla, def] of Object.entries(CATALOGOS)) db[tabla] = def.filas.map((f) => ({ ...f }));
  const id = (tabla, codigo) => db[tabla].find((f) => f.codigo === codigo).id;
  const cod = (tabla, idv) => db[tabla].find((f) => f.id === idv)?.codigo;
  const nivel = (tabla, idv) => db[tabla].find((f) => f.id === idv)?.nivel ?? null;
  db.roles = ROLES.map((r) => ({ ...r }));
  db.permisos = PERMISOS.map((p) => ({ ...p }));
  db.permisos_rol = MATRIZ_PERMISOS.map(({ rol, permiso }) => ({
    id: az.uuid(),
    rol_id: id('roles', rol),
    permiso_id: db.permisos.find((p) => p.codigo === permiso).id,
    asignado_en: iso(ahora - 150 * DIA),
  }));

  // --- Territorio
  db.comunas = COMUNAS_BASE.map((c, i) => ({
    id: i + 1,
    codigo: c.codigo,
    nombre: c.nombre,
    geometria: { type: 'MultiPolygon', coordinates: [[[...c.anillo, c.anillo[0]]]] },
    activa: true,
  }));
  const puntoEnComuna = (ci) => {
    const anillo = COMUNAS_BASE[ci].anillo;
    const caja = cajaDe(anillo);
    for (let t = 0; t < 500; t++) {
      const lon = az.entre(caja.minX, caja.maxX), lat = az.entre(caja.minY, caja.maxY);
      if (puntoEnPoligono(lon, lat, anillo)) return [lat, lon];
    }
    return [caja.minY, caja.minX];
  };
  db.barrios = [];
  COMUNAS_BASE.forEach((c, ci) => {
    const centros = [];
    for (const nombre of c.barrios) {
      let p = puntoEnComuna(ci);
      for (let t = 0; t < 40 && centros.some((q) => distanciaM(p[0], p[1], q[0], q[1]) < 320); t++) p = puntoEnComuna(ci);
      centros.push(p);
      const hex = Array.from({ length: 6 }, (_, k) => {
        const [la, lo] = desplazar(p[0], p[1], 170, (k / 6) * Math.PI * 2);
        return [redondear(lo, 6), redondear(la, 6)];
      });
      db.barrios.push({
        id: db.barrios.length + 1,
        comuna_id: ci + 1,
        codigo: `${c.codigo}${String(centros.length).padStart(2, '0')}`,
        nombre,
        geometria: { type: 'MultiPolygon', coordinates: [[[...hex, hex[0]]]] },
        activo: true,
        _centro: p, // solo para la demo: el barrio se asigna por el centro más cercano
      });
    }
  });
  const barrioMasCercano = (ci, lat, lon) => {
    let mejor = null, d = Infinity;
    for (const b of db.barrios.filter((x) => x.comuna_id === ci + 1)) {
      const dd = distanciaM(lat, lon, b._centro[0], b._centro[1]);
      if (dd < d) { d = dd; mejor = b; }
    }
    return mejor;
  };

  // --- Usuarios (Supabase Auth + perfil), roles
  db.auth_users = [];
  db.usuarios = [];
  db.usuarios_roles = [];
  const crearUsuario = ({ nombres, apellidos, entidad = null, matricula = null, activo = true, creado, correo }) => {
    const uid = az.uuid();
    const email = correo || `${slug(nombres.split(' ')[0])}.${slug(apellidos.split(' ')[0])}${az.entero(1, 99)}@correo.test`;
    db.auth_users.push({ id: uid, email });
    const u = {
      id: uid,
      tipo_documento_id: az.prob(0.85) ? id('tipos_documento', 'cc') : null,
      numero_documento: null,
      nombres,
      apellidos,
      correo: email,
      telefono: az.prob(0.7) ? `3${az.entero(0, 2)}${az.entero(0, 9)} ${az.entero(100, 999)} ${az.entero(1000, 9999)}` : null,
      entidad,
      matricula_profesional: matricula,
      activo,
      ultimo_acceso_en: null,
      creado_en: iso(creado),
      actualizado_en: iso(creado),
      eliminado_en: null,
    };
    if (u.tipo_documento_id) u.numero_documento = String(az.entero(10000000, 1199999999));
    db.usuarios.push(u);
    return u;
  };
  const asignarRol = (u, rol, cuando, porId) =>
    db.usuarios_roles.push({ id: az.uuid(), usuario_id: u.id, rol_id: id('roles', rol), asignado_por_usuario_id: porId, asignado_en: iso(cuando), revocado_en: null });

  const personal = {};
  PERSONAL.forEach(([nombres, apellidos, rol, entidad, matricula], i) => {
    const correo = `${slug(nombres.split(' ')[0])}.${slug(apellidos.split(' ')[0])}@observatorio.test`;
    const u = crearUsuario({ nombres, apellidos, entidad, matricula, creado: ahora - (160 - i) * DIA, correo });
    u.ultimo_acceso_en = iso(ahora - az.entre(0.1, 3) * DIA);
    (personal[rol] ||= []).push(u);
  });
  const admin = personal.administrador[0];
  PERSONAL.forEach(([, , rol], i) => asignarRol(db.usuarios[i], rol, ahora - (159 - i) * DIA, i === 0 ? null : admin.id));
  // Un rol revocado, para mostrar el historial de accesos
  db.usuarios_roles.push({ id: az.uuid(), usuario_id: personal.gestor_vial[1].id, rol_id: id('roles', 'consulta'), asignado_por_usuario_id: admin.id, asignado_en: iso(ahora - 140 * DIA), revocado_en: iso(ahora - 90 * DIA) });

  const ciudadanos = [];
  const pesos = [];
  for (let i = 0; i < 38; i++) {
    const u = crearUsuario({ nombres: az.elegir(NOMBRES), apellidos: `${az.elegir(APELLIDOS)} ${az.elegir(APELLIDOS)}`, creado: ahora - az.entre(20, 140) * DIA });
    u.ultimo_acceso_en = iso(ahora - az.entre(0.2, 15) * DIA);
    asignarRol(u, 'ciudadano', Date.parse(u.creado_en) + 6 * HORA, admin.id);
    ciudadanos.push(u);
    pesos.push([u, i < 5 ? 6 : az.entre(0.5, 2)]);
  }
  // Cuentas registradas que esperan aprobación del administrador (la API responde 403)
  const pendientes = [];
  for (let i = 0; i < 3; i++) {
    const u = crearUsuario({ nombres: az.elegir(NOMBRES), apellidos: `${az.elegir(APELLIDOS)} ${az.elegir(APELLIDOS)}`, activo: false, creado: ahora - az.entre(0.3, 4) * DIA });
    pendientes.push(u);
  }

  // --- Dispositivos (uno por ciudadano; algunos con dos)
  db.dispositivos = [];
  const dispositivoDe = new Map();
  for (const u of ciudadanos) {
    const n = az.prob(0.15) ? 2 : 1;
    const lista = [];
    for (let k = 0; k < n; k++) {
      const [plataforma, modelo] = az.ponderado(MODELOS.map((m) => [m, m[2]]));
      const d = {
        id: az.uuid(),
        codigo_instalacion: `inst-${az.hex(8)}`,
        plataforma,
        modelo,
        version_app: az.ponderado([['1.0.2', 6], ['1.0.0', 3], ['0.9.5', 1]]),
        primer_registro_en: iso(Date.parse(u.creado_en) + az.entre(1, 48) * HORA),
        ultimo_envio_en: null,
      };
      db.dispositivos.push(d);
      lista.push(d);
    }
    dispositivoDe.set(u.id, lista);
  }

  // --- Parámetros del sistema
  db.parametros_sistema = [
    ['gps.precision_maxima_m', '20', 'entero', 'm', 'Por encima de este error, la ubicación del reporte se marca como poco confiable.'],
    ['mapa.radio_agrupacion_m', '30', 'entero', 'm', 'Radio para agrupar daños cercanos (ST_ClusterDBSCAN) en el mapa y en la priorización.'],
    ['ia.umbral_confianza', '0.70', 'decimal', null, 'Por debajo de este valor, la clasificación de IA exige revisión humana. Valor de prueba: por definir con el equipo de IA.'],
    ['exif.distancia_maxima_m', '50', 'entero', 'm', 'Por encima de esta distancia entre el GPS y el EXIF, el reporte pasa a revisión. Valor de prueba: por definir.'],
  ].map(([codigo, valor, tipo_dato, unidad, descripcion], i) => ({ id: i + 1, codigo, valor, tipo_dato, unidad, descripcion, actualizado_por_usuario_id: null, actualizado_en: iso(ahora - 150 * DIA) }));

  // --- Reportes
  const focos = Array.from({ length: 9 }, () => {
    const ci = az.ponderado(COMUNAS_BASE.map((c, i) => [i, c.peso]));
    const [lat, lon] = puntoEnComuna(ci);
    return { ci, lat, lon, tipo: az.ponderado(TIPOS_PESO) };
  });

  const direccion = () => {
    const calle = az.elegir(CALLES.calles), carrera = az.elegir(CALLES.carreras);
    return az.ponderado([
      [`Calle ${calle} con carrera ${carrera}`, 5],
      [`Carrera ${carrera} entre calles ${calle} y ${calle + 1}`, 3],
      [`Calle ${calle} entre carreras ${carrera} y ${carrera + 1}`, 3],
      [`Diagonal ${calle} con transversal ${carrera}`, 1],
    ]);
  };

  const base = [];
  const N = 142;
  for (let k = 0; k < N; k++) {
    const edad = az.num() ** 1.55 * 118 + 0.04;
    const dia = Math.floor((ahora - edad * DIA) / DIA) * DIA;
    let capturado = dia + (11 + az.entre(0, 12)) * HORA;
    if (capturado > ahora - 40 * MINUTO) capturado = ahora - az.entre(40, 300) * MINUTO;
    let ci, lat, lon, tipo;
    if (az.prob(0.34)) {
      const f = az.elegir(focos);
      ci = f.ci;
      [lat, lon] = desplazar(f.lat, f.lon, az.entre(4, 24), az.entre(0, Math.PI * 2));
      tipo = az.prob(0.7) ? f.tipo : az.ponderado(TIPOS_PESO);
    } else {
      ci = az.ponderado(COMUNAS_BASE.map((c, i) => [i, c.peso]));
      [lat, lon] = puntoEnComuna(ci);
      tipo = az.ponderado(TIPOS_PESO);
    }
    base.push({ capturado, ci, lat, lon, tipo });
  }
  // Duplicados intencionales: otro ciudadano reporta el mismo daño unos días después, a pocos metros
  const ordenados = [...base].sort((a, b) => a.capturado - b.capturado);
  for (let k = 0; k < 11; k++) {
    const p = ordenados[az.entero(4, ordenados.length - 30)];
    const [lat, lon] = desplazar(p.lat, p.lon, az.entre(3, 14), az.entre(0, Math.PI * 2));
    const capturado = Math.min(p.capturado + az.entre(1, 22) * DIA, ahora - az.entre(1, 6) * HORA);
    base.push({ capturado, ci: p.ci, lat, lon, tipo: p.tipo, duplicaDe: p });
  }
  base.sort((a, b) => a.capturado - b.capturado);

  db.reportes = [];
  db.fotografias = [];
  db.clasificaciones_ia = [];
  db.validaciones = [];
  db.reportes_historial = [];
  db.sincronizaciones = [];
  const verdad = new Map(); // reporte_id -> datos reales del daño (solo para generar)

  for (const b of base) {
    const usuario = az.ponderado(pesos);
    const disp = az.elegir(dispositivoDe.get(usuario.id));
    const comunaId = b.ci + 1;
    const barrio = barrioMasCercano(b.ci, b.lat, b.lon);
    const recibido = Math.min(b.capturado + (az.prob(0.8) ? az.entre(0.5, 20) * MINUTO : az.entre(2, 40) * HORA), ahora - 5 * MINUTO);
    const superficie = az.ponderado([['asfalto', 78], ['concreto_rigido', 10], ['adoquin', 6], ['afirmado', 6]]);
    const sev = az.ponderado(SEVERIDAD_POR_TIPO[b.tipo]);
    const [lr, ar, pr] = MEDIDAS[b.tipo];
    const fuente = az.ponderado([['gps', 85], ['exif', 7], ['manual', 5], ['red', 3]]);
    const rid = az.uuid();
    const r = {
      id: rid,
      codigo_local: `rep-${soloFecha(b.capturado).replace(/-/g, '')}-${az.hex(4)}`,
      codigo_cliente: disp.codigo_instalacion,
      dispositivo_id: disp.id,
      usuario_id: usuario.id,
      latitud: redondear(b.lat, 6),
      longitud: redondear(b.lon, 6),
      ubicacion: { type: 'Point', coordinates: [redondear(b.lon, 6), redondear(b.lat, 6)] },
      precision_gps_m: fuente === 'manual' ? null : redondear(az.prob(0.88) ? az.entre(3, 16) : az.entre(22, 65), 2),
      fuente_ubicacion: fuente,
      capturado_en: iso(b.capturado),
      via_sector: az.prob(0.85) ? direccion() : null,
      barrio_reportado: az.prob(0.7) ? (az.prob(0.85) ? barrio.nombre : az.elegir(db.barrios).nombre) : null,
      punto_referencia: az.elegir(REFERENCIAS),
      comuna_id: comunaId,
      barrio_id: barrio.id,
      tipo_deterioro_id: az.prob(0.7) ? id('tipos_deterioro', az.prob(0.8) ? b.tipo : az.ponderado(TIPOS_PESO)) : null,
      tipo_superficie_id: az.prob(0.6) ? id('tipos_superficie', superficie) : null,
      tipo_via_id: null,
      descripcion_ciudadano: az.prob(0.75) ? az.elegir(DESCRIPCIONES[b.tipo]) : null,
      estado_reporte_id: id('estados_reporte', 'recibido'),
      estado_ia: 'completado',
      estado_completitud: az.prob(0.92) ? 'completo' : 'incompleto',
      reporte_principal_id: null,
      creado_en_cliente: iso(b.capturado - az.entre(1, 6) * MINUTO),
      actualizado_en_cliente: iso(b.capturado + az.entre(1, 15) * MINUTO),
      recibido_en: iso(recibido),
      exportado_en: null,
      cancelado_en: null,
      eliminado_en: null,
    };
    if (r.estado_completitud === 'incompleto') r.via_sector = null;
    db.reportes.push(r);
    disp.ultimo_envio_en = iso(Math.max(disp.ultimo_envio_en ? Date.parse(disp.ultimo_envio_en) : 0, recibido));
    verdad.set(rid, {
      tipo: b.tipo,
      sev,
      superficie,
      via: az.ponderado([['arterial', 25], ['colectora', 35], ['local', 40]]),
      largo: redondear(az.entre(...lr), 1),
      ancho: redondear(az.entre(...ar), 1),
      prof: redondear(az.entre(...pr), 1),
      duplicaDe: b.duplicaDe,
      base: b,
    });
    b.reporte = r;

    // Fotografías (la primera es la principal)
    const nFotos = az.ponderado([[1, 6], [2, 3], [3, 1]]);
    for (let f = 0; f < nFotos; f++) {
      const lejos = az.prob(0.07);
      const [elat, elon] = desplazar(b.lat, b.lon, lejos ? az.entre(60, 180) : az.entre(0, 12), az.entre(0, Math.PI * 2));
      const vertical = az.prob(0.3);
      const fid = az.uuid();
      const t = new Date(b.capturado + f * az.entre(5, 40) * 1000);
      db.fotografias.push({
        id: fid,
        reporte_id: rid,
        es_principal: f === 0,
        nombre_archivo: `IMG_${t.toISOString().replace(/\D/g, '').slice(0, 14)}.jpg`,
        url_almacenamiento: `reportes/${t.getUTCFullYear()}/${String(t.getUTCMonth() + 1).padStart(2, '0')}/${rid}/${f + 1}.jpg`,
        hash_sha256: az.hex(64),
        tamano_bytes: az.entero(1200000, 4800000),
        ancho_px: vertical ? 3000 : 4000,
        alto_px: vertical ? 4000 : 3000,
        tipo_mime: 'image/jpeg',
        exif_latitud: fuente === 'manual' && az.prob(0.5) ? null : redondear(elat, 6),
        exif_longitud: fuente === 'manual' && az.prob(0.5) ? null : redondear(elon, 6),
        exif_capturado_en: iso(t.getTime() + az.entero(-3, 3) * 1000),
        exif_marca_modelo: disp.modelo,
        exif_orientacion: vertical ? 6 : 1,
        distancia_gps_exif_m: redondear(distanciaM(b.lat, b.lon, elat, elon), 2),
        subida_en: iso(recibido + f * 1500),
        _demo_tipo: b.tipo, // solo para dibujar la foto de prueba
      });
    }

    // Sincronizaciones: intentos de envío desde la app
    let intento = 0;
    if (az.prob(0.12)) {
      const fallos = az.entero(1, 2);
      for (let k = 0; k < fallos; k++) {
        const [codigo, mensaje] = az.elegir([
          ['SIN_CONEXION', 'No hay conexión a internet en el dispositivo.'],
          ['TIEMPO_AGOTADO', 'El servidor no respondió en 30 s.'],
          ['TOKEN_VENCIDO', 'La sesión expiró; se renovó el token y se reintentó.'],
        ]);
        db.sincronizaciones.push({ id: ++sincId, reporte_id: null, dispositivo_id: disp.id, usuario_id: usuario.id, codigo_local: r.codigo_local, resultado: 'error', codigo_error: codigo, mensaje_error: mensaje, numero_intento: ++intento, intentado_en: iso(recibido - (fallos - k) * az.entre(10, 90) * MINUTO) });
      }
    }
    db.sincronizaciones.push({ id: ++sincId, reporte_id: rid, dispositivo_id: disp.id, usuario_id: usuario.id, codigo_local: r.codigo_local, resultado: 'exitoso', codigo_error: null, mensaje_error: null, numero_intento: ++intento, intentado_en: iso(recibido) });
    if (az.prob(0.06)) {
      db.sincronizaciones.push({ id: ++sincId, reporte_id: rid, dispositivo_id: disp.id, usuario_id: usuario.id, codigo_local: r.codigo_local, resultado: 'duplicado', codigo_error: null, mensaje_error: 'El reporte ya existía; se devolvió el id registrado.', numero_intento: ++intento, intentado_en: iso(recibido + az.entre(1, 30) * MINUTO) });
    }

    // Historial: registro inicial
    db.reportes_historial.push({ id: ++historialId, reporte_id: rid, estado_anterior_id: null, estado_nuevo_id: id('estados_reporte', 'recibido'), usuario_id: null, comentario: 'Recepción desde la app móvil.', cambiado_en: iso(recibido) });
  }

  // Envíos fallidos que nunca crearon reporte
  for (let k = 0; k < 5; k++) {
    const u = az.elegir(ciudadanos);
    const d = az.elegir(dispositivoDe.get(u.id));
    const [codigo, mensaje] = az.elegir([
      ['FOTO_INVALIDA', 'El archivo no es una imagen JPEG o PNG válida.'],
      ['ARCHIVO_MUY_GRANDE', 'La foto supera los 15.360 KB permitidos.'],
      ['VALIDACION', 'Falta el campo fuente_ubicacion.'],
    ]);
    db.sincronizaciones.push({ id: ++sincId, reporte_id: null, dispositivo_id: d.id, usuario_id: u.id, codigo_local: `rep-${soloFecha(ahora).replace(/-/g, '')}-${az.hex(4)}`, resultado: 'error', codigo_error: codigo, mensaje_error: mensaje, numero_intento: az.entero(1, 3), intentado_en: iso(ahora - az.entre(0.2, 6) * DIA) });
  }

  // --- Estados según la antigüedad del reporte
  const porRecibido = [...db.reportes].sort((a, b) => Date.parse(b.recibido_en) - Date.parse(a.recibido_en));
  const tecnicos = personal.responsable_tecnico;
  const gestores = personal.gestor_vial;
  const mantenimiento = personal.responsable_mantenimiento;
  const fotoPrincipal = (rid) => db.fotografias.find((f) => f.reporte_id === rid && f.es_principal);

  porRecibido.forEach((r, i) => {
    const v = verdad.get(r.id);
    const recibido = Date.parse(r.recibido_en);
    const foto = fotoPrincipal(r.id);

    // Clasificación de IA
    if (i < 3) r.estado_ia = 'pendiente';
    else if (i < 5) r.estado_ia = 'procesando';
    else if (i === 9) r.estado_ia = 'error';
    if (r.estado_ia === 'completado') {
      const acierta = az.prob(0.84);
      const tipoIa = acierta ? v.tipo : az.ponderado(TIPOS_PESO.filter(([t]) => t !== v.tipo));
      const sevIa = az.prob(0.78) ? v.sev : az.elegir(['baja', 'media', 'alta'].filter((s) => s !== v.sev));
      const version = recibido < ahora - 60 * DIA ? 'vialnet-0.2.9' : 'vialnet-0.3.2';
      const c = {
        id: az.uuid(),
        fotografia_id: foto.id,
        tipo_deterioro_id: id('tipos_deterioro', tipoIa),
        severidad_id: az.prob(0.95) ? id('severidades', sevIa) : null,
        confianza: redondear(acierta ? az.entre(0.72, 0.98) : az.entre(0.48, 0.79), 4),
        confianza_severidad: redondear(az.entre(0.55, 0.93), 4),
        resultado_segmentacion: segmentacionNormalizada(v.tipo, semillaDe(foto.id)),
        url_mascara: null,
        version_modelo: version,
        procesado_en: iso(recibido + az.entre(1, 25) * MINUTO),
      };
      db.clasificaciones_ia.push(c);
      v.ia = c;
      v.tipoIa = tipoIa;
      v.sevIa = sevIa;
    }

    const cancelado = i >= 6 && i < 30 && az.prob(0.1);
    if (cancelado) {
      r.cancelado_en = iso(Math.min(recibido + az.entre(0.5, 12) * HORA, ahora - 10 * MINUTO));
      return;
    }
    if (i < 17 && !(v.duplicaDe && i > 12)) return; // quedan como recibidos

    const tecnico = az.elegir(tecnicos);
    const enRevisionEn = Math.min(recibido + az.entre(1, 30) * HORA, ahora - 20 * MINUTO);
    if (i < 24) {
      r.estado_reporte_id = id('estados_reporte', 'en_revision');
      db.reportes_historial.push({ id: ++historialId, reporte_id: r.id, estado_anterior_id: id('estados_reporte', 'recibido'), estado_nuevo_id: id('estados_reporte', 'en_revision'), usuario_id: tecnico.id, comentario: null, cambiado_en: iso(enRevisionEn) });
      return;
    }

    // Validación técnica
    const validado = Math.min(recibido + az.entre(6, 96) * HORA, ahora - 2 * HORA);
    let decision;
    if (v.duplicaDe && v.duplicaDe.reporte && v.duplicaDe.reporte.id !== r.id) decision = 'duplicado';
    else if (az.prob(0.12)) decision = 'rechazado';
    else decision = v.ia && v.tipoIa === v.tipo && v.sevIa === v.sev ? 'aprobado' : 'corregido';
    if (decision === 'duplicado') r.reporte_principal_id = v.duplicaDe.reporte.id;

    const valida = decision === 'aprobado' || decision === 'corregido';
    if (valida) r.tipo_via_id = id('tipos_via', v.via);
    if (valida && !r.tipo_superficie_id) r.tipo_superficie_id = id('tipos_superficie', v.superficie);

    if (valida && az.prob(0.08)) {
      // validación anterior reemplazada (revalidación)
      db.validaciones.push({
        id: az.uuid(), reporte_id: r.id, usuario_id: az.elegir(tecnicos).id, clasificacion_ia_id: v.ia?.id ?? null, decision: 'corregido',
        tipo_deterioro_id: id('tipos_deterioro', v.tipo), severidad_id: id('severidades', v.sev === 'alta' ? 'media' : 'baja'), tipo_superficie_id: id('tipos_superficie', v.superficie),
        largo_cm: v.largo, ancho_cm: v.ancho, profundidad_cm: v.prof, area_cm2: redondear(v.largo * v.ancho, 2),
        coincide_con_ia: v.ia ? v.tipoIa === v.tipo : null, motivo_rechazo: null, observacion: 'Primera valoración; se revisó de nuevo en sitio.', es_vigente: false,
        validado_en: iso(validado - az.entre(4, 20) * HORA),
      });
    }

    db.validaciones.push({
      id: az.uuid(),
      reporte_id: r.id,
      usuario_id: tecnico.id,
      clasificacion_ia_id: v.ia?.id ?? null,
      decision,
      tipo_deterioro_id: valida ? id('tipos_deterioro', v.tipo) : decision === 'duplicado' ? id('tipos_deterioro', v.tipo) : null,
      severidad_id: valida ? id('severidades', v.sev) : null,
      tipo_superficie_id: valida ? id('tipos_superficie', v.superficie) : null,
      largo_cm: valida ? v.largo : null,
      ancho_cm: valida ? v.ancho : null,
      profundidad_cm: valida ? v.prof : null,
      area_cm2: valida ? redondear(v.largo * v.ancho, 2) : null,
      coincide_con_ia: v.ia ? v.tipoIa === v.tipo : null,
      motivo_rechazo: decision === 'rechazado' ? az.elegir(OBS_VALIDACION.rechazado) : null,
      observacion: decision === 'rechazado' ? null : az.elegir(OBS_VALIDACION[decision]),
      es_vigente: true,
      validado_en: iso(validado),
    });
    const final = decision === 'corregido' ? 'aprobado' : decision;
    r.estado_reporte_id = id('estados_reporte', final);
    db.reportes_historial.push({ id: ++historialId, reporte_id: r.id, estado_anterior_id: id('estados_reporte', 'recibido'), estado_nuevo_id: id('estados_reporte', 'en_revision'), usuario_id: tecnico.id, comentario: null, cambiado_en: iso(validado - az.entre(10, 90) * MINUTO) });
    db.reportes_historial.push({ id: ++historialId, reporte_id: r.id, estado_anterior_id: id('estados_reporte', 'en_revision'), estado_nuevo_id: id('estados_reporte', final), usuario_id: tecnico.id, comentario: decision === 'corregido' ? 'Aprobado con correcciones.' : null, cambiado_en: iso(validado) });
    auditoria({ usuario_id: tecnico.id, accion: { aprobado: 'aprobar', corregido: 'corregir', rechazado: 'rechazar', duplicado: 'marcar_duplicado' }[decision], entidad: 'reportes', entidad_id: r.id, datos_anteriores: { estado: 'en_revision' }, datos_nuevos: { estado: final, decision }, direccion_ip: ip(), creado_en: iso(validado) });
  });

  // Un reporte rechazado y antiguo con borrado lógico
  const rechazadoViejo = db.reportes.find((r) => cod('estados_reporte', r.estado_reporte_id) === 'rechazado');
  if (rechazadoViejo) rechazadoViejo.eliminado_en = iso(Date.parse(rechazadoViejo.recibido_en) + 20 * DIA);

  // Reportes exportados a un sistema externo (los aprobados más antiguos)
  db.reportes.filter((r) => cod('estados_reporte', r.estado_reporte_id) === 'aprobado' && Date.parse(r.recibido_en) < ahora - 45 * DIA).forEach((r) => {
    if (az.prob(0.6)) r.exportado_en = iso(ahora - az.entre(10, 30) * DIA);
  });

  // --- Priorización (concentración con el mismo criterio de vm_concentracion_danos)
  const vigente = (rid) => db.validaciones.find((x) => x.reporte_id === rid && x.es_vigente);
  const activos = db.reportes.filter((r) => !r.cancelado_en && !r.eliminado_en && !['rechazado', 'duplicado'].includes(cod('estados_reporte', r.estado_reporte_id)));
  const grupos = agruparDBSCAN(activos.map((r) => ({ id: r.id, lat: r.latitud, lon: r.longitud })), 30, 2);
  const tamGrupo = new Map();
  for (const g of grupos.values()) tamGrupo.set(g, (tamGrupo.get(g) || 0) + 1);
  const concentracion = (rid) => (grupos.has(rid) ? tamGrupo.get(grupos.get(rid)) : 1);

  db.priorizaciones = [];
  const aprobados = db.reportes.filter((r) => cod('estados_reporte', r.estado_reporte_id) === 'aprobado' && !r.eliminado_en);
  const priorizados = [];
  for (const r of aprobados) {
    const val = vigente(r.id);
    const validado = Date.parse(val.validado_en);
    if (validado > ahora - 1.5 * DIA && az.prob(0.7)) continue;
    if (az.prob(0.2)) continue;
    const { total, criterios } = calcularPuntaje({ severidadNivel: nivel('severidades', val.severidad_id), areaCm2: val.area_cm2, concentracion: concentracion(r.id), tipoViaNivel: nivel('tipos_via', r.tipo_via_id) });
    let prio = prioridadSugerida(total);
    let justificacion = null;
    if (az.prob(0.12)) {
      const orden = ['baja', 'media', 'alta', 'critica'];
      prio = orden[Math.min(orden.indexOf(prio) + 1, 3)];
      justificacion = az.elegir(['Vía de acceso al hospital; se sube un nivel.', 'Ruta escolar en la zona.', 'Paso de buses intermunicipales.']);
    }
    const gestor = az.elegir(gestores);
    const asignada = Math.min(validado + az.entre(6, 70) * HORA, ahora - HORA);
    if (az.prob(0.1)) {
      db.priorizaciones.push({ id: az.uuid(), reporte_id: r.id, prioridad_id: id('prioridades', 'media'), puntaje: redondear(total - 8, 2), criterios, justificacion: 'Asignación inicial.', usuario_id: gestor.id, es_vigente: false, asignada_en: iso(asignada - az.entre(1, 5) * DIA) });
    }
    const p = { id: az.uuid(), reporte_id: r.id, prioridad_id: id('prioridades', prio), puntaje: total, criterios, justificacion, usuario_id: gestor.id, es_vigente: true, asignada_en: iso(asignada) };
    db.priorizaciones.push(p);
    priorizados.push({ r, p, val });
    auditoria({ usuario_id: gestor.id, accion: 'priorizar', entidad: 'priorizaciones', entidad_id: p.id, datos_anteriores: null, datos_nuevos: { reporte_id: r.id, prioridad: prio, puntaje: total }, direccion_ip: ip(), creado_en: iso(asignada) });
  }

  // --- Intervenciones
  db.intervenciones = [];
  db.intervenciones_reportes = [];
  db.intervenciones_historial = [];
  db.evidencias_intervencion = [];
  const usados = new Set();
  const candidatos = [...priorizados].sort((a, b) => Date.parse(a.p.asignada_en) - Date.parse(b.p.asignada_en));
  const estadosPlan = ['finalizada', 'finalizada', 'finalizada', 'finalizada', 'finalizada', 'cancelada', 'finalizada', 'en_ejecucion', 'finalizada', 'en_ejecucion', 'en_ejecucion', 'programada', 'en_ejecucion', 'programada', 'programada', 'pendiente', 'programada', 'pendiente', 'pendiente'];
  const TIPO_INT = { hueco: 'bacheo', grieta_longitudinal: 'sellado_fisuras', grieta_transversal: 'sellado_fisuras', piel_de_cocodrilo: 'fresado_y_reposicion', hundimiento: 'parcheo_profundo', desprendimiento: 'bacheo', parche_deteriorado: 'fresado_y_reposicion', otro: 'otro' };
  let consecutivo = 0;
  const prioridadNivel = (p) => nivel('prioridades', p.prioridad_id);
  const elegibles = candidatos.filter((c) => prioridadNivel(c.p) >= 2 || az.prob(0.3));

  // Las obras terminadas salen de las prioridades más antiguas y las pendientes de las más recientes
  const tercio = Math.ceil(elegibles.length / 3);
  const tramo = { finalizada: [0, tercio], cancelada: [0, tercio], en_ejecucion: [tercio, 2 * tercio], programada: [tercio * 2, elegibles.length], pendiente: [tercio * 2, elegibles.length] };
  for (const plan of estadosPlan) {
    const [ini, fin] = tramo[plan];
    const semilla = elegibles.slice(ini, fin).find((c) => !usados.has(c.r.id)) || elegibles.find((c) => !usados.has(c.r.id));
    if (!semilla) break;
    const grupo = [semilla];
    usados.add(semilla.r.id);
    const g = grupos.get(semilla.r.id);
    if (g) {
      for (const c of elegibles) {
        if (grupo.length >= 4) break;
        if (!usados.has(c.r.id) && grupos.get(c.r.id) === g) { grupo.push(c); usados.add(c.r.id); }
      }
    }
    const tipoDeterioro = verdad.get(semilla.r.id).tipo;
    const sup = cod('tipos_superficie', semilla.r.tipo_superficie_id);
    const tipoInt = sup === 'concreto_rigido' ? 'reposicion_losa' : sup === 'adoquin' ? 'nivelacion_adoquin' : TIPO_INT[tipoDeterioro];
    const gestor = az.elegir(gestores);
    const resp = az.prob(0.85) ? az.elegir(mantenimiento) : gestor;
    const ultimaPrio = Math.max(...grupo.map((c) => Date.parse(c.p.asignada_en)));
    let creado = Math.min(ultimaPrio + az.entre(0.5, 4) * DIA, ahora - 3 * HORA);
    const areaM2 = grupo.reduce((s, c) => s + (c.val.area_cm2 || 0) / 10000, 0);
    const costoEst = Math.round((Math.max(areaM2, 0.4) * 1.3 * PRECIO_M2[tipoInt] + 350000) / 1000) * 1000;
    const codigo = `INT-2026-${String(++consecutivo).padStart(4, '0')}`;
    const iid = az.uuid();
    const it = {
      id: iid, codigo, tipo_intervencion_id: id('tipos_intervencion', tipoInt), estado_intervencion_id: id('estados_intervencion', 'pendiente'),
      descripcion: `${db.tipos_intervencion.find((t) => t.codigo === tipoInt).nombre} en ${grupo.length > 1 ? `${grupo.length} puntos` : '1 punto'} de ${db.barrios.find((b) => b.id === semilla.r.barrio_id).nombre}.`,
      fecha_programada_inicio: null, fecha_programada_fin: null, fecha_inicio_real: null, fecha_fin_real: null,
      responsable_usuario_id: resp.id,
      ejecutor: az.elegir(['Cuadrilla de mantenimiento 1', 'Cuadrilla de mantenimiento 2', 'Contratista de pavimentos (prueba)']),
      costo_estimado: costoEst, costo_real: null, area_intervenida_m2: null, observaciones: null,
      usuario_id: gestor.id, creado_en: iso(creado), actualizado_en: iso(creado),
    };
    db.intervenciones.push(it);
    grupo.forEach((c) => db.intervenciones_reportes.push({ id: az.uuid(), intervencion_id: iid, reporte_id: c.r.id }));
    const hist = (anterior, nuevo, quien, cuando, comentario = null) => {
      db.intervenciones_historial.push({ id: ++intHistId, intervencion_id: iid, estado_anterior_id: anterior ? id('estados_intervencion', anterior) : null, estado_nuevo_id: id('estados_intervencion', nuevo), usuario_id: quien.id, comentario, cambiado_en: iso(cuando) });
      auditoria({ usuario_id: quien.id, accion: anterior ? 'cambiar_estado' : 'crear', entidad: 'intervenciones', entidad_id: iid, datos_anteriores: anterior ? { estado: anterior } : null, datos_nuevos: { estado: nuevo, codigo }, direccion_ip: ip(), creado_en: iso(cuando) });
    };
    hist(null, 'pendiente', gestor, creado, 'Intervención registrada.');
    const evid = (momento, cuando, rep) => {
      const [la, lo] = desplazar(rep.latitud, rep.longitud, az.entre(1, 8), az.entre(0, 6.28));
      const t = new Date(cuando);
      db.evidencias_intervencion.push({
        id: az.uuid(), intervencion_id: iid, reporte_id: rep.id, momento,
        nombre_archivo: `EVID_${t.toISOString().replace(/\D/g, '').slice(0, 14)}.jpg`,
        url_almacenamiento: `intervenciones/${codigo}/${momento}-${az.hex(6)}.jpg`, hash_sha256: az.hex(64),
        tamano_bytes: az.entero(900000, 3800000), tipo_mime: 'image/jpeg', latitud: redondear(la, 6), longitud: redondear(lo, 6),
        descripcion: { antes: 'Estado del daño antes de iniciar.', durante: 'Corte y limpieza del área a intervenir.', despues: 'Superficie terminada.' }[momento],
        tomada_en: iso(cuando), usuario_id: resp.id, subida_en: iso(cuando + az.entre(5, 120) * MINUTO),
        _demo_tipo: verdad.get(rep.id).tipo,
      });
      auditoria({ usuario_id: resp.id, accion: 'cargar_evidencia', entidad: 'evidencias_intervencion', entidad_id: iid, datos_anteriores: null, datos_nuevos: { momento, codigo }, direccion_ip: ip(), creado_en: iso(cuando + 10 * MINUTO) });
    };

    if (plan === 'pendiente') continue;
    if (plan === 'cancelada') {
      const t = Math.min(creado + az.entre(2, 6) * DIA, ahora - HORA);
      it.estado_intervencion_id = id('estados_intervencion', 'cancelada');
      it.observaciones = 'Cancelada: la empresa de acueducto intervendrá la zona primero.';
      it.actualizado_en = iso(t);
      hist('pendiente', 'cancelada', gestor, t, it.observaciones);
      continue;
    }
    // Programación
    const prog = Math.min(creado + az.entre(0.3, 2) * DIA, ahora - 2 * HORA);
    let inicio;
    if (plan === 'programada') inicio = Math.max(ahora + az.entre(1, 12) * DIA, prog + 2 * DIA);
    else if (plan === 'en_ejecucion') {
      inicio = Math.max(prog + 0.5 * DIA, ahora - az.entre(1, 6) * DIA);
      if (inicio > ahora - 2 * HORA) inicio = prog + (ahora - prog) / 2;
    } else inicio = Math.max(prog + DIA, Math.min(prog + az.entre(3, 12) * DIA, ahora - 6 * DIA));
    const duracion = az.entero(1, 4) * DIA;
    it.fecha_programada_inicio = soloFecha(inicio);
    it.fecha_programada_fin = soloFecha(inicio + duracion);
    it.estado_intervencion_id = id('estados_intervencion', 'programada');
    hist('pendiente', 'programada', gestor, prog);
    if (plan === 'programada') { it.actualizado_en = iso(prog); continue; }

    // Ejecución
    const inicioReal = Math.max(inicio + az.entre(-0.4, 1.5) * DIA, prog + 2 * HORA);
    it.fecha_inicio_real = soloFecha(Math.min(inicioReal, ahora - HORA));
    it.estado_intervencion_id = id('estados_intervencion', 'en_ejecucion');
    const tInicio = Math.min(inicioReal, ahora - HORA);
    hist('programada', 'en_ejecucion', resp, tInicio);
    grupo.forEach((c) => evid('antes', tInicio - 30 * MINUTO, c.r));
    evid('durante', Math.min(tInicio + 3 * HORA, ahora - 30 * MINUTO), grupo[0].r);
    if (plan === 'en_ejecucion') {
      // la mayoría va a tiempo; una de cada cuatro ya pasó su fin programado
      it.fecha_programada_fin = az.prob(0.25) ? soloFecha(Math.max(inicio, ahora - az.entre(1, 3) * DIA)) : soloFecha(Math.max(inicio + duracion, ahora + az.entre(1, 4) * DIA));
      it.actualizado_en = iso(tInicio);
      continue;
    }
    // Finalizada
    const finReal = Math.min(inicioReal + duracion + az.entre(-0.5, 2) * DIA, ahora - 2 * HORA);
    it.fecha_fin_real = soloFecha(Math.max(finReal, inicioReal));
    it.costo_real = Math.round((costoEst * az.entre(0.86, 1.18)) / 1000) * 1000;
    it.area_intervenida_m2 = redondear(Math.max(areaM2, 0.4) * az.entre(1.1, 1.5), 2);
    it.estado_intervencion_id = id('estados_intervencion', 'finalizada');
    it.observaciones = az.prob(0.4) ? az.elegir(['Se amplió el área por fisuras en el borde.', 'Trabajo terminado sin novedades.', 'Se requirió cierre parcial del carril durante 4 horas.']) : null;
    hist('en_ejecucion', 'finalizada', resp, finReal);
    grupo.forEach((c) => evid('despues', finReal - 20 * MINUTO, c.r));
    it.actualizado_en = iso(finReal);
  }

  // El consecutivo de las intervenciones sigue el orden en que se registraron
  const renombre = new Map();
  [...db.intervenciones].sort((a, b) => Date.parse(a.creado_en) - Date.parse(b.creado_en)).forEach((it, i) => {
    const nuevo = `INT-2026-${String(i + 1).padStart(4, '0')}`;
    renombre.set(it.codigo, nuevo);
    it.codigo = nuevo;
  });
  db.intervenciones.sort((a, b) => Date.parse(a.creado_en) - Date.parse(b.creado_en));
  for (const e of db.evidencias_intervencion) e.url_almacenamiento = e.url_almacenamiento.replace(/INT-2026-\d{4}/, (c) => renombre.get(c) || c);
  for (const a of db.auditoria) if (a.datos_nuevos?.codigo) a.datos_nuevos.codigo = renombre.get(a.datos_nuevos.codigo) || a.datos_nuevos.codigo;

  // --- Auditoría: inicios de sesión, aprobación de cuentas y parámetros
  for (const u of db.usuarios.slice(0, PERSONAL.length)) {
    for (let k = 0; k < az.entero(3, 8); k++) {
      auditoria({ usuario_id: u.id, accion: 'iniciar_sesion', entidad: 'usuarios', entidad_id: u.id, datos_anteriores: null, datos_nuevos: null, direccion_ip: ip(), creado_en: iso(ahora - az.entre(0.05, 40) * DIA) });
    }
  }
  for (const u of ciudadanos.slice(0, 12)) {
    auditoria({ usuario_id: admin.id, accion: 'aprobar_cuenta', entidad: 'usuarios', entidad_id: u.id, datos_anteriores: { activo: false }, datos_nuevos: { activo: true, rol: 'ciudadano' }, direccion_ip: ip(), creado_en: iso(Date.parse(u.creado_en) + 6 * HORA) });
  }
  const param = db.parametros_sistema[0];
  param.actualizado_por_usuario_id = admin.id;
  param.actualizado_en = iso(ahora - 40 * DIA);
  auditoria({ usuario_id: admin.id, accion: 'actualizar', entidad: 'parametros_sistema', entidad_id: String(param.id), datos_anteriores: { valor: '25' }, datos_nuevos: { valor: '20' }, direccion_ip: ip(), creado_en: param.actualizado_en });
  for (let k = 0; k < 6; k++) {
    const c = az.elegir(db.clasificaciones_ia);
    auditoria({ usuario_id: null, accion: 'clasificar', entidad: 'clasificaciones_ia', entidad_id: c.id, datos_anteriores: null, datos_nuevos: { version_modelo: c.version_modelo, confianza: c.confianza }, direccion_ip: null, creado_en: c.procesado_en });
  }
  db.auditoria.sort((a, b) => Date.parse(a.creado_en) - Date.parse(b.creado_en)).forEach((f, i) => (f.id = i + 1));

  db._meta = { version: VERSION_DATOS, generado_en: iso(ahora), pendientes_aprobacion: pendientes.map((u) => u.id) };
  return db;
}
