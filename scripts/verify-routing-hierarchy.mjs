import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { mkdirSync } from 'node:fs';
const require = createRequire(new URL('../backend/package.json', import.meta.url));
const { chromium } = require('playwright');
const base='http://localhost:5174';
async function login(role) {
 const response=await fetch(base+'/api/auth/login',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({email:role+'@azia.local',password:'',demo:true})});
 assert.equal(response.status,201, `demo login ${role}`);return response.json();
}
const director=await login('director'), admin=await login('admin');
const headers=s=>({Authorization:'Bearer '+s.access_token});
assert.equal((await fetch(base+'/api/users',{headers:headers(director)})).status,200);
assert.equal((await fetch(base+'/api/users',{headers:headers(admin)})).status,403);
const browser=await chromium.launch({channel:'msedge',headless:true});
try {
 const ctx=await browser.newContext({viewport:{width:1280,height:960}});
 await ctx.addInitScript(t=>localStorage.setItem('token',t),director.access_token);
 const page=await ctx.newPage();const errors=[];page.on('pageerror',e=>errors.push(e.message));
 const ids=['10000000-0000-4000-8000-000000000001','10000000-0000-4000-8000-000000000002','10000000-0000-4000-8000-000000000003'];
 const rule={id:'10000000-0000-4000-8000-000000000004',name:'Тестовый маршрут',documentType:'ADVANCE',departmentId:'team',approverIds:ids,stepDays:[3,3,3],minAmount:0,active:true};
 let saved;
 await page.route('**/api/operations/approval-rules',r=>r.request().method()==='POST'?(saved=r.request().postDataJSON(),r.fulfill({json:rule})):r.fulfill({json:[rule]}));
 await page.route('**/api/documents/approvers',r=>r.fulfill({json:ids.map((id,i)=>({id,name:['Руководитель отдела','Руководитель подразделения','Бухгалтер'][i],role:['MANAGER','BRANCH_DIRECTOR','ACCOUNTING'][i],person:{departmentId:i?'division':'team'}}))}));
 await page.route('**/api/departments',r=>r.fulfill({json:[{id:'team',name:'Тестовый отдел',parentId:'division'},{id:'division',name:'Тестовое подразделение'}]}));
 await page.goto(base+'/approval-routes',{waitUntil:'networkidle'});
 await page.getByRole('button',{name:'Редактировать',exact:true}).click();
 await page.getByLabel('Название',{exact:true}).fill('Обновлённый маршрут');
 await page.getByRole('button',{name:'Сохранить изменения',exact:true}).click();
 await page.getByRole('heading',{name:'Новый маршрут',exact:true}).waitFor();
 assert.equal(saved.id,rule.id);assert.equal(saved.approverIds.length,3);assert.equal(saved.name,'Обновлённый маршрут');
 mkdirSync('outputs',{recursive:true});await page.screenshot({path:'outputs/approval-routes.png',fullPage:true});
 assert.deepEqual(errors,[]);

 const employeeSession=await login('employee');
 const employeeUser=await (await fetch(base+'/api/auth/me',{headers:headers(employeeSession)})).json();
 const employeeContext=await browser.newContext({viewport:{width:1280,height:960}});
 await employeeContext.addInitScript(t=>localStorage.setItem('token',t),employeeSession.access_token);
 const employeePage=await employeeContext.newPage();employeePage.on('pageerror',e=>errors.push(e.message));
 const fixture={id:'qa-routing-document',type:'LETTER',subject:'Проверка подписи автора',comment:'Тест',status:'На подпись автора',stage:1,rejected:false,authorId:employeeUser.id,author:{id:employeeUser.id,name:'Автор',role:'NONE'},personId:employeeUser.personId,person:{id:employeeUser.personId,name:'Автор'},departmentId:'team',department:{id:'team',name:'Тестовый отдел'},approverId:employeeUser.id,approvalAccess:{canAct:true},createdAt:new Date().toISOString(),updatedAt:new Date().toISOString(),signatures:[],data:{},lines:[],attachments:[],signing:{hash:'hash'},approvalSteps:[employeeUser.id,...ids].map((id,i)=>({id:'step'+i,userId:id,position:i+1,state:'pending',user:{name:['Автор','Руководитель отдела','Руководитель подразделения','Бухгалтер'][i],role:['NONE','MANAGER','BRANCH_DIRECTOR','ACCOUNTING'][i]}}))};
 await employeePage.route('**/api/documents',r=>r.fulfill({json:[fixture]}));
 await employeePage.route('**/api/documents/qa-routing-document/signing',r=>r.fulfill({json:{content:Buffer.from(JSON.stringify({author:'Автор',subject:fixture.subject})).toString('base64'),hash:'hash',fileName:'test.json',verificationConfigured:true}}));
 await employeePage.goto(base+'/service-docs?scope=mine&document=qa-routing-document',{waitUntil:'networkidle'});
 await employeePage.getByRole('button',{name:'Альтернатива: NCALayer',exact:true}).waitFor();
 assert.match(await employeePage.getByRole('region',{name:'Ход согласования'}).innerText(),/этап 1 из 4/);
 assert.equal(await employeePage.getByRole('button',{name:'Отклонить',exact:true}).count(),0);
 await employeePage.screenshot({path:'outputs/author-signature.png',fullPage:true});
 assert.deepEqual(errors,[]);
 console.log('PASS: director-only users API, admin denied, route editor saves existing rule, author signing controls, no browser errors');
} finally {await browser.close();}
