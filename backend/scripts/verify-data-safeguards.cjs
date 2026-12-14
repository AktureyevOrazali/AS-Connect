require('dotenv').config({path:require('node:path').join(__dirname,'../.env'),quiet:true});
const assert=require('node:assert/strict');const {randomUUID}=require('node:crypto');const {PrismaClient}=require('@prisma/client');
const {TimesheetService}=require('../dist/timesheet/timesheet.service');
const {TimesheetImportService}=require('../dist/timesheet/timesheet-import.service');
const {VacationsService}=require('../dist/vacations/vacations.service');
const prisma=new PrismaClient();const runId=randomUUID();const rollback=new Error('ROLLBACK_QA');
async function run(){
 try{await prisma.$transaction(async tx=>{
  let savepoint=0,failEvent=false;
  const db=new Proxy(tx,{get(target,key){
   if(key==='$transaction')return async callback=>{const name='qa_'+(++savepoint);await tx.$executeRawUnsafe('SAVEPOINT '+name);try{const result=await callback(db);await tx.$executeRawUnsafe('RELEASE SAVEPOINT '+name);return result;}catch(error){await tx.$executeRawUnsafe('ROLLBACK TO SAVEPOINT '+name);await tx.$executeRawUnsafe('RELEASE SAVEPOINT '+name);throw error;}};
   if(key==='skudEvent')return new Proxy(tx.skudEvent,{get(model,method){if(method==='create'&&failEvent)return ()=>{throw new Error('QA event failure');};return Reflect.get(model,method);}});
   return Reflect.get(target,key);
  }});
  const org=await tx.organization.create({data:{name:'QA safeguards '+runId}});
  const dept=await tx.department.create({data:{name:'QA department',organizationId:org.id}});
  const person=await tx.person.create({data:{name:'QA safeguards '+runId,departmentId:dept.id}});
  const actor={userId:randomUUID(),email:'qa@test.invalid',role:'DIRECTOR',personId:null,departmentId:null};
  const service=new TimesheetService(db);
  for (const departmentId of [dept.id,undefined]) {
    const settings={year:2098,month:10,departmentId,workDays:5,weekStart:'Mon'};
    if (!departmentId) { await tx.$executeRawUnsafe('SAVEPOINT qa_global_settings'); await tx.timesheetSettings.deleteMany({where:{year:2098,month:10,departmentId:null}}); }
    await service.createSettings(settings);
    await assert.rejects(db.$transaction(()=>service.createSettings(settings)), /Unique constraint/);
    if (!departmentId) { await tx.$executeRawUnsafe('ROLLBACK TO SAVEPOINT qa_global_settings'); await tx.$executeRawUnsafe('RELEASE SAVEPOINT qa_global_settings'); }
  }
  const row={personId:person.id,date:'2026-10-05',hours:7};
  await service.createBulkRecords({records:[row]},actor);await service.createBulkRecords({records:[row]},actor);
  assert.equal(await tx.timesheetRecord.count({where:{personId:person.id}}),1,'Repeated bulk writes must not create duplicates');
  await assert.rejects(service.createBulkRecords({records:[{...row,departmentId:randomUUID()}]},actor),/Подразделение/);
  await assert.rejects(service.createBulkRecords({records:[{...row,date:'2026-02-31'}]},actor),/календарную/);
  const csv=new TimesheetImportService(db);
  const invalid=await csv.importFromCsv(`ФИО;Дата;Приход;Уход\n${person.name};31.02.2026;09:00;18:00`);
  assert.equal(invalid.created,0);assert.equal(invalid.errors.length,1);
  failEvent=true;
  const failed=await csv.importFromCsv(`ФИО;Дата;Приход;Уход\n${person.name};06.10.2026;09:00;18:00`);
  assert.equal(failed.created,0);assert.equal(failed.errors.length,1);
  assert.equal(await tx.timesheetRecord.count({where:{personId:person.id,date:new Date('2026-10-06')}}),0,'A failed event must roll back its timesheet row');
  failEvent=false;
  const valid=await csv.importFromCsv(`ФИО;Дата;Приход;Уход\n${person.name};06.10.2026;09:00;18:00`);
  assert.equal(valid.created,1);assert.deepEqual(valid.errors,[]);
  assert.equal((await tx.skudEvent.findFirst({where:{personName:person.name,eventTimeOnly:'09:00'}})).eventTime.toISOString(),'2026-10-06T04:00:00.000Z');
  const vacations=new VacationsService(db);
  await assert.rejects(vacations.create({personId:person.id,departmentId:dept.id,startDate:'2026-10-10',endDate:'2026-10-05'},actor),/период/);
  throw rollback;
 },{timeout:30000});}catch(error){if(error!==rollback)throw error;}
 assert.equal(await prisma.organization.count({where:{name:'QA safeguards '+runId}}),0);
 console.log('PASS: bulk idempotency, department spoofing blocked, invalid dates rejected, failed CSV writes rolled back, UTC/local time aligned, vacation dates checked; all QA data rolled back.');
}
run().catch(error=>{console.error(error);process.exitCode=1;}).finally(()=>prisma.$disconnect());
