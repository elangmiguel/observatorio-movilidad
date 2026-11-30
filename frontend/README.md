# Observatorio de Movilidad Girardot 2026 · Frontend web

Página web del observatorio. Inicia sesión con **Supabase Auth** y trabaja con la **API Laravel** del backend. Para mostrarla sin servidor, también tiene un modo con datos de prueba.

La web **no toma fotos ni crea reportes**: eso se hace solo desde la app móvil. Aquí los reportes se revisan, se priorizan y se les hace seguimiento hasta que la vía queda reparada. Todo se organiza por **barrio** (la web no maneja comunas).

## Cómo abrirla

### Opción 1: sin instalar nada

Abre `dist-archivo/index.html` con doble clic (Chrome, Edge o Firefox). Es un solo archivo con todo adentro.

### Opción 2: en modo desarrollo

Necesitas Node 18 o superior.

```
npm install
npm run dev
```

Abre http://localhost:5173.

### Otros comandos

```
npm run build          # versión para publicar en un hosting, en dist/
npm run build:archivo  # regenera dist-archivo/index.html
npm run preview        # sirve dist/ en local
npm test               # pruebas automáticas (severidad, revisión de reportes, modo real simulado)
```

Si `node_modules` quedó dañado (por ejemplo al copiarlo entre equipos), bórralo y vuelve a correr `npm install`.

## Los dos modos

| | Modo real (por defecto) | Modo datos de prueba |
|---|---|---|
| Inicio de sesión | Supabase Auth: correo y contraseña, registro, recuperar contraseña | Botones "Entrar" por rol, cualquier contraseña |
| Datos | API Laravel (`VITE_API_URL`) | Generados en el navegador y guardados en `localStorage` |
| Fotos | URL temporal del Storage (`GET /api/fotografias/{id}`) | Dibujos de prueba |
| Cambiar de modo | En la pantalla de inicio: "Ver con datos de prueba, sin servidor" | En la pantalla de inicio: "Usar el backend real" |

## Configuración (`.env`)

```
VITE_MODO=real
VITE_API_URL=https://68.211.72.129/api
VITE_SUPABASE_URL=https://vdexiamnrmboplwsdaif.supabase.co
VITE_SUPABASE_PUBLISHABLE_KEY=sb_publishable_...
```

- La clave publicable de Supabase está hecha para ir en el navegador. La clave secreta (`service_role`) **nunca** va aquí: solo en el servidor Laravel.
- La dirección de la API también se puede cambiar sin recompilar. En la pantalla de inicio abre **Conexión con el backend**, escribe la nueva dirección, usa **Probar conexión** y luego **Guardar dirección**. Queda guardada solo en ese navegador.
- Después de cambiar el `.env`, vuelve a correr `npm run build:archivo` para regenerar el archivo único.

## Cómo se conecta

1. **Inicio de sesión.** `POST {SUPABASE_URL}/auth/v1/token?grant_type=password` (el mismo curl del equipo backend). El `access_token` se guarda en el navegador y se renueva solo con el `refresh_token` antes de vencer.
2. **Registro.** `POST /auth/v1/signup` con `data: { nombres, apellidos }`. Supabase manda el correo de confirmación. El enlace vuelve a la web, que lo procesa (`#access_token=...`).
3. **Recuperar contraseña e invitaciones.** `POST /auth/v1/recover`. El enlace del correo abre la pantalla **Contraseña nueva**, que guarda con `PUT /auth/v1/user`. Las invitaciones que manda el administrador (`POST /api/usuarios`) llegan a la misma pantalla.
4. **API.** Cada llamada lleva `Authorization: Bearer {access_token}`. `GET /api/me` trae los roles y permisos. Si la cuenta está inactiva, la API responde 403 y la web muestra "Tu cuenta espera aprobación".

### Rutas del backend que usa la web

| Sección | Rutas |
|---|---|
| Sesión | `GET me` |
| Catálogos | `GET tipos-deterioro, severidades, prioridades, tipos-superficie, tipos-intervencion, estados-reporte, estados-intervencion, tipos-documento, comunas, barrios, roles, permisos` (con `?todos=1`), `POST`/`PATCH` para editar |
| Bandeja y detalle | `GET reportes`, `GET reportes/mis-reportes`, `GET reportes/{id}`, `GET reportes/{id}/fotografias`, `GET reportes/{id}/validaciones`, `GET reportes/{id}/priorizaciones`, `GET fotografias/{id}` |
| Revisión técnica | `POST reportes/{id}/revision`, `POST reportes/{id}/validaciones` (con `deterioros[]` en medidas INVÍAS), `POST reportes/{id}/duplicado`, `POST reportes/{id}/restaurar` (deshace un rechazo; **el backend debe crearla**), `POST deterioros/sugerir-gravedad` |
| Mapa | `GET mapa/reportes` |
| Priorización | `POST reportes/{id}/priorizacion` |
| Intervenciones | `GET`/`POST intervenciones`, `GET`/`PUT intervenciones/{id}`, `POST intervenciones/{id}/estado`, `POST`/`DELETE intervenciones/{id}/reportes`, `GET`/`POST intervenciones/{id}/evidencias` (foto en `multipart/form-data`) |
| Recepción y auditoría | `GET sincronizaciones`, `GET auditoria` |
| Usuarios y roles | `GET`/`POST usuarios`, `PUT usuarios/{id}`, `DELETE usuarios/{id}`, `PUT usuarios/{id}/roles`, `GET roles/{id}`, `PUT roles/{id}/permisos` |

El panorama, los informes, el puntaje sugerido de priorización y los reportes cercanos se calculan en el navegador con los datos que entregan esas rutas, igual que en el modo de prueba (`src/services/apiReal.js`).

### Lo que el backend todavía no tiene

La web lo resuelve así y lo dice en pantalla:

- **Tipos de vía y parámetros del sistema:** se editan y se guardan solo en ese navegador.
- **Marca de "exportado":** se guarda solo en ese navegador.
- **Historial de estados del reporte (`reportes_historial`):** la línea de tiempo se arma con la recepción y las validaciones. Por eso los tiempos de revisión del informe dicen "sin datos".
- **Costos y área reparada de las obras:** no se piden en modo real.
- **Fecha real de inicio y de fin de una obra:** se registra el cambio de estado con la fecha de ese momento.

## Probar contra el servidor real

1. Verifica que la API responda. Sin token, debe contestar 401 en JSON:

   ```
   curl -i https://68.211.72.129/api/me -H "Accept: application/json"
   ```

2. Verifica que Supabase entregue el token (el curl del equipo backend):

   ```
   curl -s "https://vdexiamnrmboplwsdaif.supabase.co/auth/v1/token?grant_type=password" -H "apikey: sb_publishable_4OPu_04h7RB3_4llgWu0pw_GdaW99v6" -H "Content-Type: application/json" -d '{"email":"TU_CORREO","password":"TU_CONTRASENA"}'
   ```

3. Usa ese `access_token` contra la API. Debe devolver tu usuario, tus roles y tus permisos:

   ```
   curl -s https://68.211.72.129/api/me -H "Accept: application/json" -H "Authorization: Bearer EL_ACCESS_TOKEN"
   ```

4. Abre la web, entra con el mismo correo y revisa que el chip de arriba diga **Conectado al backend**.

Si el paso 2 funciona y el 3 da 401, el problema está en el servidor: `SUPABASE_URL` del `.env` de Laravel, o falta la fila del usuario en la tabla `usuarios`. Las demás causas están en `CORRECCIONES_BACKEND.md`.

## Probar sin el servidor real (backend de imitación)

`pruebas/backend-imitacion.mjs` responde como la API Laravel (con las mismas formas de JSON de sus controladores) y como Supabase Auth, con datos de prueba. Sirve para probar el modo real sin red:

```
npm run imitacion
npm run dev:imitacion
```

Corre cada comando en una terminal distinta y abre http://localhost:5173. Todas las cuentas usan la contraseña `12345678`; la lista de correos está en http://localhost:5199/__usuarios.

## Mapa

El mapa es un componente React (react-leaflet) con:

- Buscador de calles, barrios y reportes. Los barrios y reportes del observatorio se buscan sin internet. Las calles y lugares de Girardot se buscan con [Photon](https://photon.komoot.io), un buscador libre sobre OpenStreetMap, limitado a la zona de Girardot. El servidor público de Photon pide un uso razonable; para producción conviene instalar Photon propio.
- Marcadores agrupados (`react-leaflet-cluster`), la capa de concentración de daños, y filtros por barrio, fecha, estado y severidad.
- Teselas de OpenStreetMap (configurables con `VITE_TILE_URL`), que necesitan internet. Sin conexión, los puntos se ven sobre fondo gris.

## Estructura (MVC)

```
src/
  config.js        Modo (real o demo) y direcciones de la API y de Supabase
  views/           Pantallas (V). AccesoViews: registro y contraseñas. InicioPublicoView: página pública
  controllers/     Hooks: sesión (useSesion), consultas y acciones (useConsulta)
  models/          Reglas de negocio: validaciones, transiciones, puntaje, formatos
    severidadEfectiva.js  Regla única de qué severidad y tipo de daño muestra un reporte
  services/
    api.js            Punto único de acceso: elige el modo real o el demo
    apiReal.js        Copia en memoria, lecturas y escrituras del modo real
    http.js           Cliente HTTP del backend: token, errores en español, listados paginados
    datosLocales.js   Lo que el backend aún no guarda (parámetros, tipos de vía) y la base vacía
    conversiones.js   Conversiones puras de los datos del backend
    supabaseAuth.js   Inicio de sesión, registro, recuperación y renovación del token
    apiDemo.js        API simulada (modo de prueba), con las mismas rutas y permisos
    vistas.js         Versión en JS de v_reportes_consolidados y las vistas del panorama
    geocodificador.js Buscador de lugares (Photon)
  data/            Datos de prueba, catálogos y roles del modo demo
  components/      Interfaz: gráficos, mapa (MapaBase, BuscadorMapa), layout
  routes/          Rutas y protección por permiso
pruebas/           Pruebas automáticas (`npm test`) y el backend de imitación
```

## Pruebas automáticas

`npm test` corre tres archivos con el ejecutor de Node (no instala nada extra):

- `severidad.test.mjs`: la regla de severidad (validación, IA y resumen del servidor).
- `revision-demo.test.mjs`: abrir revisión, aprobar, corregir, rechazar, duplicar y revalidar en modo demo.
- `modo-real.test.mjs`: modo real contra un backend simulado; comprueba que al validar con otra severidad el mapa cambia de color.

## Lo que se trajo de la otra versión (v2)

- Página pública de inicio.
- Registro con nombres y apellidos.
- Recuperar contraseña.
- Marcadores agrupados en el mapa.
- Mapa de "mis reportes" para el ciudadano.
- Imprimir o guardar en PDF los informes, con rankings de barrios, vías y tipos de deterioro, y reportes por mes.

La v2 consultaba tablas de Supabase directamente. Aquí todo pasa por la API Laravel, que es la que aplica los permisos.
