# Importación del censo Juanoy

La exportación del Excel se mantiene fuera de Git. No se ejecutan macros ni fórmulas.

1. Exportar con `python3 server/integration/export-juanoy-census.py archivo.xlsx /ruta/privada/censo.json`.
2. Compilar el servidor y ejecutar desde su directorio `node integration/import-juanoy-census.cjs --source=/ruta/privada/censo.json` para revisar el plan.
3. Respaldar la base de datos y aplicar CensusOptionalIdentity como propietario del esquema; la cuenta de la aplicación no necesita permisos DDL. Repetir la importación con `--apply`.

La operación es transaccional y repetible: comprueba los IDs, nombres y matrículas exactos de los 13 registros de prueba antes de eliminarlos. Se detiene si tienen lecturas, facturas o reportes. Elimina sus tres cuentas vinculadas y sesiones; conserva el resto de suscriptores y el historial financiero. Los domicilios antiguos se conservan para no afectar otras referencias.

Combina duplicados idénticos e informa matrículas contradictorias sin elegir una identidad arbitrariamente. Conserva identificación y correo faltantes como NULL mediante la migración CensusOptionalIdentity. Crea cuentas ROLE_USER activas únicamente cuando hay identificación y celular colombiano válido. Login e identificación coinciden; la contraseña inicial se almacena con bcrypt. No inventa correos, documentos, estratos ni coordenadas. No envía mensajes durante la importación.

Las filas incompletas quedan registradas sin cuenta, pendientes de completar datos. Los teléfonos compartidos se conservan sin crear vínculos de WhatsApp ambiguos. Las ubicaciones pueden procesarse con `backfill-subscriber-locations.cjs`; cualquier aproximación conserva su nivel de precisión.

El alta habitual también admite correo omitido: usa la identificación como login. Un correo suministrado sigue siendo el login. La migración inversa falla si quedan valores NULL, evitando perder información del censo.

Pruebas: `node --test server/integration/census-plan.test.cjs` y, desde server, `../node_modules/.bin/jest --runInBand src/service/person-access.spec.ts src/service/person-location.spec.ts`.
