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

## Actualizaciones de ubicación posteriores

El cliente `release-6bb40e9` elimina la lista de direcciones pendientes del mapa y abre la ubicación desde las acciones de Usuarios, mediante un diálogo centrado. La prueba de navegador cubre escritorio, móvil, colisión de estilos con recorridos, guardado y cierre sin guardar.

La API `release-52e8e90` guarda automáticamente la ubicación antes de completar un registro de usuario sin coordenadas. La misma preparación se usa al guardar direcciones, preservando las coordenadas ya proporcionadas y el nivel de precisión. La consulta geográfica ocurre antes de la transacción de creación de cuenta; si no se puede resolver la dirección, no se crean cuentas parciales y se debe corregir la dirección o seleccionar el punto manualmente. Se corrigieron también los campos opcionales nulos de registros antiguos.

Validación: 246 pruebas del backend aprobadas; en una copia restaurada se verificó por HTTP el registro sin coordenadas y su aparición inmediata en los datos del mapa. El nuevo dato de esa prueba se eliminó al retirar la base aislada.

La actualización de registros existentes se ejecuta explícitamente con `server/integration/backfill-subscriber-locations.cjs --apply`, después de respaldar la base. Solo considera direcciones asociadas a personas que no tienen coordenadas completas. Antes de escribir, compara la dirección y las coordenadas originales para no sobrescribir una edición concurrente. Cada resultado conserva su precisión de barrio, vía o ciudad; las direcciones ficticias o incompletas se informan como no resueltas.

Respaldo y primera ejecución: `/opt/watsolution/releases/20261130-auto-b453d27/`. Corrección de campos nulos y segunda ejecución: `/opt/watsolution/releases/20261130-auto-52e8e90/`. No se requieren nuevas migraciones de esquema.

Resultado: 11 ubicaciones nuevas guardadas y una existente conservada, para 12 de 16 usuarios ubicados. Permanecen cuatro registros sin ubicación válida, con ciudad `ciudad` o `Demostración`; requieren una dirección real. La tabla de noticias permanece vacía.

## Acceso inicial de suscriptores

API `release-14d43c7`: los registros creados desde Usuarios quedan activos, con el correo como login y la identificación como contraseña inicial almacenada mediante bcrypt. Se eliminan espacios exteriores y se conservan los ceros iniciales. Las actualizaciones de perfil no cambian la contraseña. No se modifica la política de cambio o recuperación de contraseñas.

Validación: 35 suites y 249 pruebas aprobadas, compilación de producción y registro transaccional real revertido después de comprobar activación, rol y hash. Se habilitó únicamente la cuenta pendiente indicada por el titular; su inicio de sesión y consulta del portal respondieron HTTP 200 y se cerró la sesión de prueba. No se requieren migraciones. Respaldo de base y Compose en `/opt/watsolution/releases/20261130-access-14d43c7/`.

## Lectura inicial y confirmación de Bold

El cliente permite registrar explícitamente la primera lectura y su fecha desde Facturación en punto físico. Usa la captura idempotente existente, sin crear una factura ni asumir un consumo inicial. La siguiente lectura debe tener fecha posterior. La lectura inicial solicitada para el suscriptor se registró únicamente después de confirmar valor y fecha.

La versión `3f0f372` consulta el comprobante directamente en la API oficial de Bold al volver del pago o pulsar «Verificar nuevamente». La referencia recibida por el navegador debe coincidir con la factura y la referencia que devuelve Bold; se valida aprobación, identificador de transacción e importe antes de liquidar. Comparte la transacción con bloqueo y auditoría del webhook, para evitar duplicar el registro de pago. Los errores del proveedor permiten reintentar sin mostrar una aprobación falsa. Documentación del proveedor: https://developers.bold.co/pagos-en-linea/boton-de-pagos/consulta-de-transacciones.

Validación previa: 261 pruebas del servidor, 301 del cliente y ambas compilaciones aprobadas. Respaldo de base y Compose en `/opt/watsolution/releases/20261130-bold-3f0f372/`. Sin migraciones de esquema.

Verificación en producción: el proveedor confirmó la referencia de la factura 30 como aprobada por $5.500. Dos consultas autenticadas consecutivas devolvieron `APPROVED / PAID`; la base conserva un único evento `PAGO_FACTURA` para `FAC-30`. Se cerró la sesión de verificación. Corresponde al pago de prueba realizado por el usuario; no se inició un cobro adicional.

## Avisos de WhatsApp al registrar usuarios

Versión `55d9189`: el registro valida y normaliza el teléfono y habilita los avisos dentro de la misma transacción que crea usuario, dirección y suscriptor. Los celulares colombianos de diez dígitos reciben el prefijo 57; se rechazan números inválidos o vinculados a otra cuenta. El formulario informa que se habilitan avisos y que pueden cancelarse con BAJA. La fuente administrativa queda identificada como `admin-registration-v1`, con aceptación desde el momento de la operación, sin retroactividad ni desafío de verificación. Esta vinculación administrativa no requiere renovarse cada 90 días.

El mantenimiento explícito `server/integration/enroll-registered-whatsapp.cjs --apply` habilita los registros existentes con número válido y cuenta asociada; informa números compartidos, inválidos o cuentas ambiguas sin modificarlos. No activa cuentas de acceso inactivas ni reenvía eventos históricos. Respaldo de base y Compose: `/opt/watsolution/releases/20261130-enroll-55d9189/`. Sin migraciones de esquema. Validación previa: 271 pruebas del backend, 301 del frontend y ambas compilaciones aprobadas.

Resultado en producción: se habilitó el suscriptor 23; los otros 16 registros tienen teléfono inválido o vacío. La creación real de un suscriptor dentro de una transacción de prueba confirmó la inscripción automática y luego se revirtió. La cuenta 23 conserva avisos activos. No se enviaron mensajes sintéticos ni se reabrió la factura ya pagada.

## Revisión completa del despliegue

Se desplegaron API y cliente `release-b356ba6`, incluida la disponibilidad independiente de plantillas de WhatsApp del commit `2e33e6a`. La compilación del servidor se hizo desde una carpeta `dist` limpia. Se compararon por SHA-256 los 347 archivos compilados del backend y 119 archivos del cliente: coinciden con el build local; nginx conserva su página de error estándar. Se eliminaron los metadatos auxiliares de macOS del empaquetado. Las variables del `.env` local coinciden con las cargadas en la API; no se versionaron secretos.

Validaciones realizadas:

- 271 pruebas del servidor y 301 del cliente aprobadas.
- Integración PostgreSQL aislada: factura móvil, reintento idempotente, conflicto, rollback y avisos por plantilla; peticiones Meta interceptadas, sin mensajes de prueba reales.
- Copia restaurada de producción: permisos, registro con ubicación y WhatsApp, mapa, firma Bold, rechazo de firma falsa, confirmación idempotente y saldo. Se eliminaron la copia y el entorno temporal al finalizar.
- Navegador: diálogo de ubicación en escritorio/móvil; sesión real en producción, portal, pagos, configuración WhatsApp y resultado aprobado de la factura 30, sin errores JavaScript.
- API, cliente y base saludables. Noticias permanece vacío, la factura 30 pagada y los avisos del suscriptor 23 activos.

Respaldo de base, Compose y registros de compilación: `/opt/watsolution/releases/20261130-final-b356ba6/`. No se requieren migraciones nuevas ni se realizaron cobros adicionales. La prueba de WhatsApp comprueba integración y aprobación de plantillas; la entrega de un próximo aviso real dependerá de Meta y de que el teléfono registrado tenga WhatsApp.
