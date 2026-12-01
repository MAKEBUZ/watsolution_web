# watsolution

## Gitflow y remediación

- `main`: base de versiones publicadas. Las correcciones se revisan y validan antes de integrar aquí.
- `develop`: integración; parte del commit `595a7b6`, que conserva los cambios locales previos de seguridad y acceso móvil.
- `fix/portal-invoice-isolation`: primera entrega de remediación, con un commit por corrección. Su destino de revisión es `develop`.
- Las siguientes tareas salen de `develop` en ramas `fix/<tema>` o `feature/<tema>` y se integran mediante pull request.
- Una entrega validada se prepara en `release/<version>`. Se actualizan los manifiestos y el lockfile juntos, se integra en `main` y `develop`, y se etiqueta `vMAJOR.MINOR.PATCH`. Las correcciones compatibles incrementan PATCH, las funcionalidades compatibles MINOR y las incompatibles MAJOR. No se etiqueta una versión estable antes de validar staging.
- Los commits usan la identidad Git del responsable. No se añaden coautores automáticos.

Estado del primer lote, 2026-10-05:

| Plan / hallazgo | Cambio | Validación y pendiente |
| --- | --- | --- |
| T-005 / WS-001 | El portal identifica al propietario mediante el ID autenticado; rechaza identidades inválidas y vínculos duplicados; elimina alternativas por login/correo. | 12 pruebas de regresión. Pendientes integración HTTP/PostgreSQL y revisión de vínculos históricos. |
| T-006 / WS-002 | Generar o descargar el PDF actualiza solo su clave y el autor de modificación, sin regrabar la instantánea financiera. | 9 pruebas, incluidos pago y eliminación durante la subida. Pendiente concurrencia real PDF/webhook sobre PostgreSQL. |

Los cuerpos iniciales de los commits de este lote usan las abreviaturas T005/H-001 y T006/H-002; corresponden respectivamente a T-005/WS-001 y T-006/WS-002 del plan.

Comprobaciones locales: 63 pruebas de backend, 182 de frontend y TypeScript del servidor aprobados. Las nuevas regresiones reprodujeron los defectos antes de aplicar las correcciones. Los repositorios de las pruebas son simulados: estos resultados no cierran la validación de PostgreSQL, staging ni los demás hallazgos del plan. Persisten advertencias previas de pruebas y formato del proyecto.

```sh
# Desde la raíz
node node_modules/typescript/bin/tsc -p server/tsconfig.build.json --noEmit
node node_modules/jest/bin/jest.js --config server/package.json --runInBand --coverage=false
# Desde client/
node ../node_modules/vitest/vitest.mjs run
```

Antes de una entrega de producción siguen pendientes el respaldo/restauración, la rotación verificada de credenciales históricas, el entorno aislado y las pruebas de integración del plan. Los informes de auditoría y planificación locales se conservan como evidencia; no forman parte de los commits de código de este lote. Para retirar una corrección ya integrada, usar un commit de reversión de esa corrección y repetir la validación, sin reescribir ramas compartidas.

This application was generated using JHipster 8.10.0, you can find documentation and help at [https://www.jhipster.tech/documentation-archive/v8.10.0](https://www.jhipster.tech/documentation-archive/v8.10.0).

This application was generated using the [NodeJS blueprint](https://github.com/jhipster/generator-jhipster-nodejs) of JHipster 8.10.0, you can find documentation and help at [https://www.jhipster.tech/documentation-archive/v8.10.0](https://www.jhipster.tech/documentation-archive/v8.10.0). For any questions you can refer to the stream lead: [Angelo Manganiello](https://github.com/amanganiello90).

## Project Structure

Node is required for generation and recommended for development. `package.json` is always generated for a better development experience with prettier, commit hooks, scripts and so on.

In the project root, JHipster generates configuration files for tools like git, prettier, husky, and others that are well known and you can find references in the web.

- `.yo-rc.json` - Yeoman configuration file
  JHipster configuration is stored in this file at `generator-jhipster` key. You may find `generator-jhipster-*` for specific blueprints configuration.
- `.yo-resolve` (optional) - Yeoman conflict resolver
  Allows to use a specific action when conflicts are found skipping prompts for files that matches a pattern. Each line should match `[pattern] [action]` with pattern been a [Minimatch](https://github.com/isaacs/minimatch#minimatch) pattern and action been one of skip (default if ommited) or force. Lines starting with `#` are considered comments and are ignored.
- `.jhipster/*.json` - JHipster entity configuration files
- `/docker/` - Docker configurations for the application and services that the application depends on
- `/client/` - Web application.
- `/server/` - NodeJS server application.

## Development

### JWT authentication and authorization

Congratulations! You've selected an excellent way to secure your NHipster application. If you're not sure what JSON Web Token (JWT) is, please see [What the Heck is JWT?](https://jwt.io/introduction/)

Your app uses, to get and use the token, the `server//src/config/application.yml` settings:

```yaml
  ...
  security:
    authentication:
        jwt:
            # This token must be encoded using Base64 and be at least 256 bits long (you can type `openssl rand -base64 64` on your command line to generate a 512 bits one)
            base64-secret: {yourSecret}
            # Token is valid 24 hours
            token-validity-in-seconds: 86400
            token-validity-in-seconds-for-remember-me: 2592000
```

You can use the default secret created from the app, or change it.
So to get a token, you have to pass a POST request on the _api/authenticate_ url with **UserLoginDTO** as body.
For this you can use **swagger ui** on **/api/v2/api-docs** path, or the client login page (if you have generated it).

### Using NestJS CLI

You can also use [NestJS CLI][] to generate some custom server code.

For example, the following command:

    nest generate module my-module

will generate the file:

    create server//src/my-component/my-component.module.ts

### Building and running

#### Running

```bash
npm run start:app
```

#### Building

```bash
npm run build:app
```

The build folder with all compiled sources will be **server//dist**.

> For more explanation about full stack server/client build refer to [server//README.md](server//README.md)
> Before you can build this project, you must install and configure the following dependencies on your machine:

1. [Node.js](https://nodejs.org/): Node is used to run a development web server and build the project.
   Depending on your system, you can install Node either from source or as a pre-packaged bundle.

After installing Node, you should be able to run the following command to install development tools.
You will only need to run this command when dependencies change in [package.json](package.json).

```
npm install
```

We use npm scripts and [Vite][] as our build system.

Run the following commands in two separate terminals to create a blissful development experience where your browser
auto-refreshes when files change on your hard drive.

```
./mvnw
npm start
```

Npm is also used to manage CSS and JavaScript dependencies used in this application. You can upgrade dependencies by
specifying a newer version in [package.json](package.json). You can also run `npm update` and `npm install` to manage dependencies.
Add the `help` flag on any command to see how you can use it. For example, `npm help update`.

The `npm run` command will list all the scripts available to run for this project.

### PWA Support

JHipster ships with PWA (Progressive Web App) support, and it's turned off by default. One of the main components of a PWA is a service worker.

The service worker initialization code is commented out by default. To enable it, uncomment the following code in `client/src/index.html`:

```html
<script>
  if ('serviceWorker' in navigator) {
    navigator.serviceWorker.register('./service-worker.js').then(function () {
      console.log('Service Worker Registered');
    });
  }
</script>
```

Note: [Workbox](https://developers.google.com/web/tools/workbox/) powers JHipster's service worker. It dynamically generates the `service-worker.js` file.

### Managing dependencies

For example, to add [Leaflet][] library as a runtime dependency of your application, you would run following command:

```
npm install --save --save-exact leaflet
```

To benefit from TypeScript type definitions from [DefinitelyTyped][] repository in development, you would run following command:

```
npm install --save-dev --save-exact @types/leaflet
```

Then you would import the JS and CSS files specified in library's installation instructions so that [Vite][] knows about them:
Note: There are still a few other things remaining to do for Leaflet that we won't detail here.

For further instructions on how to develop with JHipster, have a look at [Using JHipster in development][].

## Building for production

## Testing

### Client tests

Unit tests are run by [Vitest][]. They're located near components and can be run with:

```
npm test
```

## Others

### Code quality using Sonar

Sonar is used to analyse code quality. You can start a local Sonar server (accessible on http://localhost:9001) with:

```
docker compose -f src/main/docker/sonar.yml up -d
```

Note: we have turned off forced authentication redirect for UI in [src/main/docker/sonar.yml](src/main/docker/sonar.yml) for out of the box experience while trying out SonarQube, for real use cases turn it back on.

You can run a Sonar analysis with using the [sonar-scanner](https://docs.sonarqube.org/display/SCAN/Analyzing+with+SonarQube+Scanner).
Then, run a Sonar analysis in the server/ folder:

```sh
npm run sonar:scanner
```

For more information, refer to the [Code quality page][].

[JHipster Homepage and latest documentation]: https://www.jhipster.tech
[JHipster 8.10.0 archive]: https://www.jhipster.tech/documentation-archive/v8.10.0
[Using JHipster in development]: https://www.jhipster.tech/documentation-archive/v8.10.0/development/
[Using Docker and Docker-Compose]: https://www.jhipster.tech/documentation-archive/v8.10.0/docker-compose
[Using JHipster in production]: https://www.jhipster.tech/documentation-archive/v8.10.0/production/
[Running tests page]: https://www.jhipster.tech/documentation-archive/v8.10.0/running-tests/
[Code quality page]: https://www.jhipster.tech/documentation-archive/v8.10.0/code-quality/
[Setting up Continuous Integration]: https://www.jhipster.tech/documentation-archive/v8.10.0/setting-up-ci/
[Node.js]: https://nodejs.org/
[NPM]: https://www.npmjs.com/
[Node.js]: https://nodejs.org/
[Webpack]: https://webpack.github.io/
[Jest]: https://facebook.github.io/jest/
[NestJS]: https://nestjs.com/
[NestJS CLI]: https://docs.nestjs.com/cli/usages
[Leaflet]: https://leafletjs.com/
[DefinitelyTyped]: https://definitelytyped.org/

## Revisión local del frontend

Con las dependencias instaladas (`npm install`), ejecuta desde la raíz:

```bash
npm run review
```

Este comando inicia Vite en http://localhost:9000 y la API en el puerto 8080,
con el perfil `dev` y las variables del archivo local `env` de la raíz.
La conexión utiliza `DATABASE_PUBLIC_URL`. El archivo `env` contiene secretos y no debe versionarse.

- Inicio: http://localhost:9000/
- Portal del suscriptor: http://localhost:9000/portal
- Pagos: http://localhost:9000/pagos
- Resumen administrativo: http://localhost:9000/admin/resumen

Usa una cuenta existente con el rol correspondiente. El portal y los pagos requieren
un perfil de suscriptor vinculado. Las pantallas consultan las API existentes; no se
introducen datos de demostración en la aplicación.

Para abrir la pasarela, el servidor requiere `BOLD_API_KEY` y `BOLD_SECRET_KEY`.
La confirmación real depende de la configuración de Bold y su webhook accesible.
Sin esas claves se puede revisar la interfaz y la selección de facturas, pero no
completar el pago. El asistente es opcional y requiere `OPENAI_API_KEY` para atender consultas.

## Docker local con datos de prueba

```bash
npm run local:up
```

Abre **http://localhost:9000**. El puerto 9000 debe estar libre (detén Vite si estaba activo).
Este comando construye la aplicación y levanta PostgreSQL 17 en un proyecto Compose
independiente, `watsolution-local`. Genera claves locales en `.env.local` una sola vez.
No carga el archivo `env` ni las conexiones o credenciales del despliegue.

| Usuario | Contraseña de pruebas | Acceso |
| --- | --- | --- |
| `admin` | `LocalTesting2026!` | Administración |
| `operador` | `LocalTesting2026!` | Operador con seis suscriptores asignados |
| `suscriptor` | `LocalTesting2026!` | Portal vinculado a Ana Pruebas |

Incluye seis suscriptores, 42 lecturas acumuladas (una base y seis meses por persona),
36 facturas pagadas/pendientes/anuladas, seis reportes, tres noticias y una notificación.
Las fechas se calculan al crear los datos. Los registros son sintéticos.
Pagos reales, almacenamiento S3 y consultas a OpenAI requieren sus integraciones;
este entorno no incluye credenciales externas ni simula respuestas exitosas de esos servicios.

La aplicación usa el perfil `local`, con una conexión fija al servicio `postgres-local`.
La carga inicial solo admite una base vacía; al reiniciar conserva los datos y las
contraseñas modificadas. No ejecuta las migraciones históricas del despliegue.
PostgreSQL también está disponible en `127.0.0.1:55433`, base/usuario `ws_local`,
contraseña de pruebas `ws_local_only`.

```bash
npm run local:logs  # Ver los logs de la aplicación
npm run local:down # Detener conservando los datos
npm run local:up   # Reconstruir y arrancar de nuevo
```

Para borrar **solo los datos del entorno Docker local** y volver a cargar los ejemplos:

```bash
docker compose -f docker/local.yml down -v
npm run local:up
```

No uses estas cuentas o credenciales de prueba en un despliegue público.

### Direcciones y mapa de suscriptores

En **Administración → Usuarios**, el mapa muestra las coordenadas de
la dirección de cada suscriptor y ajusta la vista a los puntos registrados. Sin puntos, parte de Pasto. Rojo significa que conserva al menos una factura
`PENDING`, aunque tenga otras pagadas; verde significa que tiene facturas pagadas
y ninguna pendiente. Las canceladas no suman deuda. Gris indica que no tiene
facturas vigentes. El estado se consulta cada 30 segundos, al volver a la pestaña
y con **Actualizar pagos**; al marcar una factura pagada desde Usuarios se actualiza
inmediatamente.

En **Nuevo usuario / Editar**, el formulario ofrece selectores de **País → Estado / Departamento → Ciudad / Municipio**, seguidos de barrio, calle y número. El catálogo se sirve desde la API usando `country-state-city`, sin clave externa. Seleccionar una ciudad sitúa una referencia aproximada en el mapa. **Ubicar con la dirección** busca la vivienda usando la región seleccionada. Al guardar sin ubicación también se
busca automáticamente. No se solicita escribir latitud ni longitud. Las direcciones
sin ubicar se pueden abrir directamente desde la lista bajo el mapa.

La búsqueda reconoce abreviaturas como `call 19#18-40`; un apartamento separado no
reemplaza el número de vivienda incluido en la calle. Primero busca la vivienda,
luego el barrio y la vía. Si únicamente se conoce la ciudad, ofrece una referencia de
ella. Las aproximaciones se identifican en el formulario y el marcador, y se
pueden afinar con un clic en el mapa. Al cambiar la dirección se borra la ubicación
anterior. Un fallo de red muestra un error; no se presenta como una coincidencia.

El servidor usa Photon, con caché de 24 horas, consultas en serie y un máximo de
una solicitud por segundo por proceso. No consulta al escribir ni al refrescar
los pagos. Solo envía los campos de dirección, sin nombres ni información de
facturación. `GEOCODING_PHOTON_URL` permite configurar una instancia propia en lugar
del servidor público; este último no garantiza disponibilidad ni admite uso masivo
([documentación de Photon](https://github.com/komoot/photon#demo-server)). La búsqueda
admite las regiones del catálogo y requiere administrador. La migración
`AddressLocationAccuracy1793836800000` guarda si el punto corresponde a dirección,
vía, barrio, ciudad o selección manual; debe aplicarse antes de desplegar.

Los puntos
del entorno local correspondientes a los usuarios `TEST-1000` a `TEST-1005` son
ubicaciones sintéticas de demostración, no viviendas verificadas.

La migración `AddressCoordinates1793750400000` amplía la precisión a seis decimales.
Debe aplicarse en PostgreSQL antes de guardar ubicaciones en un entorno existente;
el arranque local la aplica a su base aislada. La API del mapa requiere `ROLE_ADMIN`.

Verificación de la agregación sobre PostgreSQL local, sin conservar cambios:

```sh
docker cp server/integration/subscriber-map.cjs watsolution-local-app-1:/app/server/integration/subscriber-map.cjs
docker exec watsolution-local-app-1 node /app/server/integration/subscriber-map.cjs
```

Los endpoints del catálogo, con autenticación de administrador, son:

- `GET /api/addresses/countries`
- `GET /api/addresses/countries/:countryCode/states`
- `GET /api/addresses/countries/:countryCode/states/:stateCode/cities`
- `POST /api/addresses/locate`: acepta `countryCode`, `stateCode`, `city`, `neighborhood`, `street` y `houseNumber`.

Las ciudades incluyen coordenadas de referencia, no coordenadas de viviendas. Se puede escribir una localidad ausente mediante **Otra ciudad / localidad…** y seleccionar el punto manualmente. Cambiar la región limpia los campos dependientes y el punto anterior; las respuestas atrasadas se descartan. Los registros antiguos de Pasto se presentan como Colombia / Nariño; los de otras ciudades conservan sus valores hasta elegir la región.

Antes de desplegar esta versión sobre una base existente, aplicar `AddressRegion1794441600000`, que añade cuatro columnas opcionales sin modificar registros. El comando siguiente usa exclusivamente `MIGRATION_DATABASE_URL`, que debe apuntar a la base de destino; no ejecuta las migraciones históricas de sincronización:

```sh
npm run build:prod -w server
# Exportar MIGRATION_DATABASE_URL desde el entorno seguro del despliegue.
# Usar MIGRATION_TLS=required si la conexión exige TLS con verificación del certificado.
npm run migrate:address-region -w server
```

El arranque de Docker local aplica esta ampliación automáticamente a su base aislada. Para comprobar selectores, cambios de país, puntos en Medellín y Los Ángeles, selección manual con fallo de proveedor y diseño móvil, sin usar cuentas ni guardar registros:

```sh
node server/integration/address-selectors-browser.cjs
```
