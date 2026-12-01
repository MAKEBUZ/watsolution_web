// Explicit, one-time administrative enrollment. Does not backdate consent or replay historic invoice events.
require('reflect-metadata');
const {DataSource}=require('typeorm');
const {ormConfig}=require('../dist/orm.config');
const {registrationPhone,enrollRegistration}=require('../dist/service/whatsapp-registration');
(async()=>{
 if(!process.argv.includes('--apply'))throw Error('Use --apply after backing up the database');
 const db=await new DataSource({...ormConfig(),synchronize:false,migrationsRun:false}).initialize();
 try{
  const rows=await db.query(`SELECT p.id,p.phone,p.user_id,u.activated FROM person p LEFT JOIN jhi_user u ON p.user_id=u.id::text ORDER BY p.id`);
  const phones=new Map(); const users=new Map();
  for(const row of rows){
   try{row.destination=registrationPhone(row.phone);phones.set(row.destination,(phones.get(row.destination)||0)+1);}catch{}
   if(row.user_id)users.set(row.user_id,(users.get(row.user_id)||0)+1);
  }
  let enrolled=0,skipped=0;
  for(const row of rows){
   let reason=!row.destination?'invalid_phone':!row.user_id || row.activated==null?'missing_account':phones.get(row.destination)>1?'shared_phone':users.get(row.user_id)>1?'shared_account':null;
   if(!reason)try{
    await db.transaction(async q=>{
     const [current]=await q.query('SELECT phone,user_id FROM person WHERE id=$1 FOR UPDATE',[row.id]);
     if(current?.phone!==row.phone || current?.user_id!==row.user_id)throw Error('changed_concurrently');
     await enrollRegistration(q,Number(row.user_id),row.id,row.destination);
    });enrolled++;
   }catch{reason='conflicting_or_changed_account';}
   if(reason)skipped++;
   console.log(JSON.stringify({personId:row.id,status:reason||'enrolled',accountActive:row.activated}));
  }
  console.log(JSON.stringify({enrolled,skipped}));
 }finally{await db.destroy();}
})().catch(e=>{console.error(e.message);process.exitCode=1});
