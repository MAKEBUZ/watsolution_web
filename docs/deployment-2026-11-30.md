# Despliegue del 30 de noviembre de 2026

La rama de trabajo continúa siendo `feature/ui_improvements`. La versión de aplicación desplegada corresponde a `b7bf8a0`: integra el mapa de suscriptores y los selectores de país/departamento/ciudad con las funciones de producción de WhatsApp, recorridos y administración.

## Imágenes y configuración

- API: `watsolution-server:release-b7bf8a0`.
- Cliente: `watsolution-client:release-b7bf8a0`.
- Sitio: https://watsolution.online.
- Compose existente: `/opt/watsolution/production/compose.yaml`.
- Configuración privada de la API: `/etc/watsolution/api.env`.
- Respaldo, imágenes de referencia y registros: `/opt/watsolution/releases/20261130-map/`.

El servidor se construyó con `server/Dockerfile` y su lockfile. La imagen final incorpora el `dist` compilado de `b7bf8a0`. El cliente se compiló con `STANDALONE=true npm run vite-build -w client` y se empaquetó con `docker/production/Dockerfile.client`, conservando el nginx de producción montado en el contenedor. Se mantuvieron la base, las claves de sesión/MFA, la firma offline, las variables de WhatsApp, el proxy y los dominios.

Bold utiliza `BOLD_API_KEY` y `BOLD_SECRET_KEY` en el entorno privado del servidor. Los nombres locales `LLAVE_IDENTIDAD_BOLD` y `SECRET_KEY_BOLD` se trasladaron a esos nombres esperados por la aplicación. No se incluyen secretos en Git. La firma de órdenes y la verificación del webhook siguen ejecutándose en el servidor.

## Migraciones

Antes del cambio se creó un respaldo PostgreSQL en formato custom y se restauró en una base separada. Sobre esa copia se ejecutaron los entry points compilados, sin `synchronize` ni migraciones históricas de creación de tablas:

```sh
node dist/secure-migration.js --apply
node dist/address-region-migration.js
```

El primer comando registró `AdminExperience1792882800000`; las migraciones previas de seguridad y WhatsApp ya estaban aplicadas. El segundo registró `AddressCoordinates1793750400000`, `AddressLocationAccuracy1793836800000` y `AddressRegion1794441600000`. Las coordenadas existentes mantienen siete decimales. Repetir el entry point de direcciones no vuelve a aplicar cambios.

Después de crear `testimonial`, se aplicaron los permisos de tabla y secuencia con `docker/production/grants.sql` y `psql -v runtime_role=watsolution_runtime`. La revisión de producción detectó inicialmente ese permiso faltante; tras corregirlo, `/api/public/testimonials` devuelve HTTP 200. El usuario de ejecución puede consultar todas las tablas de la aplicación y no recibe acceso a las tablas de historial de migraciones.

La configuración administrativa de migración se suministró con `MIGRATION_DATABASE_URL`, separada del usuario de ejecución de la API. Las diez personas `TEST-MAPA-JUANOY-01` a `TEST-MAPA-JUANOY-10` permanecen en producción. Sus coordenadas siguen pendientes de confirmar: no se inventaron ubicaciones durante este despliegue.

## Validación

- Backend: 33 suites, 243 pruebas aprobadas.
- Frontend: 54 archivos, 296 pruebas aprobadas. En Node 26 se ejecutó Vitest con `NODE_OPTIONS=--no-experimental-webstorage` para usar el almacenamiento de happy-dom.
- Compilaciones de servidor y cliente aprobadas.
- Navegador: selectores regionales, cambio de ciudad, eliminación de coordenadas obsoletas, selección manual y diseño móvil.
- `server/integration/deployment-smoke.cjs` sobre la copia restaurada: permisos CRUD de testimonios, creación transaccional de suscriptor con región, siete decimales, deuda del mapa, hash Bold, rechazo de firma inválida, webhook idempotente y saldo actualizado. Los cambios de esta prueba se revirtieron.
- Imagen nueva sobre la copia: inicio de sesión normal, cuenta, catálogos, mapa con los diez registros, usuarios y estado de WhatsApp; rechazo HTTP de webhook Bold sin firma.
- Producción: ambos contenedores saludables; portada, login y condiciones responden HTTP 200, sin errores JavaScript en Chromium. El SDK público de Bold responde HTTP 200.

No se realizaron cobros reales ni se enviaron mensajes de WhatsApp como prueba. La validación de Bold comprueba la integración técnica con eventos simulados, no una transacción liquidada por el proveedor.

## Reversión de aplicación

El respaldo conserva `compose.rollback.yaml`, `api.env.rollback`, `Caddyfile.rollback` y `database.dump`. Para volver a las imágenes anteriores, restaurar los dos primeros archivos a sus rutas originales y recrear únicamente `api` y `client` con el Compose de producción. Las columnas nuevas son aditivas y no requieren borrar datos para esa reversión. La restauración completa de la base es una operación distinta y no debe usarse para revertir únicamente la interfaz.
