# Facturas móviles y aviso por WhatsApp

La app envía las capturas de lectura y facturación a `POST /api/mobile/capture-billing`.
Si se capturaron sin conexión, el aviso se genera cuando la sincronización confirma
la factura en el backend, no al guardar el borrador local.

`FieldBillingService` confirma lectura, factura y resultado idempotente en una
transacción. El trigger `whatsapp_invoice_event_trigger` de la migración
`WhatsappAccounts1792819200000` genera `invoice.created` dentro de esa misma
transacción. El worker consulta los eventos cada 15 segundos y los encola con una
clave única por evento y vínculo. No se requiere otra llamada desde Flutter.

El cambio permite enviar cada tipo de aviso cuando su propia plantilla esté
configurada y aprobada. Una plantilla de pago o vencimiento pendiente, ausente o
rechazada no bloquea el aviso de nueva factura. La aprobación se vuelve a revisar
antes de enviar. Los eventos de tipos no disponibles no consumen el lote de
nuevas facturas.

## Configuración del servidor

- Canal habilitado: `WHATSAPP_ENABLED=true`, `WHATSAPP_ASSISTANT_ENABLED=true` y
  `WHATSAPP_NOTIFICATIONS_ENABLED=true`.
- Credenciales y cuenta Meta configuradas en el entorno privado del backend.
- `WHATSAPP_TEMPLATE_CREATED`: plantilla Utility aprobada en el idioma de
  `WHATSAPP_TEMPLATE_LANGUAGE`. El transporte existente usa plantillas sin
  parámetros dinámicos.
- Suscriptor con un número vinculado mediante el registro administrativo o la
  verificación de WhatsApp, vínculo vigente y avisos habilitados antes de crear
  la factura. El número pertenece al suscriptor, no al
  operador que registra la lectura.
- Migración de WhatsApp y permisos del usuario de base de datos ya aplicados.

No se agregan migraciones ni secretos a la app. Un error del proveedor no revierte
una factura confirmada. Los resultados ambiguos de envío no se reintentan
ciegamente, para evitar duplicados.

## Prueba local

Desde la raíz del repositorio del backend:

```sh
docker compose -f docker/postgresql-test.yml up -d --wait
BACKEND_ENV=test WATSOLUTION_TEST_DATABASE=local-disposable \
TEST_DATABASE_URL=postgresql://ws_test:ws_test_only@127.0.0.1:55432/ws_integration \
node_modules/.bin/ts-node --project server/tsconfig.json server/integration/mobile-whatsapp.ts
```

La prueba crea y elimina un esquema aislado en PostgreSQL. Intercepta todas las
peticiones a Meta, sin mensajes reales. Comprueba captura móvil, reintento,
conflicto, rollback, consentimiento y aprobación revocada antes del envío.

## Despliegue

Recompilar y desplegar la API con estos cambios, conservando el entorno privado y
la base existente. No requiere reinstalar Flutter. El código local y las pruebas
no activan el cambio en producción: hace falta desplegarlo y revisar la
configuración y aprobación de la plantilla del servidor.
