# Google Maps con respaldo conservado

Google Maps es el proveedor inicial de Usuarios, Mapa y recorridos y el editor de ubicación. Leaflet/MapLibre siguen disponibles en el código y se montan al elegir «Mostrar mapa alternativo» o cuando Google falla. No se borran direcciones ni se geocodifican de nuevo automáticamente.

La llave de navegador se configura en GOOGLE_MAPS_BROWSER_KEY del entorno privado. GET /api/admin/maps-config está restringido a administradores y responde con no-store. La llave de Maps JavaScript necesariamente llega al navegador; no es una credencial de servidor ni se incorpora al repositorio. En Google Cloud debe restringirse a los dominios autorizados y a las API necesarias.

La prueba de Geocoding con la llave demo suministrada devolvió REQUEST_DENIED: falta habilitar la facturación del proyecto. Integrar el SDK no elimina esa limitación. La prueba posterior en producción confirmó que Maps JavaScript sí renderiza el mapa con esta llave demo, sin errores visibles. Geocoding en el navegador devuelve REQUEST_DENIED (la página no puede usar el geocoder), mientras la petición REST indica falta de facturación. Por eso la búsqueda de domicilios sigue usando el proveedor existente; habilitar la geocodificación es independiente de mostrar el mapa. Cambiar el fondo del mapa no confirma las coordenadas previamente aproximadas.

Caddy permite scripts de maps.googleapis.com/maps.gstatic.com, conexiones de Google APIs, gstatic y google.com, además de los orígenes existentes. Referrer-Policy pasa a strict-origin-when-cross-origin para que Google pueda validar la restricción por dominio. No se relajan las restricciones de objetos, ancestros ni formularios.

El SDK se carga una vez por sesión de página. Los mapas agrupan coordenadas repetidas, muestran la precisión declarada y admiten zoom con rueda, selección manual y la línea de recorrido existente. Fallos de autenticación, de carga o de red recuperan el proveedor anterior; el usuario también puede alternar manualmente.

Verificación en producción: Google muestra los 214 suscriptores en Usuarios y Recorridos, el grupo mayor permite consultar sus 115 integrantes, Leaflet/MapLibre permanecen ocultos inicialmente y pueden abrirse explícitamente. La configuración sin sesión responde 401. La llave no aparece en archivos versionados.
