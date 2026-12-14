// Keeps the same canonical employee-day shown by the application. Every original row is backed up before commit.
require('dotenv').config({path:require('node:path').join(__dirname,'../.env'),quiet:true});
const {PrismaClient}=require('@prisma/client');const {canonicalRecords}=require('../dist/timesheet/timesheet-record.util');
const {createHash,randomUUID}=require('node:crypto');const fs=require('node:fs/promises');const path=require('node:path');
const db=new PrismaClient();const hash=row=>createHash('sha256').update(JSON.stringify(row)).digest('hex');
async function run(){
 const apply=process.argv.includes('--apply'),restoreIndex=process.argv.indexOf('--restore');
 const result=await db.$transaction(async tx=>{
  await tx.$executeRawUnsafe('LOCK TABLE "TimesheetRecord" IN SHARE ROW EXCLUSIVE MODE');
  if(await tx.timesheetClosure.count({where:{status:'closed'}}))throw Error('Closed periods exist; repair requires a separate reviewed scope.');
  if(restoreIndex>=0){
   const archive=JSON.parse(await fs.readFile(path.resolve(process.argv[restoreIndex+1]),'utf8'));
   if(archive.format!=='timesheet-days-v1')throw Error('Unsupported backup');
   const actual=await tx.timesheetRecord.findMany({where:{id:{in:archive.after.map(r=>r.id)}}});
   if(actual.length!==archive.after.length||actual.some(row=>hash(row)!==archive.after.find(r=>r.id===row.id).hash))throw Error('Records changed after repair; restore refused to preserve new edits.');
   const removedIds=archive.before.filter(row=>!archive.after.some(r=>r.id===row.id)).map(row=>row.id);
   if(await tx.timesheetRecord.count({where:{id:{in:removedIds}}}))throw Error('An archived identifier is already in use.');
   await tx.timesheetRecord.deleteMany({where:{id:{in:archive.after.map(r=>r.id)}}});
   await tx.timesheetRecord.createMany({data:archive.before.map(row=>({...row,date:new Date(row.date),createdAt:new Date(row.createdAt),updatedAt:new Date(row.updatedAt)}))});
   return {restored:archive.before.length};
  }
  const rows=await tx.timesheetRecord.findMany();const grouped=new Map();
  for(const row of rows){const key=row.personId+':'+row.date.toISOString().slice(0,10);if(!grouped.has(key))grouped.set(key,[]);grouped.get(key).push(row);}
  const affected=[...grouped.values()].filter(group=>group.length>1||group.some(row=>row.date.toISOString().slice(11)!=='00:00:00.000Z'));
  const before=affected.flat(),keepers=affected.map(group=>canonicalRecords(group)[0]);
  const discard=before.filter(row=>!keepers.some(kept=>kept.id===row.id));
  const normalized=keepers.filter(row=>row.date.toISOString().slice(11)!=='00:00:00.000Z');
  const summary={groups:affected.length,removed:discard.length,normalized:normalized.length};
  if(!apply||!before.length)return {...summary,applied:false};
  const after=[];
  await tx.timesheetRecord.deleteMany({where:{id:{in:discard.map(row=>row.id)}}});
  for(const kept of keepers){const row=normalized.some(r=>r.id===kept.id)?await tx.timesheetRecord.update({where:{id:kept.id},data:{date:new Date(kept.date.toISOString().slice(0,10)+'T00:00:00.000Z')}}):kept;after.push({id:row.id,hash:hash(row)});}
  const backup=path.resolve(__dirname,'../../outputs',`timesheet-repair-${new Date().toISOString().replace(/[:.]/g,'-')}-${randomUUID()}.json`);
  await fs.mkdir(path.dirname(backup),{recursive:true});await fs.writeFile(backup,JSON.stringify({format:'timesheet-days-v1',createdAt:new Date().toISOString(),before,after},null,2),{flag:'wx'});
  return {...summary,applied:true,backup};
 },{timeout:30000});
 console.log(JSON.stringify(result,null,2));
}
run().catch(error=>{console.error(error);process.exitCode=1;}).finally(()=>db.$disconnect());
