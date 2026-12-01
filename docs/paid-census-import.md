# Pagos históricos de septiembre a noviembre de 2026

Se utiliza exclusivamente REG PAGO MES, columnas CE, CF y CG. El cruce usa matrículas de los suscriptores del censo ya importado, autorizado incluso cuando el nombre difiere. Solo el texto PAGADO, ignorando espacios y mayúsculas, confirma el pago; celdas vacías y anotaciones de multas o saldos quedan fuera. Una matrícula repetida con meses idénticos no duplica facturas; meses contradictorios detienen el plan.

Generador: `python3 server/integration/plan-fixed-paid-import.py payments-source.json current-people.json /ruta/privada/import.sql`. Los archivos de entrada y el SQL contienen datos personales y no se versionan.

Cada factura lleva PAID, cargo fijo 5000 COP, tarifa variable 0, subsidio 0 y recargos 0. El cierre del periodo se usa como fecha de factura, sin afirmar una fecha real de pago. No se inventan transacciones Bold ni se envían avisos de pago.

Las lecturas acumuladas son SIMULADAS, con observación explícita y trazabilidad del importador. Se genera un escenario sintético estable de 1–4 habitantes, con 4,05–4,95 m³ por habitante/mes y variación suave. No se afirma conocer la ocupación real. La base del 31 de agosto y las lecturas mensuales hasta el último mes pagado permiten diferencias consistentes. Solo se generan lecturas para suscriptores con algún pago confirmado en los tres meses. Estos consumos no afectan el cargo fijo.

Antes de aplicar: respaldo PostgreSQL y ensayo íntegro con ROLLBACK. El SQL valida identidades, rechaza cruces con lecturas ajenas o facturas existentes, conserva los registros anteriores y permite repetir la carga sin duplicarlos. La auditoría registra la celda de origen y la naturaleza simulada del consumo.

Resultado aplicado: 138 suscriptores, 215 facturas (septiembre 138, octubre 42, noviembre 35), total 1.075.000 COP, 353 lecturas simuladas incluida la base. La repetición verificó cero nuevas inserciones.

## Revisión posterior: cargo fijo más consumo

La configuración anterior fue reemplazada por instrucción del usuario: 5000 COP + 500 COP/m³, sin subsidios ni recargos. `reprice-census.py` aplica el plan corregido sobre los mismos 215 IDs de factura y 353 lecturas, conservando PAID y la evidencia de la hoja. Los PDF almacenados se invalidan para que se regeneren con el importe nuevo. No crea eventos de WhatsApp ni reenvía pagos.

La simulación parte de contador cero y usa escenarios sintéticos estables de 1–4 personas: 2,4–4,8; 7,8–9,6; 11–14,4; y 12–16 m³ por mes, respectivamente. Todos los consumos mensuales quedan entre 0 y 16; el contador acumulado sigue sumando periodos. El historial distingue ambos conceptos. Estos rangos son parámetros solicitados para pruebas, no lecturas reales ni afirmaciones verificadas sobre los hogares.

La revisión conserva los registros ajenos a esta importación y se detiene si encuentra lecturas posteriores de otro origen. El respaldo conserva los valores anteriores. Ensayo con rollback y repetición tras aplicar comprueban alcance e idempotencia. La auditoría documenta los importes anteriores y corregidos.
