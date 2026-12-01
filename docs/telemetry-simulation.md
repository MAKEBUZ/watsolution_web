# Telemetría simulada

El resumen administrativo muestra datos de demostración; no son lecturas de sensores ni certifican la calidad del agua. No se guardan en mediciones, facturas ni registros operativos.

- Socket.IO sobre WebSocket: namespace `/telemetry-demo`, path `/api/telemetry/socket.io`.
- Autenticación: JWT vigente en `auth.token`, sesión activa y rol `ROLE_ADMIN`. La sesión se comprueba durante la transmisión.
- Evento `telemetry-snapshot`: una muestra inicial y otra cada 3 segundos, con `source: simulation`, `simulated: true`, fecha ISO y secuencia por conexión.
- Presión en bar; tanque en porcentaje; calidad con pH, turbidez en NTU y cloro residual en mg/L. Los valores cambian mediante funciones periódicas acotadas para demostración, sin interpretación sanitaria.
- La interfaz conserva la última muestra al desconectarse y la marca desactualizada después de 10 segundos. Socket.IO reintenta cortes de transporte; una sesión vencida intenta renovar las credenciales. También hay un botón para reconectar.
- Cada conexión libera sus temporizadores al cerrarse. El componente desconecta el socket al salir del resumen.

El proxy debe permitir upgrades WebSocket en `/api/telemetry/socket.io` y el CSP debe permitir `wss://watsolution.online` en `connect-src`.

Pruebas: `server/src/web/rest/telemetry-demo.gateway.spec.ts` abre un servidor real y verifica transmisión, reconexión, autenticación y revocación; `client/src/app/shared/telemetry-demo.spec.ts` verifica valores, origen simulado, obsolescencia y limpieza del componente.
