// Refresh saved attendance metadata; administrative seven-hour credit is preserved.
const fs = require('node:fs');
const path = require('node:path');
require('../node_modules/dotenv').config({path:'backend/.env', quiet:true});
const {PrismaClient}=require('../node_modules/@prisma/client');
const {analyzeAttendance}=require('../dist/timesheet/attendance.util');
(async()=>{const db=new PrismaClient();try {
  const records=await db.timesheetRecord.findMany({where:{source:'hikcentral'}});
  const backup=path.resolve('work/local',`attendance-lunch-backup-${Date.now()}.json`);
  fs.mkdirSync(path.dirname(backup),{recursive:true});fs.writeFileSync(backup,JSON.stringify(records));
  let changed=0;
  for(const record of records){
    let detail;try{detail=JSON.parse(record.comment||'{}');}catch{continue;}
    if(!Array.isArray(detail.attendance?.events))continue;
    const analysis=analyzeAttendance(detail.attendance.events,{date:record.date.toISOString().slice(0,10),directionMode:detail.attendance.directionMode});
    detail.actualHours=analysis.workedMin===null?null:analysis.workedMin/60;
    detail.breaks=analysis.intervals.map(i=>({start:i.exitTime,end:i.entryTime,earlyLunchMin:i.earlyLunchMin,reason:i.kind==='lunch'?'Обед':i.kind==='early_lunch'?'Ранний выход на обед':'Перерыв'}));
    const comment=JSON.stringify(detail);
    if(comment===record.comment&&record.breaks===analysis.breakMin)continue;
    await db.timesheetRecord.update({where:{id:record.id},data:{breaks:analysis.breakMin,comment}});changed++;
  }
  console.log(JSON.stringify({changed,aboveSeven:await db.timesheetRecord.count({where:{hours:{gt:7}}}),backup}));
}finally{await db.$disconnect();}})().catch(e=>{console.error(e.message);process.exitCode=1;});
