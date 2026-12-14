import { createRequire } from 'node:module';
import { randomUUID, randomBytes } from 'node:crypto';
import { mkdirSync, writeFileSync, appendFileSync, existsSync, readFileSync } from 'node:fs';
import { spawn, execFileSync } from 'node:child_process';
import os from 'node:os';

// Run from the repository root. Uses real report data and temporary accounts; no business writes.
const require = createRequire(new URL('../backend/package.json', import.meta.url));
require('dotenv').config({ path: ['backend/.env.local', 'backend/.env'], quiet: true });
const { PrismaClient } = require('@prisma/client');
const bcrypt = require('bcrypt');
const db = new PrismaClient();
const root = process.cwd();
const out = `${root}/outputs/sustained-load-${new Date().toISOString().replace(/[:.]/g, '-')}`;
mkdirSync(out, { recursive: true });
console.log('OUTPUT', out);
const base = process.env.LOAD_TEST_URL || 'http://localhost:5174';
const runId = randomUUID();
const targetUsers = Number(process.env.LOAD_TEST_SOAK_USERS || 0);
const maxMixedUsers = Number(process.env.LOAD_TEST_MAX_USERS || 400);
const editSeconds = Number(process.env.LOAD_TEST_EDIT_SECONDS || 0);
const password = randomBytes(24).toString('base64url');
const users = Array.from({ length: 400 }, (_, i) => ({ id: randomUUID(),
  email: `load-${runId}-${i}@test.invalid`, login: `load-${runId}-${i}`,
  name: `Нагрузочная проверка ${i}`, role: i % 5 === 0 ? 'DIRECTOR' : 'NONE' }));
const report = { startedAt: new Date().toISOString(), base, out, hardware: {
  cpu: os.cpus()[0].model, logicalCpus: os.cpus().length, ramGB: +(os.totalmem()/2**30).toFixed(1) },
  environment: 'Existing Nest watch API + Vite dev proxy; generator and PostgreSQL share this computer unless databaseHost says otherwise',
  databaseHost: new URL(process.env.DATABASE_URL).hostname,
  model: { directorFraction: .2, employeeFraction: .8, parallelRequestsPerVisit: 2,
    temporaryAccountEditSeconds: editSeconds,
    thinkTimeSeconds: [2.5, 3.5], reportScope: 'whole company, busiest month by timesheet records',
    thresholds: { lightP95Ms: 3000, heavyP95Ms: 10000, errorPercent: 1, timeoutMs: 30000 },
    limitations: ['Read-only HTTP load; no approvals, imports, signatures, calls or uploads',
      'Temporary users have no linked employee or accumulated personal tasks',
      'Document count is recorded in data; small document sets do not benchmark large document analytics',
      'Closed-loop load with think time; saturation reduces achieved request rate',
      'Local network and physical mobile hardware not benchmarked'] },
  baselines: [], phases: [] };
let monitor;
let editTimer;
let editing = false;
let edits = 0;
const editErrors = [];
let tokens = [];
let primaryHeavy;
let heavyPaths;
const save = () => writeFileSync(`${out}/report.json`, JSON.stringify(report, null, 2));
const sleep = ms => new Promise(resolve => setTimeout(resolve, ms));
const percentile = (values, p) => values.length ? Math.round([...values].sort((a,b)=>a-b)[Math.min(values.length-1, Math.ceil(values.length*p)-1)]) : null;
const stats = entries => ({ requests: entries.length, errors: entries.filter(e=>e.error).length,
  errorPercent: entries.length ? +(100*entries.filter(e=>e.error).length/entries.length).toFixed(2) : 0,
  p50Ms: percentile(entries.map(e=>e.ms),.5), p95Ms: percentile(entries.map(e=>e.ms),.95),
  p99Ms: percentile(entries.map(e=>e.ms),.99), maxMs: percentile(entries.map(e=>e.ms),1),
  decodedMB: +(entries.reduce((n,e)=>n+e.bytes,0)/2**20).toFixed(1),
  statuses: entries.reduce((acc,e)=>(acc[e.status]=(acc[e.status]||0)+1,acc),{}) });
async function hit(path, index, kind, phase) {
  const start = performance.now(); let status = 'network', bytes = 0, error;
  try {
    const r = await fetch(base+'/api'+path, { headers: { Authorization: `Bearer ${tokens[index]}` }, signal: AbortSignal.timeout(30000) });
    status = r.status;
    if (path === '/auth/me') {
      const body = await r.json();
      if(body.id !== users[index].id) throw new Error('Identity mismatch');
    } else {
      const reader=r.body.getReader();
      while(true) { const chunk=await reader.read(); if(chunk.done) break; bytes+=chunk.value.byteLength; }
    }
    if(status!==200) throw new Error('HTTP '+status);
  } catch(e) { error=e.name+': '+e.message; }
  const result={ path, kind, status, bytes, ms:Math.round(performance.now()-start), ...(error?{error}:{}) };
  appendFileSync(`${out}/requests.ndjson`, JSON.stringify({ time:new Date().toISOString(), phase, ...result })+'\n');
  return result;
}
async function phase(name, concurrency, seconds, mode) {
  console.log('START', JSON.stringify({name,concurrency,seconds,mode}));
  const begin=performance.now(), deadline=begin+seconds*1000, entries=[];
  let lastWindow=begin;
  const windows=[];
  const interval=setInterval(()=>{
    const now=performance.now();
    const slice=entries.filter(e=>e.finished>=lastWindow); lastWindow=now;
    const window={elapsedSeconds:Math.round((now-begin)/1000), ...stats(slice), light:stats(slice.filter(e=>e.kind==='light')), heavy:stats(slice.filter(e=>e.kind==='heavy'))};
    windows.push(window); console.log('WINDOW',JSON.stringify({phase:name,...window}));
    save();
  },30000);
  try {
    await Promise.all(Array.from({length:concurrency},async(_,i)=>{
      let step=0;
      if(mode==='mixed') await sleep((i*127)%1500);
      while(performance.now()<deadline) {
        const paths=mode==='heavy' ? [[primaryHeavy,'heavy']] : [
          ['/auth/me','light'],
          i%5===0 ? [heavyPaths[step%heavyPaths.length],'heavy'] : [[
            '/people/page?limit=25&page=1','/documents','/global-tasks?scope=mine','/operations/attention',
          ][step%4],'light'],
        ];
        const batch=await Promise.all(paths.map(async([path,kind])=>({...await hit(path,mode==='heavy'?i*5:i,kind,name),finished:performance.now()})));
        entries.push(...batch); step++;
        if(mode==='mixed') await sleep(2500+((i*137+step*271)%1000));
      }
    }));
  } finally { clearInterval(interval); }
  const duration=(performance.now()-begin)/1000;
  const all=stats(entries),light=stats(entries.filter(e=>e.kind==='light')),heavy=stats(entries.filter(e=>e.kind==='heavy'));
  const result={ name,mode,concurrency,requestedSeconds:seconds,durationSeconds:+duration.toFixed(1),
    ...all,requestsPerSecond:+(all.requests/duration).toFixed(2),light,heavy,
    passed:all.errorPercent<=1&&(light.p95Ms??0)<=3000&&(heavy.p95Ms??0)<=10000,
    endpoints:[...new Set(entries.map(e=>e.path))].map(path=>({path,...stats(entries.filter(e=>e.path===path))})),
    errorSamples:entries.filter(e=>e.error).slice(0,5), windows };
  report.phases.push(result); save(); console.log('RESULT',JSON.stringify(result));
  return result;
}
try {
  const health=await fetch(base+'/api/health'); if(health.status!==200) throw new Error('API unavailable');
  report.data={ people:await db.person.count(), usersBefore:await db.user.count(), documents:await db.document.count(),
    timesheetRecords:await db.timesheetRecord.count(),skudEvents:await db.skudEvent.count() };
  const months=await db.$queryRawUnsafe(`SELECT to_char(date, 'YYYY-MM') AS month, count(*)::int AS records FROM "TimesheetRecord" GROUP BY 1 ORDER BY 2 DESC LIMIT 3`);
  report.months=months; const month=months[0]?.month; if(!month) throw new Error('No actual timesheet data');
  const [year,mon]=month.split('-').map(Number);
  report.testMonth=month;
  report.monthSkudEvents=await db.skudEvent.count({where:{eventDate:{gte:new Date(`${month}-01T00:00:00Z`),lt:new Date(Date.UTC(year,mon,1))}}});
  const hash=await bcrypt.hash(password,10);
  await db.user.createMany({data:users.map(u=>({...u,password:hash}))});
  for(let start=0;start<users.length;start+=20) {
    const batch=await Promise.all(users.slice(start,start+20).map(async u=>{
      const r=await fetch(base+'/api/auth/login',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({email:u.login,password})});
      const body=await r.json(); if(r.status!==201||body.user.id!==u.id) throw new Error('Test login failed');
      return body.access_token;
    })); tokens.push(...batch);
  }
  if(process.platform==='win32') {
    const apiPid=Number(execFileSync('powershell',['-NoProfile','-Command', '(Get-NetTCPConnection -State Listen -LocalPort 3001 | Select-Object -First 1).OwningProcess'],{encoding:'utf8',windowsHide:true}).trim());
    report.apiPid=apiPid;
    monitor=spawn('powershell',['-NoProfile','-ExecutionPolicy','Bypass','-File',`${root}/scripts/monitor-load.ps1`,'-ApiProcessId',String(apiPid),'-OutputPath',`${out}/resources.ndjson`,'-StopPath',`${out}/monitor.stop`],{windowsHide:true,stdio:'ignore'});
  }
  heavyPaths=[`/timesheet/summary?year=${year}&month=${mon}`,`/timesheet/attendance-report?year=${year}&month=${mon}`,`/timesheet/breaks-report?year=${year}&month=${mon}`,`/operations/reviews?month=${month}`];
  for(const path of [...heavyPaths,'/documents?analytics=true','/operations/approval-metrics','/operations/advances?analytics=true']) {
    const samples=[]; for(let i=0;i<3;i++) samples.push(await hit(path,0,'heavy','baseline'));
    const result={path,...stats(samples)}; report.baselines.push(result); console.log('BASELINE',JSON.stringify(result));
    if(result.errors) throw new Error('Baseline report failed '+path);
  }
  primaryHeavy=process.env.LOAD_TEST_HEAVY_PATH || [...report.baselines].filter(b=>heavyPaths.includes(b.path)).sort((a,b)=>b.p95Ms-a.p95Ms)[0].path;
  report.primaryHeavy=primaryHeavy; save();
  if(editSeconds > 0) editTimer = setInterval(async () => {
    if(editing) return;
    editing = true;
    try {
      await db.user.update({ where: { id: users.at(-1).id }, data: { name: `Нагрузочная проверка — обновление ${++edits}` } });
    } catch(error) { editErrors.push(error.message); }
    finally { editing = false; }
  }, editSeconds * 1000);
  for(const c of [1,2,4,8,16,32]) {
    const result=await phase(`reports-${c}`,c,30,'heavy');
    if(!result.passed) break;
  }
  await sleep(5000);
  let lastGood=0;
  for(const c of [10,25,50,100,200,400].filter(c => c <= maxMixedUsers)) {
    const result=await phase(`mixed-${c}`,c,45,'mixed');
    if(!result.passed) break;
    lastGood=c;
  }
  const soakUsers=targetUsers || Math.max(1,Math.floor((lastGood||5)*.7));
  report.lastPassingMixedUsers=lastGood; report.soakUsers=soakUsers; save();
  await sleep(5000);
  const soak=await phase('soak-10-minutes',soakUsers,600,'mixed');
  report.soakPassed=soak.passed;
  const recovery=await hit('/auth/me',0,'light','recovery'); report.recovery=recovery;
  report.completed=true;
} catch(error) { report.fatalError=error.stack; process.exitCode=1; console.error(error); }
finally {
  clearInterval(editTimer);
  while(editing) await sleep(50);
  report.temporaryAccountEdits = { count: edits, errors: editErrors };
  writeFileSync(`${out}/monitor.stop`,'stop');
  if(monitor) { await Promise.race([new Promise(r=>monitor.once('exit',r)),sleep(6000)]); if(monitor.exitCode===null)monitor.kill(); }
  await db.user.deleteMany({where:{id:{in:users.map(u=>u.id)}}});
  report.cleanupRemaining=await db.user.count({where:{id:{in:users.map(u=>u.id)}}});
  await db.$disconnect();
  if(existsSync(`${out}/resources.ndjson`)) {
    const samples=readFileSync(`${out}/resources.ndjson`,'utf8').replace(/^\uFEFF/,'').trim().split(/\r?\n/).map(l=>JSON.parse(l.replace(/^\uFEFF/,'')));
    report.resources={samples:samples.length,minFreeMemoryMB:Math.min(...samples.map(s=>s.freeMemoryMB)),
      apiMaxWorkingSetMB:Math.max(...samples.flatMap(s=>s.processes.filter(p=>p.id===report.apiPid).map(p=>p.workingSetMB))),
      apiMaxCoreCpuPercent:Math.max(...samples.flatMap(s=>s.processes.filter(p=>p.id===report.apiPid).map(p=>p.cpuCorePercent)))};
  }
  report.finishedAt=new Date().toISOString(); save(); console.log('FINISHED',JSON.stringify({out,completed:report.completed,soakPassed:report.soakPassed,soakUsers:report.soakUsers,cleanupRemaining:report.cleanupRemaining}));
}
