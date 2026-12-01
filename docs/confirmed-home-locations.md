# Ubicaciones de viviendas

Las referencias de ciudad, barrio y calle se conservan como datos auxiliares, pero ya no cuentan como viviendas ubicadas ni aparecen como paradas de recorrido. No se borran domicilios ni se sustituyen por coordenadas inventadas.

La búsqueda automática requiere coincidencia de calle y número, ciudad y país, y barrio solicitado. Si falta la información del barrio en el proveedor, no se considera confirmada. Ya no retorna referencias generales como alternativa a una vivienda. La búsqueda de recorridos usa la misma validación.

El guardado exige un resultado de dirección o una selección manual. Una selección de ciudad en el formulario sirve de referencia visual, no confirma el domicilio. Si el proveedor no dispone de detalle suficiente, un operador debe confirmar la ubicación de la vivienda sobre el mapa o introducir coordenadas verificadas.

Auditoría inicial de producción: 214 domicilios, 115 referencias de ciudad, 98 de calle y una de barrio; ninguna vivienda confirmada. La búsqueda anterior conservaba la precisión, pero los mapas no la tenían en cuenta. Se corrige en el backend y en ambos mapas. No se promete precisión física de una vivienda a partir de direcciones incompletas.

## Visibilidad de todas las viviendas

Por solicitud posterior del usuario, ambos mapas muestran todas las coordenadas disponibles, también las referencias aproximadas. Se conserva el nivel de precisión en la API y en los detalles del marcador; visible no equivale a dirección exacta. Los recorridos siguen exigiendo ubicaciones confirmadas para no orientar visitas hacia referencias de ciudad.

Los suscriptores con la misma coordenada se agrupan: un marcador con contador permite consultar todos sus nombres y domicilios sin superposición ni desplazamientos ficticios. El mapa de Usuarios informa total visible, coordenadas faltantes y referencias pendientes de confirmar. No se borran registros ni se inventan coordenadas individuales para separar viviendas.
