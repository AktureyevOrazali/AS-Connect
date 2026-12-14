import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
const require=createRequire(new URL('../backend/package.json',import.meta.url));const {chromium}=require('playwright');
const base='http://localhost:5174';const login=await fetch(base+'/api/auth/login',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({email:'director@azia.local',password:'',demo:true})});assert.equal(login.status,201);const session=await login.json();
const browser=await chromium.launch({channel:'msedge',headless:true});
try {
const context=await browser.newContext();await context.addInitScript(t=>localStorage.setItem('token',t),session.access_token);
const page=await context.newPage();page.setDefaultTimeout(10000);const errors=[];page.on('pageerror',e=>errors.push(e.message));
const employee={id:'profile-test',name:'Абай Адильбеков',position:'Специалист',departmentId:'team',department:{id:'team',name:'Мекеме',organizationId:'org',organization:{id:'org',name:'ТОО Азия'}},portal:true,status:'active',iin:'000000000001',cardNumber:'000001',createdAt:'2026-08-17T00:00:00Z',dossier:{notes:'Рабочие примечания'}};
let requestedMonth;
await page.route('**/api/people/page?*',r=>r.fulfill({json:{items:[employee],total:1,page:1,limit:50}}));
await page.route('**/api/people/profile-test',r=>r.fulfill({json:employee}));
await page.route('**/api/operations/employees/profile-test',r=>r.fulfill({json:{person:employee,documents:[],vacations:[],advances:[],tasks:[]}}));
await page.route('**/api/timesheet/records?*',r=>r.fulfill({json:[]}));
await page.route('**/api/timesheet/attendance-report?*',r=>{requestedMonth=new URL(r.request().url()).searchParams.get('month');return r.fulfill({json:{days:Array.from({length:11},()=>({status:'review',flags:[],events:[],workedMin:null}))}});});
for(const width of [1440,390]) {
 await page.setViewportSize({width,height:900});await page.goto(base+'/people',{waitUntil:'networkidle'});
 await page.getByRole('button',{name:'Карточка сотрудника: Абай Адильбеков',exact:true}).click();const dialog=page.getByRole('dialog');
 await dialog.locator('.employee-summary-metrics strong').last().filter({hasText:'11'}).waitFor().catch(async e=>{console.log(await page.locator('body').innerText());console.log(errors);await page.screenshot({path:'outputs/employee-profile-debug.png'});throw e;});
 const bounds=await dialog.boundingBox();assert(bounds.x>=0 && bounds.x+bounds.width<=width+1);assert.equal(await dialog.evaluate(el=>el.scrollWidth>el.clientWidth+1),false);
 if(width===1440) {assert(bounds.height<650,JSON.stringify(bounds));assert.equal(await dialog.locator('.employee-summary-metrics').evaluate(el=>getComputedStyle(el).gridTemplateColumns.split(' ').length),4);}
 await dialog.getByRole('button',{name:'Документы 0',exact:true}).click();await dialog.getByText('Доступных документов нет',{exact:true}).waitFor();
 await dialog.getByRole('button',{name:'Документы 0',exact:true}).click();
 await Promise.all([page.waitForResponse(r=>r.url().includes('/timesheet/attendance-report') && new URL(r.url()).searchParams.get('month')==='10'),dialog.getByLabel('Период статистики').fill('2026-10')]);assert.equal(requestedMonth,'10');
 await dialog.getByRole('button',{name:'Выгрузить',exact:true}).click();await page.getByRole('menuitem',{name:'Excel (.xlsx)',exact:true}).waitFor();await page.keyboard.press('Escape');
 await page.screenshot({path:`outputs/employee-profile-${width}.png`,fullPage:true});
 await dialog.locator('summary').click();await dialog.getByLabel('Примечания о сотруднике').waitFor();
 await page.keyboard.press('Escape');await dialog.waitFor({state:'hidden'});
}
assert.deepEqual(errors,[]);console.log('PASS: compact employee profile desktop/mobile, metrics, month filtering, document switch, export menu, notes and closing; no data mutations');
}finally{await browser.close();}
