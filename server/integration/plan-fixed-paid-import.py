"""Build private, transactional SQL from REG PAGO MES export and current census.
Usage: python3 plan-fixed-paid-import.py payments.json people.json output.sql
No macros/formulas executed. Match by subscriber number as authorized. No messages sent.
"""
import json, sys, re, math, hashlib, calendar
from pathlib import Path
ACTOR = 'paid-census-sep-nov-2026-v1'
def plan(rows, people):
    people = {p['subscriber_number']: p for p in people}
    paid, meters, seen = [], [], {}
    for row in rows[2:]:
        d = {re.sub(r'\d', '', k): v for k, v in row.items()}
        p = people.get(d.get('A'))
        if not p: continue
        months = [m for col, m in [('CE',9),('CF',10),('CG',11)] if str(d.get(col,'')).strip().upper() == 'PAGADO']
        if not months: continue
        if p['id'] in seen:
            if seen[p['id']] != months: raise ValueError('Conflicting repeated subscriber months')
            continue  # Same subscription/month repeated in Excel: never bill twice.
        seen[p['id']] = months
        seed = int(hashlib.sha256(p['subscriber_number'].encode()).hexdigest()[:8],16)
        household = 1 + seed % 4  # Synthetic scenario, never a claim about actual occupancy.
        value = float(100 + seed % 700)
        for month in range(8, max(months)+1):
            consumption = 0 if month == 8 else round(household * (4.5 + 0.45 * math.sin(seed % 31 + month * 0.8)),2)
            value = round(value + consumption,2)
            date = f'2026-{month:02d}-{calendar.monthrange(2026,month)[1]}'
            meters.append(dict(person_id=p['id'],date=date,value=value,address_id=p['addressId']))
            if month in months:
                col={9:'CE',10:'CF',11:'CG'}[month]
                cell=next(k for k in row if re.sub(r'\d','',k)==col)
                paid.append(dict(person_id=p['id'],subscriber=p['subscriber_number'],date=date,consumption=consumption,cell=cell))
    return paid, meters

def sql(rows, people):
    paid, meters = plan(rows, people)
    def literal(v): return "'" + json.dumps(v,ensure_ascii=False).replace("'","''") + "'"
    return f'''BEGIN;
SELECT pg_advisory_xact_lock(12012027);
CREATE TEMP TABLE import_paid AS SELECT * FROM json_to_recordset({literal(paid)}) AS x(person_id int,subscriber text,date date,consumption numeric,cell text);
CREATE TEMP TABLE import_meters AS SELECT * FROM json_to_recordset({literal(meters)}) AS x(person_id int,date date,value numeric,address_id int);
CREATE TEMP TABLE original_invoices AS SELECT * FROM invoice;
CREATE TEMP TABLE original_meters AS SELECT * FROM meter;
DO $$ BEGIN
 IF EXISTS(SELECT 1 FROM import_paid i LEFT JOIN person p ON p.id=i.person_id WHERE p.id IS NULL OR p.subscriber_number<>i.subscriber OR p."createdBy"<>'census-juanoy-2026-12-01') THEN RAISE EXCEPTION 'Subscriber identity changed'; END IF;
 IF EXISTS(SELECT 1 FROM meter WHERE "personId" IN(SELECT person_id FROM import_paid) AND "createdBy" IS DISTINCT FROM '{ACTOR}') THEN RAISE EXCEPTION 'Existing real or unrelated readings; review before importing'; END IF;
 IF EXISTS(SELECT 1 FROM invoice WHERE "personId" IN(SELECT person_id FROM import_paid) AND "createdBy" IS DISTINCT FROM '{ACTOR}' AND issue_date BETWEEN '2026-09-01' AND '2026-11-30') THEN RAISE EXCEPTION 'Existing billing; review before importing'; END IF;
END $$;
INSERT INTO meter(water_measure,reading_date,observation,created_at,"personId","addressId","createdBy","lastModifiedBy")
SELECT value,date,'SIMULADA: serie de demostración, no lectura real. Consumo según escenario sintético de 1 a 4 personas; no determina la tarifa fija.',now(),person_id,address_id,'{ACTOR}','{ACTOR}' FROM import_meters i
WHERE NOT EXISTS(SELECT 1 FROM meter m WHERE m."personId"=i.person_id AND m.reading_date=i.date AND m."createdBy"='{ACTOR}');
INSERT INTO invoice(issue_date,due_date,consumption_m_3,amount_due,rate_per_m3,fixed_charge,subsidy_percent,additional_charges,status,created_at,"meterId","personId","createdBy","lastModifiedBy")
SELECT i.date,i.date,i.consumption,5000,0,5000,0,0,'PAID',now(),m.id,i.person_id,'{ACTOR}','{ACTOR}' FROM import_paid i JOIN meter m ON m."personId"=i.person_id AND m.reading_date=i.date AND m."createdBy"='{ACTOR}'
WHERE NOT EXISTS(SELECT 1 FROM invoice f WHERE f."personId"=i.person_id AND f.issue_date=i.date AND f."createdBy"='{ACTOR}');
INSERT INTO activity_log(action,description,reference,amount,person_name,created_at,"createdBy","lastModifiedBy")
SELECT 'IMPORTACION_PAGO','Pago histórico confirmado por REG PAGO MES, celda '||i.cell||'. Tarifa fija $5.000. Fecha de factura = cierre del periodo; fecha exacta de pago no informada. Consumo y lecturas SIMULADOS.','FAC-'||f.id,5000,p.full_name,now(),'{ACTOR}','{ACTOR}'
FROM import_paid i JOIN person p ON p.id=i.person_id JOIN invoice f ON f."personId"=i.person_id AND f.issue_date=i.date AND f."createdBy"='{ACTOR}'
WHERE NOT EXISTS(SELECT 1 FROM activity_log a WHERE a.reference='FAC-'||f.id AND a."createdBy"='{ACTOR}');
DO $$ BEGIN
 IF EXISTS(SELECT * FROM original_invoices EXCEPT SELECT * FROM invoice) OR EXISTS(SELECT * FROM original_meters EXCEPT SELECT * FROM meter) THEN RAISE EXCEPTION 'Existing data changed'; END IF;
 IF (SELECT count(*) FROM invoice WHERE "createdBy"='{ACTOR}')<>(SELECT count(*) FROM import_paid) THEN RAISE EXCEPTION 'Import count mismatch'; END IF;
 IF EXISTS(SELECT 1 FROM invoice WHERE "createdBy"='{ACTOR}' AND (status<>'PAID' OR amount_due<>5000 OR fixed_charge<>5000 OR rate_per_m3<>0)) THEN RAISE EXCEPTION 'Incorrect imported amount'; END IF;
END $$;
COMMIT;
SELECT issue_date,count(*),sum(amount_due) FROM invoice WHERE "createdBy"='{ACTOR}' GROUP BY issue_date ORDER BY issue_date;
'''
if __name__ == '__main__':
    rows=json.loads(Path(sys.argv[1]).read_text()); people=json.loads(Path(sys.argv[2]).read_text())
    paid,meters=plan(rows,people)
    Path(sys.argv[3]).write_text(sql(rows,people))
    print(json.dumps(dict(invoices=len(paid),subscribers=len(set(p['person_id'] for p in paid)),readings=len(meters),amount=len(paid)*5000)))
