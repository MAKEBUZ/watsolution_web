// Maintenance only: run dry first, back up the DB, then pass --apply.
// Does not send notifications or alter billing, readings, existing customers or passwords.
require('reflect-metadata');
const fs = require('node:fs');
const { DataSource } = require('typeorm');
const { ormConfig } = require('../dist/orm.config');
const { encodePassword } = require('../dist/security/password-util');
const { planCensus } = require('./census-plan.cjs');
const { CensusOptionalIdentity1796083200000 } = require('../dist/migrations/1796083200000-CensusOptionalIdentity');
const source = process.argv.find(a => a.startsWith('--source='))?.slice(9);
const actor = 'census-juanoy-2026-12-01';
const demoIds = [5,6,7,13,14,15,16,17,18,19,20,21,22];
const expectedNumbers = ['DEMO-AWS-1','DEMO-AWS-2','DEMO-AWS-3',...Array.from({length:10},(_,i)=>`TEST-MAPA-JUANOY-${String(i+1).padStart(2,'0')}`)];
(async()=>{
 if(!source) throw Error('Required --source=/private/path/source.json');
 const plan = planCensus(JSON.parse(fs.readFileSync(source,'utf8')));
 const db = await new DataSource({...ormConfig(),synchronize:false,migrationsRun:false}).initialize();
 try {
  await db.transaction('SERIALIZABLE',async q=>{
   await q.query('SELECT pg_advisory_xact_lock(12012026)');
   const demos = await q.query('SELECT id,full_name,subscriber_number,user_id,"addressId" FROM person WHERE id=ANY($1::int[]) FOR UPDATE',[demoIds]);
   for(const p of demos) if(p.subscriber_number !== expectedNumbers[demoIds.indexOf(p.id)] || !/^(Cliente de prueba|Prueba mapa)/i.test(p.full_name)) throw Error(`Unexpected demo identity ${p.id}`);
   for(const table of ['invoice','meter','reporte']) {
    const refs=await q.query(`SELECT count(*)::int AS n FROM ${table} WHERE "personId"=ANY($1::int[])`,[demoIds]);
    if(refs[0].n) throw Error(`Demo has ${table} history: refusing cascading deletion`);
   }
   const userIds=demos.filter(p=>p.user_id).map(p=>Number(p.user_id));
   for(const id of userIds) {
    const users=await q.query('SELECT login FROM jhi_user WHERE id=$1',[id]);
    if(![8,9,10].includes(id) || !/^cliente0[123]$/.test(users[0]?.login || '')) throw Error('Unexpected linked demo account');
    const shared=await q.query('SELECT id FROM person WHERE user_id=$1 AND NOT(id=ANY($2::int[]))',[String(id),demoIds]);
    if(shared.length) throw Error('Demo account is shared');
   }
   let existing=0;
   for(const r of plan.records) {
    const found=await q.query('SELECT * FROM person WHERE subscriber_number=$1 OR (document_number=$2 AND $2 IS NOT NULL)',[r.subscriberNumber,r.documentNumber]);
    if(found.length) {
     if(found.length!==1 || found[0].createdBy!==actor || found[0].subscriber_number!==r.subscriberNumber || found[0].document_number!==r.documentNumber || found[0].full_name!==r.fullName) throw Error(`Existing record conflict at source row ${r.row}`);
     r.existing=true; existing++;
    }
    if(r.activate && !r.existing) {
     const collision=await q.query('SELECT id FROM jhi_user WHERE login=$1',[r.documentNumber]);
     if(collision.length) throw Error(`Login already used at source row ${r.row}`);
    }
   }
   console.log(JSON.stringify({mode:process.argv.includes('--apply')?'apply':'dry-run',deletePeople:demos.length,deleteAccounts:userIds.length,importPeople:plan.records.length-existing,existing,activateAccounts:plan.records.filter(r=>r.activate&&!r.existing).length,withoutAccess:plan.records.filter(r=>!r.activate).length,duplicateRows:plan.duplicates,conflicts:plan.conflicts.map(g=>({subscriber:g[0].subscriberNumber,rows:g.map(r=>r.row)}))}));
   if(!process.argv.includes('--apply')) return;
   await new CensusOptionalIdentity1796083200000().up(q);
   // Keep TypeORM migration bookkeeping aligned without executing unrelated old migrations.
   await q.query(`INSERT INTO migrations(timestamp,name) SELECT 1796083200000,'CensusOptionalIdentity1796083200000' WHERE NOT EXISTS (SELECT 1 FROM migrations WHERE name='CensusOptionalIdentity1796083200000')`);
   // Delete only the exact verified test subscribers; preserve all other application records.
   await q.query('DELETE FROM person WHERE id=ANY($1::int[])',[demos.map(p=>p.id)]);
   if(userIds.length) {
    await q.query('DELETE FROM auth_session WHERE "userId"=ANY($1::int[])',[userIds]);
    await q.query('DELETE FROM account_mfa WHERE "userId"=ANY($1::int[])',[userIds]);
    await q.query('DELETE FROM jhi_user WHERE id=ANY($1::int[])',[userIds]);
   }
   const inserted=[];
   for(const r of plan.records.filter(r=>!r.existing)) {
    const [address]=await q.query(`INSERT INTO address(neighborhood,street,city,country_code,country,state_code,state,"createdBy","lastModifiedBy") VALUES($1,$2,'Pasto','CO','Colombia','NAR','Nariño',$3,$3) RETURNING id`,[r.neighborhood,r.street,actor]);
    let userId=null;
    if(r.activate) {
     const [user]=await q.query(`INSERT INTO jhi_user(login,"firstName",email,activated,"langKey",password,"createdBy","lastModifiedBy") VALUES($1,$2,NULL,true,'es',$3,$4,$4) RETURNING id`,[r.documentNumber,r.fullName,await encodePassword(r.documentNumber),actor]);
     userId=String(user.id);
     await q.query(`INSERT INTO jhi_user_authorities_jhi_authority("jhiUserId","jhiAuthorityName") VALUES($1,'ROLE_USER')`,[user.id]);
    }
    const [person]=await q.query(`INSERT INTO person(full_name,document_number,phone,email,status,created_at,subscriber_number,stratum,user_id,"addressId","createdBy","lastModifiedBy") VALUES($1,$2,$3,NULL,'ACTIVE',now(),$4,NULL,$5,$6,$7,$7) RETURNING id`,[r.fullName,r.documentNumber,r.phone,r.subscriberNumber,userId,address.id,actor]);
    inserted.push({id:person.id,sourceRows:r.sourceRows,accountActive:!!userId});
   }
   console.log(JSON.stringify({inserted}));
  });
 } finally {await db.destroy();}
})().catch(e=>{console.error(e.message);process.exitCode=1});
