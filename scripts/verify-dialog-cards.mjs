import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
import {mkdirSync,writeFileSync} from 'node:fs';
const require=createRequire(new URL('../backend/package.json',import.meta.url));
const {chromium}=require('playwright');
const base='http://localhost:5174';
const res=await fetch(base+'/api/auth/login',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({email:'director@azia.local',password:'',demo:true})});assert.equal(res.status,201);
const session=await res.json();const browser=await chromium.launch({channel:'msedge',headless:true});
const results=[];mkdirSync('outputs/dialog-audit',{recursive:true});
try {
 const context=await browser.newContext();await context.addInitScript(token=>localStorage.setItem('token',token),session.access_token);
 const page=await context.newPage();page.setDefaultTimeout(10000);const errors=[];page.on('pageerror',e=>errors.push(e.message));
 // The audit only opens and closes forms, never submits mutations.
 await page.route('**/api/**',route=> ['GET','HEAD'].includes(route.request().method())?route.continue():route.abort());
 const cases=[['organizations','Добавить'],['departments','Добавить'],['catalog','Добавить'],['meetings','Создать протокол'],['vacations','Новый отпуск'],['tasks','Новая задача'],['hr','Создать изменение'],['reports','Фильтры'],['timesheet','Загрузить из СКУД'],['timesheet','Заполнить месяц','Действия'],['timesheet','Отметить приход','Действия'],['timesheet','Отметить уход','Действия'],['timesheet','Отметить перерыв','Действия']];
 for(const width of [1440,390]) {
  await page.setViewportSize({width,height:900});
  for(const [path,button,menu] of cases) {
   await page.goto(base+'/'+path,{waitUntil:'networkidle'});
   if(menu) await page.getByRole('button',{name:menu,exact:true}).click();
   const trigger=page.getByRole(menu?'menuitem':'button',{name:button,exact:true});
   if(!await trigger.count()) throw Error(path+': trigger absent; buttons: '+JSON.stringify(await page.getByRole('button').allTextContents()));
   await trigger.click();const dialog=page.getByRole('dialog').last();await dialog.waitFor();
   const bounds=await dialog.boundingBox();assert(bounds.x>=0 && bounds.x+bounds.width<=width+1,path+' viewport');
   assert.equal(await dialog.evaluate(el=>el.scrollWidth>el.clientWidth+1),false,path+' horizontal overflow');
   const footer=dialog.locator('.modal-foot');
   if(await footer.count()) {
    const labels=await footer.getByRole('button').allTextContents();assert(labels.some(t=>t.trim().length>2),path+' missing visible actions');
   }
   await page.screenshot({path:`outputs/dialog-audit/${path}-${button.replaceAll(/[^а-яa-z]/gi,'')}-${width}.png`,fullPage:true});
   results.push({path,width,height:Math.round(bounds.height),passed:true});
   await dialog.locator('.ui-dialog-head > button').click();
   await dialog.waitFor({state:'hidden'});
   if(menu) await page.getByRole('button',{name:menu,exact:true}).click();
   await trigger.click();await page.getByRole('dialog').last().waitFor();await page.keyboard.press('Escape');await page.getByRole('dialog').waitFor({state:'hidden'});
  }
 }
 assert.deepEqual(errors,[]);writeFileSync('outputs/dialog-audit/report.json',JSON.stringify(results,null,2));console.log(JSON.stringify(results));
}finally{await browser.close();}
