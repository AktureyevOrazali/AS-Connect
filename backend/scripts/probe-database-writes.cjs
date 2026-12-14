// Synthetic writes through real services, isolated by savepoints and an outer rollback.
require('dotenv').config({path:require('node:path').join(__dirname,'../.env'),quiet:true});
const assert=require('node:assert/strict');
const {randomUUID}=require('node:crypto');
const {mkdir,writeFile}=require('node:fs/promises');
const path=require('node:path');
const {PrismaClient}=require('@prisma/client');
const {TimesheetService}=require('../dist/timesheet/timesheet.service');
const {TimesheetImportService}=require('../dist/timesheet/timesheet-import.service');
const {VacationsService}=require('../dist/vacations/vacations.service');
const {PeopleService}=require('../dist/people/people.service');
const {DepartmentsService}=require('../dist/departments/departments.service');
const {DocumentsService}=require('../dist/documents/documents.service');
const {localAttendanceTime}=require('../dist/timesheet/attendance.util');
const db=new PrismaClient(),rollback=new Error('ROLLBACK_DATABASE_PROBES');
const runId=randomUUID();let orgId;const results=[];
async function main(){
 try{await db.$transaction(async tx=>{
  const client=new Proxy(tx,{get(target,key){return key==='$transaction'?callback=>callback(client):Reflect.get(target,key);}});
  const org=await tx.organization.create({data:{name:'AUDIT '+runId}});orgId=org.id;
  const a=await tx.department.create({data:{name:'Audit A',organizationId:org.id}});
  const b=await tx.department.create({data:{name:'Audit B',organizationId:org.id}});
  const person=await tx.person.create({data:{name:'Audit employee '+runId,departmentId:a.id}});
  const account=await tx.user.create({data:{email:runId+'@audit.invalid',name:'Audit actor',role:'ADMIN',password:'not-a-login-credential',personId:person.id}});
  const actor={userId:account.id,role:account.role,email:account.email,personId:person.id,departmentId:a.id};
  const time=new TimesheetService(client),csv=new TimesheetImportService(client),vacations=new VacationsService(client);
  async function probe(name,action){await tx.$executeRawUnsafe('SAVEPOINT database_probe');try{results.push({name,...await action()});}finally{await tx.$executeRawUnsafe('ROLLBACK TO SAVEPOINT database_probe');await tx.$executeRawUnsafe('RELEASE SAVEPOINT database_probe');}}
  await probe('employee_create_read_update',async()=>{const people=new PeopleService(client);const created=await people.create({name:'Audit CRUD',departmentId:a.id,portal:false});await people.update(created.id,{position:'Audit position'},actor);const loaded=await people.findOne(created.id,actor);assert.equal(loaded.position,'Audit position');assert.equal(loaded.departmentId,a.id);return {passed:true};});
  await probe('department_cycle_rejected',async()=>{const departments=new DepartmentsService(client);await departments.update(b.id,{parentId:a.id});await assert.rejects(departments.update(a.id,{parentId:b.id}));return {passed:true};});
  await probe('bulk_repeat_same_employee_day',async()=>{const dto={records:[{personId:person.id,departmentId:a.id,date:'2026-10-02',hours:7,source:'manual'}]};await time.createBulkRecords(dto,actor);await time.createBulkRecords(dto,actor);const rows=await tx.timesheetRecord.count({where:{personId:person.id}});return {passed:rows===1,rowsAfterTwoSaves:rows};});
  await probe('bulk_employee_department_consistency',async()=>{await tx.user.update({where:{id:account.id},data:{role:'MANAGER'}});let accepted=true;try{await time.createBulkRecords({records:[{personId:person.id,departmentId:b.id,date:'2026-10-02',hours:7}]},{...actor,role:'MANAGER'});}catch{accepted=false;}return {passed:!accepted,acceptedWrongDepartment:accepted,role:'MANAGER'};});
  await probe('settings_scope_uniqueness',async()=>{const dto={year:2026,month:10,departmentId:a.id,workDays:5,weekStart:'Mon'};await time.createSettings(dto);let accepted=true;try{await time.createSettings(dto);}catch{accepted=false;}return {passed:!accepted,acceptedDuplicate:accepted};});
  await probe('reversed_vacation_period',async()=>{let accepted=true;try{await vacations.create({personId:person.id,departmentId:a.id,startDate:'2026-10-20',endDate:'2026-10-10'},actor);}catch{accepted=false;}return {passed:!accepted,acceptedReversedPeriod:accepted};});
  await probe('advance_total_revalidated_after_lines',async()=>{let saved;try{saved=await new DocumentsService(client).create({type:'ADVANCE',amount:100,departmentId:a.id,personId:person.id,lines:[{lineType:'ITEM',name:'Synthetic invalid cost',quantity:-1,unitPrice:10}]},actor);}catch{return {passed:true,rejected:true};}return {passed:saved.amount>0,savedAmount:saved.amount};});
  await probe('csv_reject_impossible_calendar_date',async()=>{const result=await csv.importFromCsv(`ФИО;Дата;Приход;Уход\n${person.name};31.02.2026;09:00;18:00`);const saved=await tx.timesheetRecord.findFirst({where:{personId:person.id}});return {passed:!saved,created:result.created,errors:result.errors.length,storedDate:saved?.date.toISOString().slice(0,10)};});
  await probe('csv_local_time_roundtrip',async()=>{await csv.importFromCsv(`ФИО;Дата;Приход;Уход\n${person.name};02.10.2026;09:00;18:00`);const event=await tx.skudEvent.findFirst({where:{employeeId:person.id,direction:'entry'}});const local=localAttendanceTime(event.eventTime);return {passed:local.time.slice(0,5)==='09:00',declaredLocalTime:event.eventTimeOnly,actualLocalTime:local.time};});
  await probe('csv_atomic_record_and_passages',async()=>{
   let failureInjected=false;
   const brokenClient=new Proxy(client,{get(target,key){
    // Keep the injected failure inside the transaction callback and emulate its
    // rollback with a savepoint inside the probe's outer transaction.
    if(key==='$transaction')return async callback=>{
     await tx.$executeRawUnsafe('SAVEPOINT csv_atomic_probe');
     try{const result=await callback(brokenClient);await tx.$executeRawUnsafe('RELEASE SAVEPOINT csv_atomic_probe');return result;}
     catch(error){await tx.$executeRawUnsafe('ROLLBACK TO SAVEPOINT csv_atomic_probe');await tx.$executeRawUnsafe('RELEASE SAVEPOINT csv_atomic_probe');throw error;}
    };
    if(key==='skudEvent')return new Proxy(target.skudEvent,{get(model,operation){return operation==='create'?async()=>{failureInjected=true;throw new Error('Synthetic passage storage failure');}:Reflect.get(model,operation);}});
    return Reflect.get(target,key);
   }});
   const result=await new TimesheetImportService(brokenClient).importFromCsv(`ФИО;Дата;Приход;Уход\n${person.name};02.10.2026;09:00;18:00`);
   const rows=await tx.timesheetRecord.count({where:{personId:person.id}});
   return {passed:failureInjected&&result.errors.length===1&&rows===0,failureInjected,errors:result.errors.length,rowsRetainedAfterError:rows};
  });
  await probe('closed_period_database_trigger',async()=>{await tx.timesheetClosure.create({data:{key:`2026-09:${a.id}`,year:2026,month:9,departmentId:a.id,status:'closed',snapshot:{},hash:'audit',closedBy:account.id}});let blocked=false;try{await tx.timesheetRecord.create({data:{personId:person.id,departmentId:a.id,date:new Date('2026-09-01'),hours:7}});}catch(error){blocked=String(error.message).includes('TIMESHEET_CLOSED');}return {passed:blocked,blocked};});
  throw rollback;
 },{timeout:60000});}catch(error){if(error!==rollback)throw error;}
 assert.equal(await db.organization.count({where:{id:orgId}}),0);
 assert.equal(await db.user.count({where:{email:runId+'@audit.invalid'}}),0);
 const report={at:new Date().toISOString(),rollbackVerified:true,results};
 const output=path.join(__dirname,'../../outputs/database-write-probes.json');await mkdir(path.dirname(output),{recursive:true});await writeFile(output,JSON.stringify(report,null,2));console.log(JSON.stringify(report,null,2));
 if(results.some(result=>!result.passed))process.exitCode=1;
}
main().catch(error=>{console.error(error.message);process.exitCode=1;}).finally(()=>db.$disconnect());
