"""Replace the v1 simulation in place: 5000 COP + 500 COP/m³, at most 16 m³/month.
Input: revised-consumption-plan.json; output: private transactional SQL.
Retains invoice IDs and PAID state so existing payment events are not duplicated.
"""
import json,sys
from pathlib import Path
ACTOR='paid-census-sep-nov-2026-v1'
REVISION='census-consumption-revision-v2'
def build(plan):
    paid,meters=plan['paid'],plan['meters']
    if len(paid)!=215 or len(meters)!=353: raise ValueError('Unexpected import scope')
    if any(not 0 < p['consumption'] <=16 for p in paid):raise ValueError('Monthly consumption outside limits')
    previous={}
    for m in meters:
        key=m['person_id']; delta=round(m['value']-previous.get(key,0),2)
        if not 0<=delta<=16:raise ValueError('Invalid monthly counter progression')
        previous[key]=m['value']
    def lit(value):return "'"+json.dumps(value,ensure_ascii=False).replace("'","''")+"'"
    return f'''BEGIN;
SELECT pg_advisory_xact_lock(12012027);
CREATE TEMP TABLE revised_paid AS SELECT * FROM json_to_recordset({lit(paid)}) AS x(person_id int,subscriber text,date date,consumption numeric,cell text);
CREATE TEMP TABLE revised_meters AS SELECT * FROM json_to_recordset({lit(meters)}) AS x(person_id int,date date,value numeric,address_id int);
CREATE TEMP TABLE keep_invoices AS SELECT * FROM invoice WHERE "createdBy" IS DISTINCT FROM '{ACTOR}';
CREATE TEMP TABLE keep_meters AS SELECT * FROM meter WHERE "createdBy" IS DISTINCT FROM '{ACTOR}';
CREATE TEMP TABLE old_amounts AS SELECT id,amount_due FROM invoice WHERE "createdBy"='{ACTOR}';
DO $$ BEGIN
 IF (SELECT count(*) FROM invoice WHERE "createdBy"='{ACTOR}')<>215 OR (SELECT count(*) FROM meter WHERE "createdBy"='{ACTOR}')<>353 THEN RAISE EXCEPTION 'Scope changed'; END IF;
 IF EXISTS(SELECT 1 FROM revised_paid r LEFT JOIN person p ON p.id=r.person_id WHERE p.id IS NULL OR p.subscriber_number<>r.subscriber) THEN RAISE EXCEPTION 'Subscriber mismatch'; END IF;
 IF EXISTS(SELECT 1 FROM meter WHERE "personId" IN(SELECT person_id FROM revised_paid) AND "createdBy" IS DISTINCT FROM '{ACTOR}') THEN RAISE EXCEPTION 'Unrelated subsequent reading; cannot rebase'; END IF;
 IF (SELECT count(*) FROM revised_paid r JOIN invoice i ON i."personId"=r.person_id AND i.issue_date=r.date AND i."createdBy"='{ACTOR}' AND i.status='PAID')<>215 THEN RAISE EXCEPTION 'Invoices changed'; END IF;
 IF (SELECT count(*) FROM revised_meters r JOIN meter m ON m."personId"=r.person_id AND m.reading_date=r.date AND m."createdBy"='{ACTOR}')<>353 THEN RAISE EXCEPTION 'Readings changed'; END IF;
END $$;
UPDATE meter m SET water_measure=r.value,observation='SIMULADA: contador acumulado desde cero; consumo mensual máximo 16 m³. Escenario sintético de hogar, no medición ni ocupación real.',"lastModifiedBy"='{REVISION}',"lastModifiedDate"=now()
FROM revised_meters r WHERE m."personId"=r.person_id AND m.reading_date=r.date AND m."createdBy"='{ACTOR}' AND (m.water_measure<>r.value OR m."lastModifiedBy" IS DISTINCT FROM '{REVISION}');
UPDATE invoice i SET consumption_m_3=r.consumption,rate_per_m3=500,fixed_charge=5000,amount_due=round(5000+r.consumption*500,2),subsidy_percent=0,additional_charges=0,pdf_url=NULL,"lastModifiedBy"='{REVISION}',"lastModifiedDate"=now()
FROM revised_paid r WHERE i."personId"=r.person_id AND i.issue_date=r.date AND i."createdBy"='{ACTOR}' AND (i.consumption_m_3<>r.consumption OR i.rate_per_m3<>500 OR i."lastModifiedBy" IS DISTINCT FROM '{REVISION}');
UPDATE activity_log a SET amount=i.amount_due,description='Pago histórico según REG PAGO MES. Importe recalculado por instrucción administrativa: $5.000 + $500 por m³ SIMULADOS. Fecha exacta de pago no informada.',"lastModifiedBy"='{REVISION}',"lastModifiedDate"=now()
FROM invoice i WHERE a.reference='FAC-'||i.id AND a."createdBy"='{ACTOR}' AND i."createdBy"='{ACTOR}' AND a."lastModifiedBy" IS DISTINCT FROM '{REVISION}';
INSERT INTO activity_log(action,description,reference,amount,person_name,created_at,"createdBy","lastModifiedBy")
SELECT 'AJUSTE_SIMULACION','Revisión autorizada: importe anterior '||o.amount_due||', nuevo '||i.amount_due||'. Consumo simulado máximo 16 m³ mensual; cargo fijo 5000 y tarifa 500/m³. Se conserva estado PAGADO.','FAC-'||i.id,i.amount_due,p.full_name,now(),'{REVISION}','{REVISION}'
FROM invoice i JOIN old_amounts o ON o.id=i.id JOIN person p ON p.id=i."personId" WHERE NOT EXISTS(SELECT 1 FROM activity_log a WHERE a.reference='FAC-'||i.id AND a."createdBy"='{REVISION}');
DO $$ BEGIN
 IF EXISTS(SELECT * FROM keep_invoices EXCEPT SELECT * FROM invoice) OR EXISTS(SELECT * FROM keep_meters EXCEPT SELECT * FROM meter) THEN RAISE EXCEPTION 'Unrelated records changed'; END IF;
 IF EXISTS(SELECT 1 FROM invoice WHERE "createdBy"='{ACTOR}' AND (consumption_m_3>16 OR amount_due<>5000+500*consumption_m_3 OR status<>'PAID')) THEN RAISE EXCEPTION 'Incorrect recalculation'; END IF;
END $$;
COMMIT;
SELECT issue_date,count(*),min(consumption_m_3),max(consumption_m_3),sum(amount_due) FROM invoice WHERE "createdBy"='{ACTOR}' GROUP BY issue_date ORDER BY issue_date;
'''
if __name__=='__main__':Path(sys.argv[2]).write_text(build(json.loads(Path(sys.argv[1]).read_text())))
