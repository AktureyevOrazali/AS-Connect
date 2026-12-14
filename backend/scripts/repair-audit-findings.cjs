// Repairs the explicitly authorized local TEST dataset. Dry run unless --apply.
const path = require('node:path');
const fs = require('node:fs/promises');
const {execFileSync} = require('node:child_process');
require('dotenv').config({path:path.join(__dirname,'../.env'),quiet:true});
const {PrismaClient} = require('@prisma/client');
const db = new PrismaClient();
const root = path.resolve(__dirname,'../..');
const apply = process.argv.includes('--apply');
const stamp = new Date().toISOString().replace(/[:.]/g,'-');
const backupBase = path.join(root,'outputs',`database-repair-${stamp}`);
const normalize = s => String(s || '').trim().toLocaleLowerCase('ru');
async function main(){
 const table=JSON.parse(await fs.readFile(path.join(root,'tmp_hikcentral_data/person-table-all.json'),'utf8'));
 const evidence=JSON.parse((await fs.readFile(path.join(root,'work/missing-department-sources.json'),'utf8')).replace(/^\uFEFF/,''));
 if(apply){
  await fs.mkdir(path.dirname(backupBase),{recursive:true});
  const connection=new URL(process.env.DATABASE_URL);connection.searchParams.delete('schema');
  execFileSync('C:/Program Files/PostgreSQL/15/bin/pg_dump.exe',['--dbname',connection.href,'--format=custom','--file',backupBase+'.dump'],{windowsHide:true,stdio:['ignore','pipe','pipe']});
  const listing=execFileSync('C:/Program Files/PostgreSQL/15/bin/pg_restore.exe',['--list',backupBase+'.dump'],{windowsHide:true,encoding:'utf8'});
  if(!listing.includes('TABLE DATA public Person')||!listing.includes('TABLE DATA public TimesheetRecord'))throw Error('Backup verification failed');
 }
 const result=await db.$transaction(async tx=>{
  if(apply)await tx.$executeRawUnsafe('LOCK TABLE "Person", "Department", "TimesheetRecord", "Document", "Vacation", "TimesheetClosure" IN SHARE ROW EXCLUSIVE MODE');
  else await tx.$executeRawUnsafe('SET TRANSACTION READ ONLY');
  if(await tx.timesheetClosure.count({where:{status:'closed'}}))throw Error('Refusing to repair a dataset containing closed timesheet periods');
  const people=await tx.person.findMany();
  const departments=await tx.department.findMany();
  const head=departments.find(d=>d.id==='63a9e7d8-81b0-4091-9d14-a9c0c6974265');
  if(!head)throw Error('Expected test head office not found');
  const changes=[];
  const finalPeople=new Map();
  for(const person of people){
   const patch={};const reasons=[];
   if(!person.departmentId){
    const source=evidence.find(e=>e.id===person.id);
    if(!source)throw Error('Missing evidence for '+person.id);
    const labels=[...new Set([...(source.departments || []),...(source.skudDepartments || [])].map(s=>normalize(s.split('>').at(-1))).filter(s=>s&&s!=='all departments'))];
    const matches=departments.filter(d=>labels.includes(normalize(d.name)));
    if(labels.length>1||matches.length>1)throw Error('Ambiguous department evidence for '+person.id);
    patch.departmentId=matches[0]?.id || head.id;
    reasons.push(matches.length?'department restored from SKUD source':'test-data fallback to head office authorized by user');
   }
   if(person.iin?.trim()&&!/^\d{12}$/.test(person.iin.trim())){
    const source=table.find(row=>String(row[2])===person.iin.trim());
    // Original CSV personId values are external identifiers, not national IDs.
    const csv=await fs.readFile(path.join(root,'tmp_skud/processed/2026-08-14T10-25-08-859Z_person_test.csv'),'utf8');
    if(!source&&!csv.split(/\r?\n/).some(line=>line.startsWith(person.iin+',')))throw Error('Unverified external identifier for '+person.id);
    if(person.legacyId&&person.legacyId!==person.iin)throw Error('External identifier conflict for '+person.id);
    patch.legacyId=person.iin;patch.iin=null;
    reasons.push('external person identifier moved from iin to legacyId; true IIN remains unspecified');
   }
   finalPeople.set(person.id,{...person,...patch});
   if(Object.keys(patch).length)changes.push({model:'person',before:person,patch,reasons});
  }
  const records=await tx.timesheetRecord.findMany();
  for(const row of records){const person=finalPeople.get(row.personId);if(row.departmentId!==person.departmentId)changes.push({model:'timesheetRecord',before:row,patch:{departmentId:person.departmentId},reasons:['align test timesheet with employee department']});}
  const docs=await tx.document.findMany();
  for(const row of docs){const person=finalPeople.get(row.personId);if(row.departmentId!==person.departmentId){
   if(!['Черновик','Создано'].includes(row.status)||row.signatures?.length||await tx.documentSigning.count({where:{documentId:row.id}}))throw Error('Refusing to alter submitted/signed document '+row.id);
   changes.push({model:'document',before:row,patch:{departmentId:person.departmentId},reasons:['align unsigned test draft with employee department']});
  }}
  for(const row of await tx.vacation.findMany()){
   const patch={};const person=finalPeople.get(row.personId);
   if(row.departmentId!==person.departmentId)patch.departmentId=person.departmentId;
   if(row.endDate<row.startDate){patch.startDate=row.endDate;patch.endDate=row.startDate;}
   if(Object.keys(patch).length)changes.push({model:'vacation',before:row,patch,reasons:['align test vacation department; normalize reversed dates as authorized']});
  }
  const summary={applied:apply,changes:changes.length,byModel:Object.fromEntries([...new Set(changes.map(c=>c.model))].map(model=>[model,changes.filter(c=>c.model===model).length])),departmentFallbacks:changes.filter(c=>c.reasons.some(r=>r.includes('fallback'))).map(c=>({id:c.before.id,name:c.before.name})),invalidIinCleared:changes.filter(c=>Object.hasOwn(c.patch,'iin')).length};
  const report={at:new Date().toISOString(),testDataAuthorization:true,...summary,changes};
  await fs.writeFile(backupBase+(apply?'.before.json':'.plan.json'),JSON.stringify(report,null,2),{flag:'wx'});
  if(apply){
   const director=await tx.user.findFirst({where:{role:'DIRECTOR',isActive:true,NOT:{email:{endsWith:'@demo.azia.local'}}}});
   if(!director)throw Error('Active director required for audit trail');
   for(const change of changes){
    await tx[change.model].update({where:{id:change.before.id},data:change.patch});
    await tx.auditLog.create({data:{userId:director.id,role:director.role,type:'DATA_REPAIR',object:change.before.id,departmentId:change.patch.departmentId || change.before.departmentId || null,action:JSON.stringify({repair:'2026-11-23-test-data',model:change.model,before:Object.fromEntries(Object.keys(change.patch).map(k=>[k,change.before[k]])),after:change.patch,reasons:change.reasons})}});
   }
  }
  return {...summary,backup:apply?backupBase+'.dump':null,details:backupBase+(apply?'.before.json':'.plan.json')};
 },{timeout:60000,isolationLevel:'Serializable'});
 await fs.writeFile(path.join(root,'outputs',apply?'database-repair-result.json':'database-repair-plan.json'),JSON.stringify(result,null,2));
 console.log(JSON.stringify(result,null,2));
}
main().catch(e=>{console.error(e.message);process.exitCode=1;}).finally(()=>db.$disconnect());
