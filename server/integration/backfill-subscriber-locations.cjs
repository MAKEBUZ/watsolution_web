// Explicit maintenance command. Back up public.address first. No schema synchronization.
require('reflect-metadata');
const { DataSource } = require('typeorm');
const { ormConfig } = require('../dist/orm.config');
const { AddressGeocodingService } = require('../dist/service/address-geocoding.service');
(async () => {
 if (!process.argv.includes('--apply')) throw Error('Pass --apply after backing up public.address');
 const db = await new DataSource({ ...ormConfig(), synchronize: false, migrationsRun: false }).initialize();
 try {
  const rows = await db.query('SELECT a.* FROM address a WHERE EXISTS (SELECT 1 FROM person p WHERE p."addressId"=a.id) AND (a.latitude IS NULL OR a.longitude IS NULL) ORDER BY a.id');
  const geo = new AddressGeocodingService();
  let saved=0, unresolved=0, changed=0;
  for (const row of rows) {
   try {
    const result = await geo.locate({city:row.city,street:row.street,houseNumber:row.house_number,neighborhood:row.neighborhood,countryCode:row.country_code,country:row.country,stateCode:row.state_code,state:row.state});
    const fields=['latitude','longitude','city','street','house_number','neighborhood','country_code','country','state_code','state'];
    const params=[result.latitude,result.longitude,result.locationAccuracy,row.id,...fields.map(f=>row[f])];
    const updated = await db.query(`UPDATE address SET latitude=$1, longitude=$2, location_accuracy=$3, "lastModifiedBy"='automatic-location-backfill', "lastModifiedDate"=now() WHERE id=$4 AND ${fields.map((f,i)=>`"${f}" IS NOT DISTINCT FROM $${i+5}`).join(' AND ')} RETURNING id`,params);
    // TypeORM PostgreSQL returns [rows, affectedCount] for UPDATE queries.
    if(updated[1]===1){ saved++;console.log(JSON.stringify({id:row.id,status:'saved',accuracy:result.locationAccuracy})); }
    else { changed++;console.log(JSON.stringify({id:row.id,status:'changed-concurrently-skipped'})); }
   } catch(e) { unresolved++;console.log(JSON.stringify({id:row.id,status:'unresolved',reason:e.message})); }
  }
  console.log(JSON.stringify({candidates:rows.length,saved,unresolved,changed}));
 } finally {await db.destroy();}
})().catch(e=>{console.error(e.message);process.exitCode=1});
