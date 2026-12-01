# Pagos históricos de septiembre a noviembre de 2026

Se utiliza exclusivamente REG PAGO MES, columnas CE, CF y CG. El cruce usa matrículas de los suscriptores del censo ya importado, autorizado incluso cuando el nombre difiere. Solo el texto PAGADO, ignorando espacios y mayúsculas, confirma el pago; celdas vacías y anotaciones de multas o saldos quedan fuera. Una matrícula repetida con meses idénticos no duplica facturas; meses contradictorios detienen el plan.

Generador: `python3 server/integration/plan-fixed-paid-import.py payments-source.json current-people.json /ruta/privada/import.sql`. Los archivos de entrada y el SQL contienen datos personales y no se versionan.

Cada factura lleva PAID, cargo fijo 5000 COP, tarifa variable 0, subsidio 0 y recargos 0. El cierre del periodo se usa como fecha de factura, sin afirmar una fecha real de pago. No se inventan transacciones Bold ni se envían avisos de pago.

Las lecturas acumuladas son SIMULADAS, con observación explícita y trazabilidad del importador. Se genera un escenario sintético estable de 1–4 habitantes, con 4,05–4,95 m³ por habitante/mes y variación suave. No se afirma conocer la ocupación real. La base del 31 de agosto y las lecturas mensuales hasta el último mes pagado permiten diferencias consistentes. Solo se generan lecturas para suscriptores con algún pago confirmado en los tres meses. Estos consumos no afectan el cargo fijo.

Antes de aplicar: respaldo PostgreSQL y ensayo íntegro con ROLLBACK. El SQL valida identidades, rechaza cruces con lecturas ajenas o facturas existentes, conserva los registros anteriores y permite repetir la carga sin duplicarlos. La auditoría registra la celda de origen y la naturaleza simulada del consumo.

Resultado aplicado: 138 suscriptores, 215 facturas (septiembre 138, octubre 42, noviembre 35), total 1.075.000 COP, 353 lecturas simuladas incluida la base. La repetición verificó cero nuevas inserciones.
