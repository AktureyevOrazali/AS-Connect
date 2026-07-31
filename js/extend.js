// Расширение v7: новости, глобальные задачи, HR-процесс и подробные командировки

window.addEventListener('error',function(e){const box=document.getElementById('loginError');if(box)box.textContent='Ошибка запуска: '+e.message;});
/* Erweiterung v7: новости, глобальные задачи, HR-процесс и подробные командировки */
ROLE.HR='HR';
workflows.trips=['Создано','Подписано директором филиала','Согласовано заместителем директора','Подписано директором','Передано в бухгалтерию','Исполнено'];
workflows.hrChanges=['Создано','Утверждено директором филиала','Согласовано заместителем директора','Подписано директором','Принято HR','Передано в бухгалтерию','Исполнено бухгалтерией'];
const LEAVE_STATUS_MAP={'Ежегодный трудовой отпуск':'vacation','Отпуск без содержания':'vacation','Больничный':'sick','Отгул':'absent'};

// Defaults for older localStorage objects missing fields introduced in v7
(function(){const clone=v=>JSON.parse(JSON.stringify(v));for(const key in initial){if(Array.isArray(initial[key])){if(!Array.isArray(state[key]))state[key]=clone(initial[key]);}else if(initial[key]&&typeof initial[key]==='object'){if(!state[key]||typeof state[key]!=='object'||Array.isArray(state[key]))state[key]=clone(initial[key]);}}})();

if(!state.people.some(x=>x.role===ROLE.HR)){
 state.people.push({id:'PHR',name:'Алия HR',iin:'860606300006',branch:'Центральный офис',org:'O1',position:'HR-менеджер',role:ROLE.HR,password:'hr2026',portal:true});
}
if(!Array.isArray(state.news))state.news=[
 {id:'N1',title:'Семинар по изменениям законодательства',date:'2026-08-13',type:'Мероприятие',text:'Офлайн-семинар для клиентов и сотрудников по налоговому, трудовому законодательству и государственным закупкам.'},
 {id:'N2',title:'Обновление внутреннего портала',date:'2026-07-25',type:'Объявление',text:'Запуск нового порядка согласования служебных документов и разграничения доступа по филиалам.'},
 {id:'N3',title:'Совещание руководителей филиалов',date:'2026-07-28',type:'Мероприятие',text:'Обсуждение результатов месяца, дебиторской задолженности и приоритетов на август.'}
];
if(!Array.isArray(state.globalTasks))state.globalTasks=[
 {id:'G1',title:'Закрыть полугодовую отчетность',due:'2026-07-31',priority:'Высокий',owners:'Все филиалы и бухгалтерия',text:'Проверить базы, остатки, формы и устранить замечания.',status:'В работе'},
 {id:'G2',title:'Актуализировать справочник сотрудников',due:'2026-08-05',priority:'Средний',owners:'Менеджеры филиалов и HR',text:'Проверить филиал, должность, логин, роль и доступ каждого сотрудника.',status:'В работе'},
 {id:'G3',title:'Подготовить интеграционный план',due:'2026-08-15',priority:'Высокий',owners:'Заместитель директора и ИТ',text:'Определить очередность интеграций портала с 1С и мобильным приложением.',status:'Запланировано'}
];
if(!Array.isArray(state.hrChanges))state.hrChanges=[
 {id:'H1',number:'HR-2026-0012',date:'2026-07-20',person:'P3',branch:'Жамбыл',oldSalary:280000,oldBonus:60000,newSalary:320000,newBonus:80000,effective:'2026-08-01',reason:'Расширение зоны ответственности',stage:1,rejected:false,signatures:[{role:'Менеджер филиала',user:'Ербола',date:'20.07.2026',action:'Создано'},{role:'Директор филиала',user:'Директор филиала Жамбыл',date:'20.07.2026',action:'Утверждено'}]},
 {id:'H2',number:'HR-2026-0011',date:'2026-07-18',person:'P12',branch:'Шымкент',oldSalary:250000,oldBonus:50000,newSalary:280000,newBonus:70000,effective:'2026-08-01',reason:'Повышение квалификации и изменение обязанностей',stage:0,rejected:false,signatures:[{role:'Менеджер филиала',user:'Ахпаян',date:'18.07.2026',action:'Создано'}]}
];
state.trips.forEach((t,i)=>{
 if(!t.destination)t.destination=i===0?'Атырау, офис филиала':i===1?'Алматы, головная встреча':'Туркестан, клиентская площадка';
 if(!t.comment)t.comment='Рабочая командировка согласно плану филиала.';
 if(!Array.isArray(t.signatures))t.signatures=[];
 if(t.costs&&!Array.isArray(t.people)&&Object.keys(t.costs).some(k=>!t.people.includes(k))){
  // старая модель: costs {catId:amount} → новая {personId:{catId:amount}}
  let oldCosts=t.costs,firstPerson=t.people[0]||'P0';t.costs={};if(firstPerson)t.costs[firstPerson]=oldCosts;
 }
 if(!t.costs)t.costs={};
});
if(!Array.isArray(state.meetings))state.meetings=[
 {id:'M1',number:'ПС-2026-0001',date:'2026-07-20',branch:'Центральный офис',place:'Конференц-зал',subject:'Итоги работы за месяц',chair:'P0',secretary:'PHR',participants:['P0','P8','PHR'],agenda:[{title:'Обсуждение плана продаж',decision:'Утвердить план на август',responsible:'P8',deadline:'2026-07-25'},{title:'Вопросы по кадрам',decision:'Провести обучение',responsible:'PHR',deadline:'2026-07-30'}],status:'Утвержден',createdAt:'20.07.2026 10:00'}
];
if(!Array.isArray(state.departments))state.departments=[{id:'D1',name:'Отдел продаж',branch:'B1',org:'O2'},{id:'D2',name:'Бухгалтерия',branch:'B0',org:'O1'},{id:'D3',name:'Юридический отдел',branch:'B0',org:'O1'}];
if(!Array.isArray(state.qualifications))state.qualifications=[
 {id:'Q1',personId:'P1',totalExp:8,companyExp:3,birthDate:'1990-04-12',birthPlace:'Алматы, Казахстан',citizenship:'Казахстан',marital:'Замужем',address:'Алматы, пр. Назарбаева 10',phone:'+7 701 123 45 67',email:'aidana@example.kz',about:'Финансовый специалист с опытом работы в казахстанских банках.',skills:'1С, бухгалтерский учёт, кадровый учёт, Excel',notes:'Награждена благодарностью за закрытие года без ошибок.',languages:[{id:'L1',language:'Казахский',level:'Свободно'},{id:'L2',language:'Русский',level:'Свободно'},{id:'L3',language:'Английский',level:'Разговорный'}],workExperience:[{id:'W1',company:'Народный банк',position:'Главный бухгалтер',start:'2016-01-15',end:'2020-03-30',description:'Ведение бухгалтерии филиала.'},{id:'W2',company:'Каспи банк',position:'Бухгалтер',start:'2020-04-10',end:'2023-06-01',description:'Работа с юрлицами.'}],education:[{id:'E1',level:'Высшее',institution:'КазЭУ имени Рымбаева',specialty:'Финансы и кредит',degree:'Бакалавр',year:'2015'}],certificates:[{id:'C1',name:'1С:Бухгалтерия 8.3',type:'Профессиональный',issuer:'1С',issueDate:'2022-03-10',expiryDate:'2027-03-10'}]},
 {id:'Q2',personId:'P3',totalExp:5,companyExp:2,birthDate:'1995-09-21',birthPlace:'Шымкент, Казахстан',citizenship:'Казахстан',marital:'Не женат / не замужем',address:'Шымкент, ул. Тауке хана 5',phone:'+7 702 987 65 43',email:'marat@example.kz',about:'Специалист по продажам с опытом развития региональных клиентов.',skills:'Переговоры, B2B продажи, CRM, ведение отчётности',notes:'',languages:[{id:'L4',language:'Казахский',level:'Свободно'},{id:'L5',language:'Русский',level:'Свободно'}],workExperience:[{id:'W3',company:'ТОО Азия-Логистик',position:'Менеджер по продажам',start:'2019-02-01',end:'2023-08-15',description:'Работа с корпоративными клиентами.'}],education:[{id:'E2',level:'Высшее',institution:'КБТУ',specialty:'Менеджмент',degree:'Магистр',year:'2019'}],certificates:[{id:'C2',name:'Профессиональный менеджмент',type:'Управленческий',issuer:'HR клуб',issueDate:'2021-06-15',expiryDate:'2026-07-30'}]}
];
state.people.forEach(p=>{if(!p.department)p.department='';if(p.cardNumber===undefined)p.cardNumber='';});
if(Array.isArray(state.qualifications)){
 state.qualifications.forEach(q=>{
  let p=state.people.find(x=>x.id===q.personId);
  if(p){
   p.dossier=Object.assign({},q);delete p.dossier.id;delete p.dossier.personId;
  }else{
   let branchName='Центральный офис';
   let org=state.branches.find(b=>b.name===branchName)?.org||'O1';
   let newPerson={id:q.personId||'P'+Date.now()+Math.random().toString(36).slice(2,6),name:'—',iin:'',branch:branchName,org,position:'',department:'',role:'Без доступа',password:'',portal:false,cardNumber:'',dossier:Object.assign({},q)};
   delete newPerson.dossier.id;delete newPerson.dossier.personId;
   state.people.push(newPerson);
  }
 });
 delete state.qualifications;
 save();
}

if(!Array.isArray(state.qualificationStages))state.qualificationStages=[
 {id:'S1',title:'1С:Профессионал',subtitle:'Базовый уровень',level:1,icon:'🏅',color:'#3b82f6'},
 {id:'S2',title:'Этап 2',subtitle:'Практические навыки',level:2,icon:'📘',color:'#8b5cf6'},
 {id:'S3',title:'Этап 3',subtitle:'Проектная работа',level:3,icon:'📗',color:'#10b981'},
 {id:'S4',title:'Этап 4',subtitle:'Углублённая подготовка',level:4,icon:'📙',color:'#f59e0b'},
 {id:'S5',title:'1С:Специалист',subtitle:'Экспертный уровень',level:5,icon:'🎓',color:'#ef4444'}
];
save();

const baseRolePages=rolePages;
rolePages=function(){
 let p=['dashboard','serviceDocs','letters','advances','leaves','trips','vacations','people','reports','meetings','hr','timesheet','about'];
 if([ROLE.DIRECTOR,ROLE.DEPUTY,ROLE.ACCOUNTING,ROLE.HR].includes(user.role))p.push('catalog','audit','organizations','departments');
 if([ROLE.DIRECTOR,ROLE.DEPUTY,ROLE.BRANCH_DIRECTOR,ROLE.MANAGER,ROLE.HR].includes(user.role))p.push('branches','departments');
 return p;
};
const baseFillCommon=fillCommon;
fillCommon=function(){
 baseFillCommon();
 let b=branchOptions(),p=peopleOptions(),o=orgOptions();
 options('hrBranchFilter',b,'Все филиалы');options('hrStatusFilter',workflows.hrChanges.map(x=>({value:x,label:x})),'Все статусы');
 options('hrBranchInput',b);options('hrPersonInput',p);options('tripBranchInput',b);options('tripBranchFilter',b,'Все филиалы');
 options('tripStatusFilter',workflows.trips.map(x=>({value:x,label:x})),'Все статусы');
 if(!allScope()){['hrBranchFilter','tripBranchFilter'].forEach(id=>{if($(id)){$(id).value=user.branch;$(id).disabled=true}})}
 renderTripFormChoices();
 options('peopleSkudBranch',b);
 if($('peopleSkudBranch') && state.branches.length) $('peopleSkudBranch').value = b[0]?.value || state.branches[0].name;
};
const baseApplyPermissions=applyPermissions;
applyPermissions=function(){
 baseApplyPermissions();
 document.querySelectorAll('.hr-create').forEach(x=>x.classList.toggle('hidden',![ROLE.DIRECTOR,ROLE.DEPUTY,ROLE.BRANCH_DIRECTOR,ROLE.MANAGER,ROLE.HR].includes(user.role)));
 document.querySelectorAll('.director-or-hr-only').forEach(x=>x.classList.toggle('hidden',![ROLE.DIRECTOR,ROLE.HR].includes(user.role)));
};
const baseCanAdvance=canAdvance;
canAdvance=function(type,x){
 if(type==='hrChanges'){
  if(x.rejected)return false;
  if(user.role===ROLE.BRANCH_DIRECTOR)return inScope(x.branch)&&x.stage===0;
  if(user.role===ROLE.DEPUTY)return x.stage===1;
  if(user.role===ROLE.DIRECTOR)return !done(status(type,x));
  if(user.role===ROLE.HR)return x.stage===3||x.stage===4;
  if(user.role===ROLE.ACCOUNTING)return x.stage===5;
  return false;
 }
 return baseCanAdvance(type,x);
};
const baseCanReject=canReject;
canReject=function(type,x){
 if(type==='hrChanges'&&user.role===ROLE.HR&&x.stage===3)return true;
 return baseCanReject(type,x);
};
const baseActions=actions;
actions=function(type,x){
 if(type==='hrChanges'){
  let h=`<button class="btn btn-light btn-sm" onclick="viewDoc('hrChanges','${x.id}')">Посмотреть</button>`;
  if(canEditDoc('hrChanges',x))h+=` <button class="btn btn-light btn-sm" onclick="editDoc('hrChanges','${x.id}')">Изменить</button>`;
  if(canReject(type,x))h+=` <button class="btn btn-danger btn-sm" onclick="rejectDoc('hrChanges','${x.id}')">Отклонить</button>`;
  if(canDelete(type,x))h+=` <button class="btn btn-danger btn-sm" onclick="deleteDoc('hrChanges','${x.id}')">Удалить</button>`;
  if(canAdvance(type,x))h+=` <button class="btn btn-primary btn-sm" onclick="advanceDoc('hrChanges','${x.id}')">${user.role===ROLE.HR&&x.stage===4?'Отправить в бухгалтерию':'Подписать / далее'}</button>`;
  return h;
 }
 return baseActions(type,x);
};

function renderNewsTasks(){
 $('newsFeed').innerHTML=state.news.slice().sort((a,b)=>a.date.localeCompare(b.date)).map(n=>{let d=new Date(n.date+'T00:00:00'),mon=d.toLocaleString('ru-RU',{month:'short'}).replace('.','');return`<div class="news-item"><div class="news-date"><div><b>${String(d.getDate()).padStart(2,'0')}</b><br><span>${mon}</span></div></div><div><h4>${n.title}</h4><p>${n.text}</p><div class="task-meta"><span class="status status-blue">${n.type}</span><span class="status status-yellow">${dateRu(n.date)}</span></div></div></div>`}).join('');
 $('globalTasks').innerHTML=state.globalTasks.map(t=>`<div class="task-item"><div class="task-top"><div><h4>${t.title}</h4><p>${t.text}</p></div><span class="status ${t.priority==='Высокий'?'status-red':t.priority==='Средний'?'status-yellow':'status-blue'}">${t.priority}</span></div><div class="task-meta"><span class="status status-blue">Срок: ${dateRu(t.due)}</span><span class="status status-green">${t.owners}</span><span class="status status-yellow">${t.status}</span></div></div>`).join('');
}
function salaryTotal(s,b){return Number(s||0)+Number(b||0)}
function renderHr(){
 let q=$('hrSearch').value.toLowerCase(),b=$('hrBranchFilter').value,s=$('hrStatusFilter').value;
 let rows=visible(state.hrChanges).filter(x=>(!q||`${x.number} ${person(x.person).name} ${x.reason}`.toLowerCase().includes(q))&&(!b||x.branch===b)&&(!s||status('hrChanges',x)===s));
 $('hrTable').innerHTML=rows.map(x=>{let oldT=salaryTotal(x.oldSalary,x.oldBonus),newT=salaryTotal(x.newSalary,x.newBonus),delta=newT-oldT;return`<tr><td class="link" onclick="viewDoc('hrChanges','${x.id}')">${x.number}</td><td>${person(x.person).name}</td><td>${x.branch}</td><td>${money(oldT)}</td><td>${money(newT)}</td><td class="${delta>=0?'delta-positive':'delta-negative'}"><b>${delta>=0?'+':''}${money(delta)}</b></td><td>${dateRu(x.effective)}</td><td><span class="status ${statusClass(status('hrChanges',x))}">${status('hrChanges',x)}</span></td><td>${actions('hrChanges',x)}</td></tr>`}).join('')||'<tr><td colspan="9" class="empty">Нет HR-заявок</td></tr>';
 $('hrTotal').textContent=rows.length;$('hrWork').textContent=rows.filter(x=>x.stage<3&&!x.rejected).length;$('hrAtHr').textContent=rows.filter(x=>x.stage===3||x.stage===4).length;$('hrDone').textContent=rows.filter(x=>x.stage===6).length;$('hrBadge').textContent=visible(state.hrChanges).filter(x=>x.stage<workflows.hrChanges.length-1&&!x.rejected).length;
 const lv=visible(state.leaves);
 if($('hrLeavesTotal'))$('hrLeavesTotal').textContent=lv.length;
 if($('hrLeavesWork'))$('hrLeavesWork').textContent=lv.filter(x=>!x.rejected&&x.stage<workflows.leaves.length-1).length;
 if($('hrLeavesApproved'))$('hrLeavesApproved').textContent=lv.filter(x=>!x.rejected&&x.stage===workflows.leaves.length-1).length;
 if($('hrLeavesRejected'))$('hrLeavesRejected').textContent=lv.filter(x=>x.rejected).length;
 if($('leavesBadge'))$('leavesBadge').textContent=lv.filter(x=>!x.rejected&&x.stage<workflows.leaves.length-1).length;
}
function routeDefinition(type){
 if(type==='hrChanges')return[
  ['Менеджер филиала','Создание заявки'],['Директор филиала','Утверждение филиалом'],['Заместитель директора','Центральное согласование'],['Директор','Финальная подпись'],['HR','Проверка кадровых условий'],['HR','Передача в бухгалтерию'],['Бухгалтерия','Исполнение изменения']
 ];
 return[
  ['Менеджер филиала','Создание командировочного'],['Директор филиала','Подпись филиала'],['Заместитель директора','Центральное согласование'],['Директор','Финальная подпись'],['Бухгалтерия','Принятие к исполнению'],['Бухгалтерия','Исполнение']
 ];
}
function defaultSigner(role,branch){
 if(role==='Заместитель директора')return'Ергиш Берик';
 if(role==='Директор')return'Багдулат';
 if(role==='HR')return'Алия HR';
 if(role==='Бухгалтерия')return'Гульмира Тлеужанова';
 if(role==='Менеджер филиала'){let p=state.people.find(x=>x.branch===branch&&x.role===ROLE.MANAGER);return p?.name||'Менеджер филиала'}
 if(role==='Директор филиала'){let p=state.people.find(x=>x.branch===branch&&x.role===ROLE.BRANCH_DIRECTOR);return p?.name||'Директор филиала'}
 return role;
}
function renderApprovalRoute(type,x){
 let def=routeDefinition(type),trail=x.signatures||[];
 return`<div class="approval-route">${def.map((r,i)=>{let sig=trail.find(s=>s.role===r[0]&&(r[0]!=='HR'||trail.indexOf(s)===i-3))||trail[i];let completed=i<=x.stage;let current=i===x.stage+1;let signer=sig?.user||(completed?defaultSigner(r[0],x.branch):'Ожидает');let date=sig?.date||'';return`<div class="route-step ${completed?'done':''} ${current?'current':''}"><div class="route-num">${completed?'✓':i+1}</div><div><b>${r[0]}</b><p>${r[1]}</p></div><div class="route-sign">${signer}<br>${date}</div></div>`}).join('')}</div>`;
}
const tripCatOrder=['C1','C3','C2','C4','C5','C6'];
let selectedTripPeople=[],editTripId=null,editHrId=null;
function renderTripFormChoices(){
 if(!$('tripEmployeesBody')||!user)return;
 renderTripEmployeesTable();
}
function openTripPeopleModal(){
 if(!canCreate())return toast('Нет права добавлять сотрудников');
 let opts=state.departments.map(d=>({value:d.id,label:d.name}));
 $('tripPeopleDepartmentFilter').innerHTML='<option value="">Все подразделения</option>'+opts.map(o=>`<option value="${o.value}">${o.label}</option>`).join('');
 renderTripPeopleChecks();
 openModal('tripPeopleModal');
}
function renderTripPeopleChecks(){
 let dept=$('tripPeopleDepartmentFilter').value,q=$('tripPeopleSearch').value.trim().toLowerCase();
 let available=state.people.filter(p=>!selectedTripPeople.includes(p.id)&&(!dept||p.department===dept)&&(!q||`${p.name} ${p.position||''}`.toLowerCase().includes(q)));
 $('tripPeopleChecks').innerHTML=available.length?available.map(p=>{
  let deptName=state.departments.find(d=>d.id===p.department)?.name||'—';
  return `<label class="check-item"><input type="checkbox" value="${p.id}" data-trip-select><div><b>${p.name}</b><span>${p.branch} · ${p.position||'—'} · ${deptName}</span></div></label>`
 }).join(''):'<div class="empty">Нет доступных сотрудников</div>';
}
function addSelectedTripPeople(){
 let checked=[...document.querySelectorAll('#tripPeopleChecks input[data-trip-select]:checked')].map(x=>x.value);
 if(!checked.length)return toast('Выберите сотрудников');
 selectedTripPeople.push(...checked);
 renderTripEmployeesTable();
 closeModal('tripPeopleModal');
}
function addTripPerson(){openTripPeopleModal();}
function renderTripEmployeesTable(){
 let tbody=$('tripEmployeesBody');
 if(!tbody)return;
 let existing={};
 document.querySelectorAll('#tripEmployeesBody input[data-trip-cat]').forEach(i=>{existing[i.dataset.person+'|'+i.dataset.tripCat]=Number(i.value||0);});
 if(!selectedTripPeople.length){tbody.innerHTML='<tr><td colspan="10" class="empty-state">Добавьте сотрудников</td></tr>';recalcTripTotals();return}
 tbody.innerHTML=selectedTripPeople.map(pid=>{
  let p=person(pid),avatar=p.name.split(/\s+/).map(x=>x[0]).join('').slice(0,2).toUpperCase();
  return `<tr data-person="${pid}"><td><div class="employee-info"><div class="employee-avatar">${avatar}</div><div><b>${p.name}</b><small>${p.branch}</small></div></div></td><td><small>${p.position||'—'}</small></td>${tripCatOrder.map(catId=>{let val=existing[pid+'|'+catId]||0;return `<td class="amount"><input type="number" min="0" value="${val}" data-trip-cat="${catId}" data-person="${pid}"></td>`}).join('')}<td class="amount"><b class="row-total">0</b></td><td><button type="button" class="btn btn-danger btn-sm" onclick="removeTripPerson('${pid}')">✕</button></td></tr>`
 }).join('');
 document.querySelectorAll('#tripEmployeesBody input[data-trip-cat]').forEach(i=>i.addEventListener('input',recalcTripTotals));
 recalcTripTotals();
}
function removeTripPerson(pid){
 selectedTripPeople=selectedTripPeople.filter(x=>x!==pid);
 renderTripEmployeesTable();
}
function recalcTripTotals(){
 let colTotals={};tripCatOrder.forEach(c=>colTotals[c]=0);
 selectedTripPeople.forEach(pid=>{
  let rowTotal=0;
  document.querySelectorAll(`#tripEmployeesBody input[data-person="${pid}"]`).forEach(i=>{let v=Number(i.value||0),cat=i.dataset.tripCat;rowTotal+=v;colTotals[cat]+=v;});
  let rowEl=document.querySelector(`#tripEmployeesBody tr[data-person="${pid}"] .row-total`);if(rowEl)rowEl.textContent=money(rowTotal);
 });
 let grandTotal=0;let ids=['tripTotalDaily','tripTotalStay','tripTotalTransport','tripTotalTaxi','tripTotalFuel','tripTotalOffice'];
 tripCatOrder.forEach((cat,idx)=>{let el=$(ids[idx]);if(el){el.textContent=money(colTotals[cat]);grandTotal+=colTotals[cat]}});
 if($('tripTotalAll'))$('tripTotalAll').textContent=money(grandTotal);
}
function resetTripModal(){
 selectedTripPeople=[];$('tripDestinationInput').value='';$('tripPurposeInput').value='';$('tripCommentInput').value='';$('tripStartInput').value='2026-07-22';$('tripEndInput').value='2026-07-24';renderTripFormChoices();
}
function saveTrip(){
 let b=$('tripBranchInput').value,destination=$('tripDestinationInput').value.trim(),purpose=$('tripPurposeInput').value.trim();
 if(!b||!destination||!purpose)return toast('Заполните филиал, место и цель');
 if(!selectedTripPeople.length)return toast('Добавьте хотя бы одного сотрудника');
 let costs={};
 selectedTripPeople.forEach(pid=>{costs[pid]={};document.querySelectorAll(`#tripEmployeesBody input[data-person="${pid}"]`).forEach(i=>{let v=Number(i.value||0);if(v>0)costs[pid][i.dataset.tripCat]=v;})});
 if(editTripId){
  let x=state.trips.find(v=>v.id===editTripId);
  Object.assign(x,{branch:b,destination,title:purpose,start:$('tripStartInput').value,end:$('tripEndInput').value,people:selectedTripPeople.slice(),costs,comment:$('tripCommentInput').value,stage:0,rejected:false,signatures:[{role:user.role,user:user.name,date:new Date().toLocaleDateString('ru-RU'),action:'Создано'}]});
  log('Командировка',x.number,'Изменено и отправлено повторно',b);save();closeModal('tripModal');resetTripModal();renderAll();showPage('trips');toast('Командировка изменена')
 }else{
  let n=`КМ-2026-${String(state.trips.length+19).padStart(4,'0')}`;
  state.trips.unshift({id:'T'+Date.now(),number:n,date:'2026-07-20',branch:b,destination,title:purpose,start:$('tripStartInput').value,end:$('tripEndInput').value,people:selectedTripPeople.slice(),costs,comment:$('tripCommentInput').value,stage:0,signatures:[{role:user.role,user:user.name,date:new Date().toLocaleDateString('ru-RU'),action:'Создано'}]});
  log('Командировка',n,'Создано командировочное',b);save();closeModal('tripModal');resetTripModal();renderAll();showPage('trips');toast('Командировка создана')
 }
}
function editTrip(id){
 let x=state.trips.find(v=>v.id===id);editTripId=id;
 $('tripModal').querySelector('h3').textContent=`Изменение ${x.number}`;
 $('createTripBtn').textContent='Сохранить и отправить заново';
 $('tripBranchInput').value=x.branch;
 $('tripDestinationInput').value=x.destination;
 $('tripPurposeInput').value=x.title;
 $('tripStartInput').value=x.start;
 $('tripEndInput').value=x.end;
 $('tripCommentInput').value=x.comment||'';
 selectedTripPeople=x.people.slice();
 let existing={};
 Object.entries(x.costs||{}).forEach(([pid,cats])=>{Object.entries(cats).forEach(([cid,v])=>{existing[pid+'|'+cid]=Number(v);});});
 renderTripEmployeesTable();
 selectedTripPeople.forEach(pid=>{tripCatOrder.forEach(catId=>{let input=document.querySelector(`#tripEmployeesBody input[data-person="${pid}"][data-trip-cat="${catId}"]`);if(input)input.value=existing[pid+'|'+catId]||0;});});
 recalcTripTotals();
 openModal('tripModal');
}
function saveTripDraft(){saveTrip()}
const oldRenderTrips=renderTrips;
renderTrips=function(){
 let q=($('tripSearch')?.value||'').toLowerCase(),b=$('tripBranchFilter')?.value||'',s=$('tripStatusFilter')?.value||'';
 let rows=visible(state.trips).filter(x=>(!q||`${x.number} ${x.title} ${x.destination}`.toLowerCase().includes(q))&&(!b||x.branch===b)&&(!s||status('trips',x)===s));
 $('tripsTable').innerHTML=rows.map(x=>`<tr><td class="link" onclick="viewDoc('trips','${x.id}')">${x.number}</td><td>${x.branch}</td><td>${x.destination}</td><td>${x.title}</td><td>${dateRu(x.start)}–${dateRu(x.end)}</td><td>${x.people.length}</td><td>${money(tripTotal(x))}</td><td><span class="status ${statusClass(status('trips',x))}">${status('trips',x)}</span></td><td>${actions('trips',x)}</td></tr>`).join('')||'<tr><td colspan="9" class="empty">Нет командировочных документов</td></tr>';
};
const oldRenderDashboard=renderDashboard;
renderDashboard=function(){
 oldRenderDashboard();
 renderNewsTasks();
 let hr=visible(state.hrChanges).filter(x=>x.stage<workflows.hrChanges.length-1&&!x.rejected).slice(0,3);
 if(hr.length)$('dashboardDocs').innerHTML+=hr.map(x=>`<tr><td class="link" onclick="viewDoc('hrChanges','${x.id}')">${x.number}</td><td>${x.branch}</td><td>HR / оплата труда</td><td>${money(salaryTotal(x.newSalary,x.newBonus))}</td><td><span class="status ${statusClass(status('hrChanges',x))}">${status('hrChanges',x)}</span></td><td>${actions('hrChanges',x)}</td></tr>`).join('');
};
const oldRenderHub=renderHub;
renderHub=function(){
 oldRenderHub();
 if($('hubLeaves'))$('hubLeaves').textContent=visible(state.leaves).length;
 if($('hubLeavesWork'))$('hubLeavesWork').textContent=visible(state.leaves).filter(x=>!done(status('leaves',x))).length;
};
const oldRenderAll=renderAll;
renderAll=function(){oldRenderAll();renderNewsTasks();renderHr();};
const oldAdvanceDoc=advanceDoc;
advanceDoc=function(type,id){
 if(type!=='hrChanges'&&type!=='trips'&&type!=='leaves')return oldAdvanceDoc(type,id);
 let x=state[type].find(v=>v.id===id);if(!canAdvance(type,x))return toast('Действие недоступно для вашей роли');
 x.stage++;x.signatures=x.signatures||[];x.signatures.push({role:user.role,user:user.name,date:new Date().toLocaleDateString('ru-RU'),action:status(type,x)});
 log(type==='hrChanges'?'HR: изменение оплаты':type==='leaves'?'Заявление':'Командировка',x.number,`Статус: ${status(type,x)}`,x.branch);
 if(type==='leaves'||type==='trips') syncTimesheetFromDoc(type,id);
 save();renderAll();toast(status(type,x));
};
const oldRejectDoc=rejectDoc;
rejectDoc=function(type,id){
 if(type!=='hrChanges'&&type!=='trips'&&type!=='leaves')return oldRejectDoc(type,id);
 let x=state[type].find(v=>v.id===id),r=prompt('Причина отклонения:');if(!r)return;
 x.rejected=true;x.reason=r;
 if(type==='leaves'||type==='trips') syncTimesheetFromDoc(type,id);
 log(type==='hrChanges'?'HR: изменение оплаты':type==='leaves'?'Заявление':'Командировка',x.number,`Отклонено: ${r}`,x.branch);save();renderAll();
};
const oldViewDoc=viewDoc;
viewDoc=function(type,id){
 if(type!=='trips'&&type!=='hrChanges')return oldViewDoc(type,id);
 let x=state[type].find(v=>v.id===id);
 if(type==='trips'){
  let expenseRows=Object.entries(x.costs||{}).flatMap(([pid,cats])=>Object.entries(cats).filter(([,v])=>Number(v)>0).map(([cid,v])=>`<tr><td>${person(pid).name}</td><td>${cat(cid).name}</td><td>${cat(cid).group||'—'}</td><td class="amount">${money(v)}</td></tr>`)).join('');
  $('viewTitle').textContent=`Командировочное ${x.number}`;
  $('viewBody').innerHTML=`<div class="detail-grid"><div class="detail"><span>Филиал</span><b>${x.branch}</b></div><div class="detail"><span>Место назначения</span><b>${x.destination}</b></div><div class="detail"><span>Цель</span><b>${x.title}</b></div><div class="detail"><span>Период</span><b>${dateRu(x.start)}–${dateRu(x.end)}</b></div><div class="detail"><span>Командируемые сотрудники</span><b>${x.people.map(p=>person(p).name).join(', ')}</b></div><div class="detail"><span>Общая сумма</span><b>${money(tripTotal(x))}</b></div><div class="detail"><span>Статус</span><b>${status(type,x)}</b></div><div class="detail"><span>Комментарий</span><b>${x.comment||'—'}</b></div></div><h4 style="margin:18px 0 9px">Расшифровка расходов по сотрудникам</h4><div class="expense-breakdown"><table><thead><tr><th>Сотрудник</th><th>Статья расхода</th><th>Группа</th><th>Сумма</th></tr></thead><tbody>${expenseRows}</tbody><tfoot><tr><td colspan="3"><b>Итого</b></td><td class="amount">${money(tripTotal(x))}</td></tr></tfoot></table></div><h4 style="margin:18px 0 9px">Кто согласовывает и подписывает</h4>${renderApprovalRoute(type,x)}`;
 }else{
  let oldT=salaryTotal(x.oldSalary,x.oldBonus),newT=salaryTotal(x.newSalary,x.newBonus),delta=newT-oldT;
  $('viewTitle').textContent=`HR-заявка ${x.number}`;
  $('viewBody').innerHTML=`<div class="detail-grid"><div class="detail"><span>Сотрудник</span><b>${person(x.person).name}</b></div><div class="detail"><span>Филиал</span><b>${x.branch}</b></div><div class="detail"><span>Дата действия</span><b>${dateRu(x.effective)}</b></div><div class="detail"><span>Статус</span><b>${status(type,x)}</b></div><div class="detail"><span>Основание</span><b>${x.reason}</b></div><div class="detail"><span>Изменение</span><b class="${delta>=0?'delta-positive':'delta-negative'}">${delta>=0?'+':''}${money(delta)}</b></div></div><div class="hr-change" style="margin-top:16px"><div class="salary-box"><h4>Старые условия</h4><div class="salary-row"><span>Оклад</span><b>${money(x.oldSalary)}</b></div><div class="salary-row"><span>Бонус</span><b>${money(x.oldBonus)}</b></div><div class="salary-row salary-total"><span>Итого</span><b>${money(oldT)}</b></div></div><div class="change-arrow">→</div><div class="salary-box"><h4>Новые условия</h4><div class="salary-row"><span>Оклад</span><b>${money(x.newSalary)}</b></div><div class="salary-row"><span>Бонус</span><b>${money(x.newBonus)}</b></div><div class="salary-row salary-total"><span>Итого</span><b>${money(newT)}</b></div></div></div><h4 style="margin:18px 0 9px">Маршрут утверждения</h4>${renderApprovalRoute(type,x)}`;
 }
 $('viewFoot').innerHTML=`<button class="btn btn-light" onclick="closeModal('viewModal')">Закрыть</button>${actions(type,x)}`;openModal('viewModal');
};
const oldOpenModal=openModal;
openModal=function(id){
 if(id==='hrModal'&&![ROLE.DIRECTOR,ROLE.DEPUTY,ROLE.BRANCH_DIRECTOR,ROLE.MANAGER,ROLE.HR].includes(user.role))return toast('Нет права создавать HR-заявки');
 if(id==='tripModal'&&!canCreate())return toast('Нет права создавать командировочные');
 oldOpenModal(id);
 if(id==='tripModal'){if(!editTripId)resetTripModal();renderTripFormChoices();}
 if(id==='hrModal'&&!editHrId)resetHrModal();
};
function createNews(){
 let title=$('newsTitleInput').value.trim();if(!title)return toast('Укажите заголовок');
 state.news.push({id:'N'+Date.now(),title,date:$('newsDateInput').value,type:$('newsTypeInput').value,text:$('newsTextInput').value});log('Новости',title,'Опубликовано','Центральный офис');save();closeModal('newsModal');renderNewsTasks();
}
function createGlobalTask(){
 let title=$('taskTitleInput').value.trim();if(!title)return toast('Укажите задачу');
 state.globalTasks.unshift({id:'G'+Date.now(),title,due:$('taskDueInput').value,priority:$('taskPriorityInput').value,owners:$('taskOwnersInput').value,text:$('taskTextInput').value,status:'В работе'});log('Глобальная задача',title,'Создана','Центральный офис');save();closeModal('taskModal');renderNewsTasks();
}
function recalcSalary(){
 let oldT=salaryTotal($('oldSalaryInput').value,$('oldBonusInput').value),newT=salaryTotal($('newSalaryInput').value,$('newBonusInput').value);
 $('oldTotalInput').value=oldT;$('newTotalInput').value=newT;$('salaryDeltaInput').value=newT-oldT;
}
function saveHrChange(){
 let p=$('hrPersonInput').value,b=$('hrBranchInput').value;if(!p||!b)return toast('Выберите сотрудника и филиал');
 let oldSalary=Number($('oldSalaryInput').value),oldBonus=Number($('oldBonusInput').value),newSalary=Number($('newSalaryInput').value),newBonus=Number($('newBonusInput').value);
 if(!oldSalary&&!oldBonus&&!newSalary&&!newBonus)return toast('Заполните старые и новые условия');
 if(editHrId){
  let x=state.hrChanges.find(v=>v.id===editHrId);
  Object.assign(x,{person:p,branch:b,oldSalary,oldBonus,newSalary,newBonus,effective:$('hrEffectiveInput').value,reason:$('hrReasonInput').value,stage:0,rejected:false,signatures:[{role:user.role,user:user.name,date:new Date().toLocaleDateString('ru-RU'),action:'Создано'}]});
  log('HR: изменение оплаты',x.number,'Изменено и отправлено повторно',b);save();closeModal('hrModal');resetHrModal();renderAll();showPage('hr');toast('HR-заявка изменена')
 }else{
  let n=`HR-2026-${String(state.hrChanges.length+13).padStart(4,'0')}`;
  state.hrChanges.unshift({id:'H'+Date.now(),number:n,date:'2026-07-20',person:p,branch:b,oldSalary,oldBonus,newSalary,newBonus,effective:$('hrEffectiveInput').value,reason:$('hrReasonInput').value,stage:0,rejected:false,signatures:[{role:user.role,user:user.name,date:new Date().toLocaleDateString('ru-RU'),action:'Создано'}]});
  log('HR: изменение оплаты',n,'Создано',b);save();closeModal('hrModal');resetHrModal();renderAll();showPage('hr');toast('HR-заявка создана')
 }
}
function editHrChange(id){
 let x=state.hrChanges.find(v=>v.id===id);editHrId=id;
 $('hrModal').querySelector('h3').textContent=`Изменение ${x.number}`;
 $('createHrBtn').textContent='Сохранить и отправить заново';
 $('hrPersonInput').value=x.person;
 $('hrBranchInput').value=x.branch;
 $('oldSalaryInput').value=x.oldSalary;
 $('oldBonusInput').value=x.oldBonus;
 $('newSalaryInput').value=x.newSalary;
 $('newBonusInput').value=x.newBonus;
 $('hrEffectiveInput').value=x.effective;
 $('hrReasonInput').value=x.reason;
 recalcSalary();
 openModal('hrModal');
}
function resetHrModal(){editHrId=null;$('hrModal').querySelector('h3').textContent='Изменение оплаты труда сотрудника';$('createHrBtn').textContent='Создать и отправить';$('hrPersonInput').value='';$('hrBranchInput').value='';$('oldSalaryInput').value='';$('oldBonusInput').value='';$('newSalaryInput').value='';$('newBonusInput').value='';$('hrEffectiveInput').value='2026-08-01';$('hrReasonInput').value='';$('oldTotalInput').value='';$('newTotalInput').value='';$('salaryDeltaInput').value=''}
['oldSalaryInput','oldBonusInput','newSalaryInput','newBonusInput'].forEach(id=>$(id).addEventListener('input',recalcSalary));
if($('hrPersonInput'))$('hrPersonInput').addEventListener('change',e=>$('hrBranchInput').value=person(e.target.value).branch);
if($('tripBranchInput'))$('tripBranchInput').addEventListener('change',renderTripFormChoices);
$bind('createNewsBtn','onclick',createNews);$bind('createTaskBtn','onclick',createGlobalTask);$bind('createHrBtn','onclick',saveHrChange);$bind('createTripBtn','onclick',saveTrip);$bind('tripAddPerson','onclick',addTripPerson);$bind('tripPeopleAdd','onclick',addSelectedTripPeople);$bind('tripPeopleDepartmentFilter','onchange',renderTripPeopleChecks);$bind('tripPeopleSearch','oninput',renderTripPeopleChecks);
['hrSearch','hrBranchFilter','hrStatusFilter'].forEach(id=>$(id).addEventListener('input',renderHr));
['tripSearch','tripBranchFilter','tripStatusFilter'].forEach(id=>$(id).addEventListener('input',renderTrips));

renderUserSelect();




function esc(s){return String(s||'').replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;').replace(/"/g,'&quot;');}

function readFileBase64(file,cb){let r=new FileReader();r.onload=e=>cb(e.target.result);r.readAsDataURL(file);}
// === Расширение: полноценный протокол собрания ===
let editMeetingId=null;

function canManageMeeting(x){
 if(!x||!user)return false;
 if([ROLE.DIRECTOR,ROLE.DEPUTY].includes(user.role))return true;
 if([ROLE.BRANCH_DIRECTOR,ROLE.MANAGER,ROLE.HR,ROLE.ACCOUNTING].includes(user.role))return inScope(x.branch);
 return false;
}
function meetingAgendaStatus(a){
 if(a.status==='Выполнено')return 'done';
 if(a.deadline && a.deadline < new Date().toISOString().slice(0,10))return 'overdue';
 return 'open';
}

function renderMeetingTasks(){
 if(!$('meetingsTasksTable'))return;
 let q=($('meetingTaskSearch')?.value||'').toLowerCase();
 let rId=$('meetingTaskResponsible')?.value||'';
 let sFilter=$('meetingTaskStatus')?.value||'';
 let allTasks=[];
 visible(state.meetings).forEach(m=>m.agenda.forEach((a,i)=>{
  if(!a.title)return;
  let st=meetingAgendaStatus(a);
  allTasks.push({meeting:m,item:a,index:i,status:st});
 }));
 let rows=allTasks.filter(x=>{
  let p=person(x.item.responsible);
  let text=`${x.meeting.number} ${x.meeting.subject||''} ${x.item.title} ${p.name}`.toLowerCase();
  return (!q||text.includes(q)) && (!rId||x.item.responsible===rId) && (!sFilter||x.status===sFilter);
 });
 $('meetingTaskTotal').textContent=allTasks.length;
 $('meetingTaskOpen').textContent=allTasks.filter(x=>x.status==='open').length;
 $('meetingTaskDone').textContent=allTasks.filter(x=>x.status==='done').length;
 $('meetingTaskOverdue').textContent=allTasks.filter(x=>x.status==='overdue').length;
 options('meetingTaskResponsible',visible(state.people).map(x=>({value:x.id,label:x.name})),'Все ответственные');
 $('meetingsTasksTable').innerHTML=rows.map(x=>{
  let st=x.status;
  let label=st==='done'?'Выполнено':st==='overdue'?'Просрочено':'В работе';
  let cls='task-status-'+st;
  let canToggle=canManageMeeting(x.meeting);
  return `<tr class="${st==='overdue'?'task-row-overdue':''}"><td><span class="link" onclick="viewMeeting('${x.meeting.id}')">${x.meeting.number}</span></td><td>${x.item.title}</td><td>${person(x.item.responsible).name}</td><td>${dateRu(x.item.deadline)}</td><td><span class="task-status ${cls}">${label}</span></td><td>${canToggle?`<button class="btn btn-light btn-sm" onclick="toggleMeetingTask('${x.meeting.id}',${x.index})">${st==='done'?'Вернуть в работу':'Отметить выполненным'}</button>`:''}</td></tr>`;
 }).join('')||'<tr><td colspan="6" class="empty">Нет задач</td></tr>';
}

function switchMeetingTab(tab){
 document.querySelectorAll('.meeting-tabs .tab').forEach(b=>b.classList.toggle('active',b.dataset.meetingTab===tab));
 document.querySelectorAll('.meeting-view').forEach(v=>v.classList.toggle('active',(tab==='list'?'meetingsListView':'meetingsTasksView')===v.id));
 if(tab==='tasks')renderMeetingTasks();
}

function toggleMeetingTask(id,idx){
 let m=state.meetings.find(x=>x.id===id);if(!m)return;
 let a=m.agenda[idx];if(!a)return;
 a.status=(a.status==='Выполнено'?'В работе':'Выполнено');
 log('Протокол собрания',m.number,(a.status==='Выполнено'?'Задача выполнена: ':'Задача возвращена в работу: ')+a.title,m.branch);
 save();renderMeetings();renderMeetingTasks();
}

function approveMeeting(id){
 let x=state.meetings.find(m=>m.id===id);if(!x||!canManageMeeting(x)||x.status==='Утвержден')return;
 x.status='Утвержден';
 log('Протокол собрания',x.number,'Утвержден',x.branch);
 save();renderMeetings();renderMeetingTasks();closeModal('viewModal');toast('Протокол утвержден');
}
function cancelMeeting(id){
 let x=state.meetings.find(m=>m.id===id);if(!x||!canManageMeeting(x)||x.status==='Отменен')return;
 x.status='Отменен';
 log('Протокол собрания',x.number,'Отменен',x.branch);
 save();renderMeetings();renderMeetingTasks();closeModal('viewModal');toast('Протокол отменен');
}
function deleteMeeting(id){
 let x=state.meetings.find(m=>m.id===id);if(!x||!canManageMeeting(x))return;
 if(!confirm('Удалить протокол '+x.number+'?'))return;
 state.meetings=state.meetings.filter(m=>m.id!==id);
 log('Протокол собрания',x.number,'Удален',x.branch);
 save();renderMeetings();renderMeetingTasks();closeModal('viewModal');toast('Протокол удален');
}
function editMeeting(id){
 let x=state.meetings.find(m=>m.id===id);if(!x||!canManageMeeting(x))return;
 editMeetingId=id;closeModal('viewModal');openMeetingModal();
}

const _origOpenMeetingModal=openMeetingModal;
openMeetingModal=function(){
 if(![ROLE.DIRECTOR,ROLE.DEPUTY,ROLE.BRANCH_DIRECTOR,ROLE.MANAGER,ROLE.HR,ROLE.ACCOUNTING].includes(user.role))return toast('Нет права создавать протоколы');
 closeModal('viewModal');
 $('meetingModalTitle').textContent=editMeetingId?'Изменение протокола':'Новый протокол собрания';
 $('saveMeeting').textContent=editMeetingId?'Сохранить изменения':'Сохранить';
 if(!editMeetingId){
  $('meetingDateInput').value=new Date().toISOString().slice(0,10);
  $('meetingBranchInput').value=user.branch||state.branches[0]?.name||'';
  $('meetingPlaceInput').value='';
  $('meetingSubjectInput').value='';
  $('meetingChairInput').value='';
  $('meetingSecretaryInput').value='';
  renderMeetingFormChoices();
  document.querySelectorAll('#meetingParticipantsChecks input').forEach(i=>i.checked=false);
  renderMeetingAgendaInputs([{}]);
 }else{
  let x=state.meetings.find(m=>m.id===editMeetingId);if(!x)return;
  $('meetingDateInput').value=x.date;
  $('meetingBranchInput').value=x.branch;
  $('meetingPlaceInput').value=x.place;
  $('meetingSubjectInput').value=x.subject;
  $('meetingChairInput').value=x.chair;
  $('meetingSecretaryInput').value=x.secretary;
  renderMeetingFormChoices();
  document.querySelectorAll('#meetingParticipantsChecks input').forEach(i=>i.checked=x.participants.includes(i.value));
  renderMeetingAgendaInputs(x.agenda.map(a=>({...a,status:a.status||'В работе'})));
 }
 closeAllModalsExcept('meetingModal');
 $('meetingModal').classList.add('show');
};

const _origCreateMeeting=createMeeting;
createMeeting=function(){
 let date=$('meetingDateInput').value,branch=$('meetingBranchInput').value,place=$('meetingPlaceInput').value.trim(),subject=$('meetingSubjectInput').value.trim(),chair=$('meetingChairInput').value,secretary=$('meetingSecretaryInput').value;
 if(!date||!branch||!place||!subject||!chair||!secretary)return toast('Заполните дату, филиал, место, тему, председателя и секретаря');
 let participants=[...document.querySelectorAll('#meetingParticipantsChecks input:checked')].map(x=>x.value);
 if(!participants.length)return toast('Укажите участников');
 let agenda=collectMeetingAgenda().filter(x=>x.title).map(a=>({...a,status:a.status||'В работе'}));
 if(!agenda.length)return toast('Добавьте хотя бы один пункт повестки');
 if(editMeetingId){
  let x=state.meetings.find(m=>m.id===editMeetingId);if(!x)return;
  Object.assign(x,{date,branch,place,subject,chair,secretary,participants,agenda});
  log('Протокол собрания',x.number,'Изменен',branch);
  toast('Протокол обновлен');
 }else{
  let n=`ПС-2026-${String(state.meetings.length+1).padStart(4,'0')}`;
  state.meetings.unshift({id:'M'+Date.now(),number:n,date,branch,place,subject,chair,secretary,participants,agenda,status:'Черновик',createdAt:new Date().toLocaleString('ru-RU',{hour12:false}).replace(',',' ')});
  log('Протокол собрания',state.meetings[0].number,'Создан',branch);
  toast('Протокол сохранен');
 }
 editMeetingId=null;
 save();closeModal('meetingModal');showPage('meetings');renderMeetings();switchMeetingTab('list');
};

const _origViewMeeting=viewMeeting;
viewMeeting=function(id){
 let x=state.meetings.find(v=>v.id===id);if(!x)return;
 let participantsHtml=x.participants.map(pid=>`<li>${person(pid).name} · ${person(pid).branch} · ${person(pid).position||'—'}</li>`).join('');
 let agendaHtml=x.agenda.map((a,i)=>{
  let st=meetingAgendaStatus(a);
  let label=st==='done'?'Выполнено':st==='overdue'?'Просрочено':'В работе';
  let cls='task-status-'+st;
  let canToggle=canManageMeeting(x);
  return `<tr class="${st==='overdue'?'task-row-overdue':''}"><td>${i+1}</td><td>${a.title}</td><td>${a.decision||'—'}</td><td>${person(a.responsible).name}</td><td>${dateRu(a.deadline)||'—'}</td><td><span class="task-status ${cls}">${label}</span></td><td>${canToggle?`<button class="btn btn-light btn-sm" onclick="event.stopPropagation();toggleMeetingTask('${x.id}',${i});closeModal('viewModal');">${st==='done'?'Вернуть':'Выполнено'}</button>`:''}</td></tr>`;
 }).join('');
 let canM=canManageMeeting(x);
 let btns=`<button class="btn btn-light" onclick="closeModal('viewModal')">Закрыть</button>`;
 if(canM){
  btns+=` <button class="btn btn-light" onclick="closeModal('viewModal');editMeeting('${x.id}')">Изменить</button>`;
  if(x.status!=='Утвержден')btns+=` <button class="btn btn-success" onclick="approveMeeting('${x.id}')">Утвердить</button>`;
  if(x.status!=='Отменен')btns+=` <button class="btn btn-danger" onclick="cancelMeeting('${x.id}')">Отменить</button>`;
  btns+=` <button class="btn btn-danger" onclick="deleteMeeting('${x.id}')">Удалить</button>`;
 }
 btns+=` <button class="btn btn-primary" onclick="printMeeting('${x.id}')">Печать PDF</button>`;
 $('viewTitle').textContent=`Протокол ${x.number}`;
 $('viewBody').innerHTML=`<div class="detail-grid"><div class="detail"><span>Дата</span><b>${dateRu(x.date)}</b></div><div class="detail"><span>Филиал</span><b>${x.branch}</b></div><div class="detail"><span>Место</span><b>${x.place}</b></div><div class="detail"><span>Статус</span><b>${x.status}</b></div><div class="detail"><span>Председатель</span><b>${person(x.chair).name}</b></div><div class="detail"><span>Секретарь</span><b>${person(x.secretary).name}</b></div><div class="detail full"><span>Тема</span><b>${x.subject}</b></div></div><h4 style="margin:18px 0 9px">Участники</h4><ul>${participantsHtml}</ul><h4 style="margin:18px 0 9px">Повестка, решения и задачи</h4><div class="table-wrap"><table><thead><tr><th>№</th><th>Вопрос</th><th>Решение</th><th>Ответственный</th><th>Срок</th><th>Статус</th><th></th></tr></thead><tbody>${agendaHtml}</tbody></table></div>`;
 $('viewFoot').innerHTML=btns;
 openModal('viewModal');
};

const _origRenderMeetings=renderMeetings;
renderMeetings=function(){
 _origRenderMeetings();
 if($('meetingsTasksView')?.classList.contains('active'))renderMeetingTasks();
};

document.querySelectorAll('[data-meeting-tab]').forEach(b=>b.onclick=()=>switchMeetingTab(b.dataset.meetingTab));
['meetingTaskSearch','meetingTaskResponsible','meetingTaskStatus'].forEach(id=>{if($(id))$(id).oninput=renderMeetingTasks;});
document.querySelectorAll('[data-open="meetingModal"]').forEach(b=>b.onclick=()=>{editMeetingId=null;openModal('meetingModal');});
document.querySelectorAll('[data-close="meetingModal"]').forEach(b=>b.addEventListener('click',()=>{editMeetingId=null;}));

if(!Array.isArray(state.meetings))state.meetings=[];
if(!state.meetings.length && !state._meetingDemoAdded){
 state._meetingDemoAdded=true;
 state.meetings.push({
  id:'M1',number:'ПС-2026-0001',date:'2026-07-20',branch:'Центральный офис',place:'Конференц-зал',
  subject:'Итоги работы за II квартал и планы на июль',
  chair:'P0',secretary:'P8',
  participants:['P0','P8','P5','P9','P10','P11'],
  agenda:[
   {title:'Подготовить сводку дебиторской задолженности по филиалам',decision:'Сформировать отчет до 25.07',responsible:'P5',deadline:'2026-07-25',status:'В работе'},
   {title:'Утвердить график отпусков руководителей',decision:'Согласовать с HR и директорами филиалов',responsible:'P8',deadline:'2026-07-30',status:'В работе'},
   {title:'Обновить прайс-лист на август',decision:'Передать в бухгалтерию и продажи',responsible:'P9',deadline:'2026-07-22',status:'Выполнено'}
  ],
  status:'Утвержден',createdAt:'20.07.2026 14:00'
 });
 save();
}

// === Расширение: табель рабочего времени ===
if(!state.timesheetSettings){
 state.timesheetSettings={workDays:5,weekStart:'Mon',schedule:{Mon:{hours:7,isWorkDay:true},Tue:{hours:7,isWorkDay:true},Wed:{hours:7,isWorkDay:true},Thu:{hours:7,isWorkDay:true},Fri:{hours:7,isWorkDay:true},Sat:{hours:5,isWorkDay:true},Sun:{hours:0,isWorkDay:false}},transfers:[],holidays:[{date:'2026-03-21',name:'Наурыз мейрамы'},{date:'2026-03-22',name:'Наурыз мейрамы'},{date:'2026-03-23',name:'Наурыз мейрамы'},{date:'2026-05-01',name:'Праздник единства народа Казахстана'},{date:'2026-05-09',name:'День Победы'},{date:'2026-08-30',name:'День Конституции РК'},{date:'2026-12-16',name:'День Независимости'},{date:'2026-12-17',name:'День Независимости'}]};
}
if(!Array.isArray(state.timesheetRecords))state.timesheetRecords=[];
if(!state.timesheetSettings.holidays)state.timesheetSettings.holidays=[];
if(!Array.isArray(state.timesheetSettings.transfers))state.timesheetSettings.transfers=[];
if(!state.timesheetSettings.schedule){
 let old=state.timesheetSettings,calc=7;
 if(old.startTime&&old.endTime){
  let s=(Number(old.startTime.split(':')[0]||0)*60+Number(old.startTime.split(':')[1]||0));
  let e=(Number(old.endTime.split(':')[0]||0)*60+Number(old.endTime.split(':')[1]||0));
  let h=(e-s-(Number(old.lunchMinutes)||0))/60;
  if(h>0&&h<=24)calc=Math.round(h);
 }
 old.schedule={};
 for(let code of ['Mon','Tue','Wed','Thu','Fri','Sat','Sun']){
  let weekend=(old.weekends||[]).includes(code);
  old.schedule[code]={isWorkDay:!weekend,hours:weekend?0:(code==='Sat'?5:calc)};
 }
}
for(let code of ['Mon','Tue','Wed','Thu','Fri','Sat','Sun']){
 if(!state.timesheetSettings.schedule[code])state.timesheetSettings.schedule[code]={hours:0,isWorkDay:false};
}

const tsDayCodes=['Sun','Mon','Tue','Wed','Thu','Fri','Sat'];
const tsDayNames=['Вс','Пн','Вт','Ср','Чт','Пт','Сб'];
const tsDayFullNames={Mon:'Понедельник',Tue:'Вторник',Wed:'Среда',Thu:'Четверг',Fri:'Пятница',Sat:'Суббота',Sun:'Воскресенье'};
const tsMonthNames=['Январь','Февраль','Март','Апрель','Май','Июнь','Июль','Август','Сентябрь','Октябрь','Ноябрь','Декабрь'];
const tsStatusLabels={work:'Рабочий',weekend:'Выходной',holiday:'Праздник',vacation:'Отпуск',sick:'Больничный',absent:'Отсутствие',trip:'Командировка'};
const tsStatusClasses={work:'ts-status-work',weekend:'ts-status-weekend',holiday:'ts-status-holiday',vacation:'ts-status-vacation',sick:'ts-status-sick',absent:'ts-status-absent',trip:'ts-status-trip'};
const tsTransferTypes={move:'Перенос выходного дня',short:'Сокращенный рабочий день'};

let tsCurrentRecordId=null,tsCurrentRecordPerson=null,tsCurrentRecordDate=null,tsRecordBreaks=[];

function tsAllScope(){return [ROLE.DIRECTOR,ROLE.DEPUTY,ROLE.ACCOUNTING,ROLE.HR].includes(user?.role);}
function tsCanEditOther(targetPerson){
 if(!user)return false;
 if([ROLE.DIRECTOR,ROLE.DEPUTY,ROLE.ACCOUNTING,ROLE.HR].includes(user.role))return true;
 if([ROLE.BRANCH_DIRECTOR,ROLE.MANAGER].includes(user.role))return targetPerson.branch===user.branch;
 return false;
}
function tsCanEditRecord(targetPerson,record){
 if(!user)return false;
 if(targetPerson.id===user.id)return true;
 return tsCanEditOther(targetPerson);
}

function tsDayOfWeek(dateStr){let d=new Date(dateStr+'T00:00:00');return tsDayCodes[d.getDay()];}
function tsScheduleForDay(dateStr,set){return set.schedule?.[tsDayOfWeek(dateStr)]||{hours:0,isWorkDay:false};}
function tsTransferForDate(dateStr,set){return (set.transfers||[]).find(t=>t.targetDate===dateStr);}
function tsIsHoliday(dateStr,set){return (set.holidays||[]).some(h=>h.date===dateStr);}
function tsExpectedHours(dateStr,explicitStatus,set){
 let effectiveStatus=explicitStatus||tsDefaultDayStatus(dateStr,set);
 if(effectiveStatus!=='work'&&effectiveStatus!=='trip')return 0;
 let t=tsTransferForDate(dateStr,set);
 if(t)return Number(t.hours)||0;
 return Number(tsScheduleForDay(dateStr,set).hours)||0;
}
function tsExpectedHoursFromRecord(record,set){
 return tsExpectedHours(record.date,record.status,set);
}

function tsParseTime(s){if(!s)return 0;let [h,m]=s.split(':');return Number(h||0)*60+Number(m||0);}
function tsFormatMinutes(m){m=Math.max(0,Math.round(m));let h=Math.floor(m/60);let min=m%60;return h?`${h} ч ${String(min).padStart(2,'0')} мин`:`${min} мин`;}
function tsFormatDecimal(m){m=Math.max(0,Math.round(m));return (m/60).toFixed(2).replace('.',',');}

function tsGetRecord(personId,date){return state.timesheetRecords.find(r=>r.personId===personId&&r.date===date);}
function tsEnsureRecord(personId,date){
 let r=tsGetRecord(personId,date);
 if(r)return r;
 r={id:'TS'+Date.now()+Math.random().toString(36).slice(2,6),personId,date,arrival:'',departure:'',breaks:[],status:'work',note:''};
 state.timesheetRecords.push(r);
 return r;
}
function tsDefaultDayStatus(dateStr,set){
 let t=tsTransferForDate(dateStr,set);
 if(t)return 'work';
 if(tsIsHoliday(dateStr,set))return 'holiday';
 let sch=tsScheduleForDay(dateStr,set);
 if(!sch.isWorkDay)return 'weekend';
 return 'work';
}

function tsDateRange(start,end){
 let dates=[];
 let [sy,sm,sd]=start.split('-').map(Number);
 let [ey,em,ed]=end.split('-').map(Number);
 let d=new Date(Date.UTC(sy,sm-1,sd));
 let last=new Date(Date.UTC(ey,em-1,ed));
 while(d<=last){dates.push(d.toISOString().slice(0,10));d.setUTCDate(d.getUTCDate()+1);}
 return dates;
}
function syncTimesheetFromDoc(type,id){
 const x=state[type].find(v=>v.id===id);if(!x)return;
 const set=state.timesheetSettings;
 if(type==='leaves'){
  const newStatus=LEAVE_STATUS_MAP[x.type]||'absent';
  if(x.rejected||x.stage<workflows.leaves.length-1){
   tsDateRange(x.start,x.end).forEach(date=>{
    let r=tsGetRecord(x.person,date);
    if(r && r._auto && !r.arrival && !r.departure && !(r.breaks||[]).length){
     r.status=tsDefaultDayStatus(date,set);
     r.note='';
    }
   });
   return;
  }
  tsDateRange(x.start,x.end).forEach(date=>{
   let r=tsGetRecord(x.person,date);
   if(!r){
    r={id:'TS'+Date.now()+Math.random().toString(36).slice(2,6),personId:x.person,date,arrival:'',departure:'',breaks:[],status:newStatus,note:`Из заявления ${x.number}`,_auto:true};
    state.timesheetRecords.push(r);
   }else{
    r.status=newStatus;
    r.note=`Из заявления ${x.number}`;
   }
  });
 }else if(type==='trips'){
  if(x.rejected||x.stage<workflows.trips.length-1){
   tsDateRange(x.start,x.end).forEach(date=>{
    (x.people||[]).forEach(pid=>{
     let r=tsGetRecord(pid,date);
     if(r && r._auto && !r.arrival && !r.departure && !(r.breaks||[]).length){
      r.status=tsDefaultDayStatus(date,set);
      r.note='';
     }
    });
   });
   return;
  }
  tsDateRange(x.start,x.end).forEach(date=>{
   (x.people||[]).forEach(pid=>{
    let r=tsGetRecord(pid,date);
    if(!r){
     r={id:'TS'+Date.now()+Math.random().toString(36).slice(2,6),personId:pid,date,arrival:'',departure:'',breaks:[],status:'trip',note:`Из командировки ${x.number}`,_auto:true};
     state.timesheetRecords.push(r);
    }else{
     r.status='trip';
     r.note=`Из командировки ${x.number}`;
    }
   });
  });
 }
}

function tsCalculate(r,set){
 let arrival=tsParseTime(r.arrival),departure=tsParseTime(r.departure);
 let breaksTotal=0;for(let b of r.breaks||[]){breaksTotal+=Math.max(0,tsParseTime(b.end)-tsParseTime(b.start));}
 let worked=Math.max(0,departure-arrival-breaksTotal);
 let required=tsExpectedHoursFromRecord(r,set)*60;
 let overtime=Math.max(0,worked-required);
 let shortfall=Math.max(0,required-worked);
 let late=0,early=0;
 if(r.status==='work'){
  let startTime=set.startTime||'09:00',endTime=set.endTime||'18:00';
  if(arrival>tsParseTime(startTime))late=arrival-tsParseTime(startTime);
  if(departure>0&&departure<tsParseTime(endTime))early=tsParseTime(endTime)-departure;
 }
 return {worked,required,overtime,shortfall,late,early,breaksTotal};
}

function tsBuildCalendar(year,month){
 let last=new Date(year,month,0).getDate(),days=[];
 for(let i=1;i<=last;i++){
  let dateStr=`${year}-${String(month).padStart(2,'0')}-${String(i).padStart(2,'0')}`;
  let d=new Date(dateStr+'T00:00:00');
  days.push({day:i,date:dateStr,weekday:tsDayNames[d.getDay()],code:tsDayCodes[d.getDay()]});
 }
 return days;
}

function tsSelectedEmployee(){
 let sel=$('timesheetEmployeeSelect');
 if(!sel)return user;
 let pid=sel.value;
 if(pid)return state.people.find(p=>p.id===pid)||user;
 return user;
}

function tsTodayStr(){
 let d=new Date();
 return `${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,'0')}-${String(d.getDate()).padStart(2,'0')}`;
}

function tsPopulateEmployeeSelect(){
 if(!$('timesheetEmployeeSelect'))return;
 let canChooseOthers=[ROLE.DIRECTOR,ROLE.DEPUTY,ROLE.ACCOUNTING,ROLE.HR,ROLE.BRANCH_DIRECTOR,ROLE.MANAGER].includes(user.role);
 let opts;
 if(canChooseOthers){
  opts=visible(state.people).map(p=>({value:p.id,label:`${p.name} · ${p.branch}`}));
 }else{
  opts=state.people.filter(p=>p.id===user.id).map(p=>({value:p.id,label:`${p.name} · ${p.branch}`}));
 }
 let current=$('timesheetEmployeeSelect').value;
 let html=opts.map(o=>`<option value="${o.value}">${esc(o.label)}</option>`).join('');
 $('timesheetEmployeeSelect').innerHTML=html;
 $('timesheetEmployeeSelect').disabled=!canChooseOthers;
 if(opts.some(o=>o.value===current))$('timesheetEmployeeSelect').value=current;
 else if(opts.some(o=>o.value===user.id))$('timesheetEmployeeSelect').value=user.id;
 else if(opts.length)$('timesheetEmployeeSelect').value=opts[0].value;
}

function renderTimesheet(){
 if(!$('timesheetGridWrap'))return;
 tsPopulateEmployeeSelect();
 let set=state.timesheetSettings;
 let year=+$('timesheetYear').value,month=+$('timesheetMonth').value;
 let branchFilter=$('timesheetBranchFilter').value;
 let search=$('timesheetEmployeeSearch').value.trim().toLowerCase();
 let days=tsBuildCalendar(year,month);
 let people=visible(state.people).filter(p=>{
  if(branchFilter&&p.branch!==branchFilter)return false;
  if(search&&!`${p.name} ${p.position||''} ${p.iin}`.toLowerCase().includes(search))return false;
  return true;
 }).sort((a,b)=>a.name.localeCompare(b.name));
 let created=0;
 people.forEach(p=>{
  days.forEach(d=>{
   if(!tsGetRecord(p.id,d.date)){
    let status=tsDefaultDayStatus(d.date,set);
    if(status!=='work'){
     state.timesheetRecords.push({id:'TS'+Date.now()+Math.random().toString(36).slice(2,6),personId:p.id,date:d.date,arrival:'',departure:'',breaks:[],status,note:''});
     created++;
    }
   }
  });
 });
 if(created)save();
 let totalWorkDays=days.filter(d=>tsDefaultDayStatus(d.date,set)==='work').length;
 let avgHours=0,recordCount=0,totalWorked=0;
 let head=`<table class="timesheet-table"><thead><tr><th class="ts-sticky-col">Сотрудник</th>${days.map(d=>`<th class="ts-day-header ${!tsScheduleForDay(d.date,set).isWorkDay?'ts-weekend-header':''}"><div class="ts-day-num">${d.day}</div><div class="ts-day-week">${d.weekday}</div></th>`).join('')}</tr></thead><tbody>`;
 let rows=people.map(p=>{
  let cells=days.map(d=>{
   let r=tsGetRecord(p.id,d.date)||{arrival:'',departure:'',breaks:[],status:tsDefaultDayStatus(d.date,set),note:''};
   let calc=tsCalculate(r,set);
   let canEdit=tsCanEditRecord(p,r);
   let expectedH=calc.required/60;
   let diffMin=calc.worked-calc.required;
   let diffText='';
   if(r.status==='work'&&calc.required>0){
    if(diffMin>0)diffText=`<span class="ts-cell-diff ts-diff-positive">+${tsFormatDecimal(diffMin)}</span>`;
    else if(diffMin<0)diffText=`<span class="ts-cell-diff ts-diff-negative">-${tsFormatDecimal(Math.abs(diffMin))}</span>`;
   }
   let cls=`ts-cell ${tsStatusClasses[r.status]||''}`;
   if(r.status==='work'&&calc.required>0){
    if(calc.worked>calc.required)cls+=' ts-cell-over';
    else if(calc.worked<calc.required)cls+=' ts-cell-short';
    else cls+=' ts-cell-normal';
   }
   let workedText=r.arrival&&r.departure?tsFormatMinutes(calc.worked):'—';
   let breakText=(r.breaks||[]).length?`${r.breaks.length} пер.`:'';
   let indicator='';
   let lateText='';
   if(r.status==='work'&&r.arrival){
    if(calc.late>0){indicator+=`<span class="ts-indicator ts-late" title="Опоздание ${tsFormatMinutes(calc.late)}">!</span>`;lateText=`<div class="ts-cell-late">Опоздание: ${tsFormatMinutes(calc.late)}</div>`;}
    if(r.departure&&calc.early>0)indicator+=`<span class="ts-indicator ts-early" title="Ранний уход ${tsFormatMinutes(calc.early)}">↗</span>`;
    if(r.departure&&calc.overtime>0)indicator+=`<span class="ts-indicator ts-overtime" title="Сверхурочные ${tsFormatMinutes(calc.overtime)}">+</span>`;
   }
   return `<td class="${cls}" ${canEdit?`onclick="openTimesheetRecordModal('${p.id}','${d.date}')"`:''} title="${esc(p.name)} · ${d.date}">
    <div class="ts-cell-status">${tsStatusLabels[r.status]}</div>
    <div class="ts-cell-time">${r.arrival||'—'} – ${r.departure||'—'}</div>
    ${expectedH>0?`<div class="ts-cell-expected">Норма: ${expectedH.toFixed(1).replace('.',',')} ч</div>`:''}
    ${lateText}
    <div class="ts-cell-worked">${workedText}</div>
    ${diffText}
    ${breakText?`<div class="ts-cell-breaks">${breakText}</div>`:''}
    <div class="ts-cell-indicators">${indicator}</div>
   </td>`;
  }).join('');
  return `<tr><td class="ts-sticky-col"><b>${esc(p.name)}</b><br><small>${esc(p.position||'—')} · ${esc(p.branch)}</small></td>${cells}</tr>`;
 }).join('');
 $('timesheetGridWrap').innerHTML=head+rows+'</tbody></table>';
 $('timesheetEmployeeCount').textContent=people.length;
 $('timesheetWorkDaysCount').textContent=totalWorkDays;
 people.forEach(p=>{days.forEach(d=>{let r=tsGetRecord(p.id,d.date);if(r){let c=tsCalculate(r,set);totalWorked+=c.worked;recordCount++;}});});
 $('timesheetAvgHours').textContent=recordCount?tsFormatDecimal(totalWorked/recordCount):'0,00';
 $('timesheetRecordCount').textContent=recordCount;
}

function renderTimesheetSettings(){
 if(!$('tsSetWorkDays'))return;
 let set=state.timesheetSettings;
 $('tsSetWorkDays').value=String(set.workDays||5);
 $('tsSetWeekStart').value=set.weekStart||'Mon';
 if($('tsSetStartTime'))$('tsSetStartTime').value=set.startTime||'09:00';
 if($('tsSetEndTime'))$('tsSetEndTime').value=set.endTime||'18:00';
 renderTimesheetScheduleGrid();
 let list=set.holidays||[];
 $('tsSetHolidaysList').innerHTML=list.length?list.map((h,i)=>`<div class="ts-holiday-row"><span>${dateRu(h.date)} — ${esc(h.name)}</span><button type="button" class="btn btn-danger btn-sm" onclick="removeTimesheetHoliday(${i})">✕</button></div>`).join(''):'<div class="ts-holiday-empty">Нет праздников</div>';
 renderTimesheetTransfersList();
}

function renderTimesheetScheduleGrid(){
 let set=state.timesheetSettings;
 let total=0;
 let html=['<div class="ts-schedule-head">День недели</div>','<div class="ts-schedule-head">Рабочий день</div>','<div class="ts-schedule-head">Рабочие часы</div>'];
 for(let code of ['Mon','Tue','Wed','Thu','Fri','Sat','Sun']){
  let sch=set.schedule[code]||{hours:0,isWorkDay:false};
  total+=sch.isWorkDay?(Number(sch.hours)||0):0;
  html.push(`<div class="ts-schedule-day">${tsDayFullNames[code]}</div>`);
  html.push(`<div class="ts-schedule-check"><label><input type="checkbox" ${sch.isWorkDay?'checked':''} onchange="tsToggleScheduleDay('${code}',this.checked)"> <span>Рабочий день</span></label></div>`);
  html.push(`<div class="ts-schedule-hours"><input type="number" id="tsScheduleHours_${code}" value="${sch.hours||''}" placeholder="0" min="0" max="24" step="0.5" oninput="tsSetScheduleHours('${code}',this)"></div>`);
 }
 $('tsScheduleGrid').innerHTML=html.join('');
 $('tsScheduleTotal').textContent=total.toFixed(1).replace('.',',');
}

function tsToggleScheduleDay(code,checked){
 let set=state.timesheetSettings;
 if(!set.schedule[code])set.schedule[code]={hours:0,isWorkDay:false};
 set.schedule[code].isWorkDay=checked;
 if(checked&&!set.schedule[code].hours)set.schedule[code].hours=(code==='Sat'?5:7);
 renderTimesheetScheduleGrid();
}

function tsSetScheduleHours(code,el){
 let set=state.timesheetSettings;
 if(!set.schedule[code])set.schedule[code]={hours:0,isWorkDay:false};
 let hours=Number(el.value)||0;
 set.schedule[code].hours=hours;
 if(hours===0&&set.schedule[code].isWorkDay){
  set.schedule[code].isWorkDay=false;
  renderTimesheetScheduleGrid();
 }else if(hours>0&&!set.schedule[code].isWorkDay){
  set.schedule[code].isWorkDay=true;
  renderTimesheetScheduleGrid();
 }else{
  let total=0;
  for(let c of ['Mon','Tue','Wed','Thu','Fri','Sat','Sun']){
   let s=set.schedule[c]||{hours:0,isWorkDay:false};
   total+=s.isWorkDay?(Number(s.hours)||0):0;
  }
  $('tsScheduleTotal').textContent=total.toFixed(1).replace('.',',');
 }
}

function renderTimesheetTransfersList(){
 let set=state.timesheetSettings;
 let list=set.transfers||[];
 $('tsTransfersList').innerHTML=list.length?list.map((t,i)=>`<div class="ts-transfer-row"><span><span class="tag ${esc(t.type||'move')}">${esc(tsTransferTypes[t.type]||'Перенос')}</span> ${dateRu(t.sourceDate)} → ${dateRu(t.targetDate)} · ${Number(t.hours||0).toFixed(1).replace('.',',')} ч ${t.note?`· ${esc(t.note)}`:''}</span><button type="button" class="btn btn-danger btn-sm" onclick="removeTimesheetTransfer(${i})">✕</button></div>`).join(''):'<div class="ts-transfer-empty">Нет переносов</div>';
}

function addTimesheetTransfer(){
 let sourceDate=$('tsTransferSourceDate').value,targetDate=$('tsTransferTargetDate').value,type=$('tsTransferType').value,hours=Number($('tsTransferHours').value)||0,note=$('tsTransferNote').value.trim();
 if(!sourceDate||!targetDate)return toast('Укажите исходную и целевую даты');
 if(targetDate===sourceDate)return toast('Исходная и целевая даты должны отличаться');
 if(!state.timesheetSettings.transfers)state.timesheetSettings.transfers=[];
 if(state.timesheetSettings.transfers.some(t=>t.targetDate===targetDate))return toast('На целевую дату уже добавлен перенос');
 state.timesheetSettings.transfers.push({id:'TR'+Date.now()+Math.random().toString(36).slice(2,6),sourceDate,targetDate,type,hours,note});
 state.timesheetSettings.transfers.sort((a,b)=>a.targetDate.localeCompare(b.targetDate));
 $('tsTransferSourceDate').value='';$('tsTransferTargetDate').value='';$('tsTransferHours').value='0';$('tsTransferNote').value='';
 renderTimesheetTransfersList();renderTimesheet();
}

function removeTimesheetTransfer(i){
 state.timesheetSettings.transfers.splice(i,1);
 renderTimesheetTransfersList();renderTimesheet();
}

function tsTransferSourceChanged(){
 let sourceDate=$('tsTransferSourceDate').value;
 if(!sourceDate)return;
 let hours=tsExpectedHours(sourceDate,null,state.timesheetSettings);
 if(hours>0)$('tsTransferHours').value=String(hours);
}

function tsRecordUpdateCalc(){
 let r=state.timesheetRecords.find(x=>x.id===tsCurrentRecordId);
 if(!r)return;
 let set=state.timesheetSettings;
 let tmp={status:$('tsRecordStatus').value,arrival:$('tsRecordArrival').value,departure:$('tsRecordDeparture').value,breaks:tsRecordBreaks};
 let calc=tsCalculate(Object.assign({},r,tmp),set);
 let html='';
 if(tmp.status==='work'&&calc.required>0){
  html+=`<div class="calc-box"><span>Норма</span><b>${tsFormatDecimal(calc.required)} ч</b></div>`;
  html+=`<div class="calc-box"><span>Отработано</span><b>${tsFormatDecimal(calc.worked)} ч</b></div>`;
 }
 if(calc.late>0)html+=`<div class="calc-box calc-late"><span>Опоздание</span><b>${tsFormatMinutes(calc.late)}</b></div>`;
 if(calc.early>0)html+=`<div class="calc-box calc-early"><span>Ранний уход</span><b>${tsFormatMinutes(calc.early)}</b></div>`;
 if(calc.overtime>0)html+=`<div class="calc-box calc-over"><span>Сверхурочные</span><b>${tsFormatMinutes(calc.overtime)}</b></div>`;
 let wrap=$('tsRecordCalcWrap'),box=$('tsRecordCalc');
 if(html){box.innerHTML=html;wrap.style.display='block';}
 else{box.innerHTML='';wrap.style.display='none';}
}

function openTimesheetRecordModal(personId,date){
 let p=state.people.find(x=>x.id===personId);if(!p)return;
 let r=tsEnsureRecord(personId,date);
 if(!tsCanEditRecord(p,r))return toast('Нет права редактировать запись');
 tsCurrentRecordId=r.id;tsCurrentRecordPerson=personId;tsCurrentRecordDate=date;tsRecordBreaks=JSON.parse(JSON.stringify(r.breaks||[]));
 $('timesheetRecordTitle').textContent=`${p.name} · ${dateRu(date)}`;
 $('tsRecordPerson').value=p.name;
 $('tsRecordDate').value=date;
 $('tsRecordStatus').value=r.status;
 $('tsRecordArrival').value=r.arrival;
 $('tsRecordDeparture').value=r.departure;
 $('tsRecordNote').value=r.note||'';
 renderTimesheetBreaksList();
 tsRecordUpdateCalc();
 openModal('timesheetRecordModal');
}

function renderTimesheetBreaksList(){
 $('tsRecordBreaksList').innerHTML=tsRecordBreaks.map((b,i)=>`<div class="ts-break-row"><span>${b.start||'—'} — ${b.end||'—'} ${esc(b.reason||'')}</span><button type="button" class="btn btn-danger btn-sm" onclick="removeTimesheetBreak(${i})">✕</button></div>`).join('')||'<div class="ts-break-empty">Нет перерывов</div>';
}

function addTimesheetBreak(){
 let start=$('tsRecordBreakStart').value,end=$('tsRecordBreakEnd').value,reason=$('tsRecordBreakReason').value.trim();
 if(!start||!end)return toast('Укажите начало и окончание перерыва');
 if(start>=end)return toast('Окончание должно быть позже начала');
 tsRecordBreaks.push({start,end,reason});renderTimesheetBreaksList();
 $('tsRecordBreakStart').value='';$('tsRecordBreakEnd').value='';$('tsRecordBreakReason').value='';
}

function removeTimesheetBreak(i){tsRecordBreaks.splice(i,1);renderTimesheetBreaksList();}

function saveTimesheetRecord(){
 let r=state.timesheetRecords.find(x=>x.id===tsCurrentRecordId);
 if(!r)return;
 let p=state.people.find(x=>x.id===tsCurrentRecordPerson);
 if(!p||!tsCanEditRecord(p,r))return toast('Нет права редактировать запись');
 r.status=$('tsRecordStatus').value;
 r.arrival=$('tsRecordArrival').value;
 r.departure=$('tsRecordDeparture').value;
 r.note=$('tsRecordNote').value.trim();
 r.breaks=JSON.parse(JSON.stringify(tsRecordBreaks));
 save();closeModal('timesheetRecordModal');renderTimesheet();
 log('Табель',`${p.name} · ${dateRu(tsCurrentRecordDate)}`,'Изменена запись',p.branch);
 toast('Запись сохранена');
}

function deleteTimesheetRecord(){
 let r=state.timesheetRecords.find(x=>x.id===tsCurrentRecordId);if(!r)return;
 let p=state.people.find(x=>x.id===tsCurrentRecordPerson);
 if(!p||!tsCanEditRecord(p,r))return toast('Нет права удалить запись');
 if(!confirm('Удалить запись?'))return;
 state.timesheetRecords=state.timesheetRecords.filter(x=>x.id!==r.id);
 save();closeModal('timesheetRecordModal');renderTimesheet();
 log('Табель',`${p.name} · ${dateRu(tsCurrentRecordDate)}`,'Удалена запись',p.branch);
 toast('Запись удалена');
}

function saveTimesheetSettings(){
 let set=state.timesheetSettings;
 set.workDays=+$('tsSetWorkDays').value||5;
 set.weekStart=$('tsSetWeekStart').value||'Mon';
 if($('tsSetStartTime'))set.startTime=$('tsSetStartTime').value||'09:00';
 if($('tsSetEndTime'))set.endTime=$('tsSetEndTime').value||'18:00';
 if(!set.schedule){
  set.schedule={Mon:{hours:7,isWorkDay:true},Tue:{hours:7,isWorkDay:true},Wed:{hours:7,isWorkDay:true},Thu:{hours:7,isWorkDay:true},Fri:{hours:7,isWorkDay:true},Sat:{hours:5,isWorkDay:true},Sun:{hours:0,isWorkDay:false}};
 }
 if(!Array.isArray(set.transfers))set.transfers=[];
 save();
 renderTimesheet();renderTimesheetSettings();
 log('Настройки табеля','График работы','Изменены',user.branch);
 toast('Настройки сохранены');
}

function addTimesheetHoliday(){
 let date=$('tsSetHolidayDate').value,name=$('tsSetHolidayName').value.trim();
 if(!date||!name)return toast('Укажите дату и название праздника');
 if(!state.timesheetSettings.holidays)state.timesheetSettings.holidays=[];
 if(!state.timesheetSettings.holidays.some(h=>h.date===date))state.timesheetSettings.holidays.push({date,name});
 state.timesheetSettings.holidays.sort((a,b)=>a.date.localeCompare(b.date));
 $('tsSetHolidayDate').value='';$('tsSetHolidayName').value='';
 renderTimesheetSettings();
}

function removeTimesheetHoliday(i){
 state.timesheetSettings.holidays.splice(i,1);
 renderTimesheetSettings();
}

function timesheetMassFill(){
 let year=+$('tsMassYear').value,month=+$('tsMassMonth').value;
 let set=state.timesheetSettings;
 let days=[];
 for(let i=1;i<=new Date(year,month,0).getDate();i++){
  let dateStr=`${year}-${String(month).padStart(2,'0')}-${String(i).padStart(2,'0')}`;
  days.push({date:dateStr,status:tsDefaultDayStatus(dateStr,set)});
 }
 let people=visible(state.people);
 let created=0;
 people.forEach(p=>{
  days.forEach(d=>{
   if(!tsGetRecord(p.id,d.date)){
    state.timesheetRecords.push({id:'TS'+Date.now()+Math.random().toString(36).slice(2,6),personId:p.id,date:d.date,arrival:'',departure:'',breaks:[],status:d.status,note:''});
    created++;
   }
  });
 });
 if(created){
  save();renderTimesheet();closeModal('timesheetMassFillModal');
  log('Табель',`${tsMonthNames[month-1]} ${year}`,'Массовое заполнение рабочих дней',user.branch);
  toast(`Создано ${created} записей`);
 }else{
  toast('Нет новых дней для заполнения');
 }
}

function timesheetExport(){
 let year=+$('timesheetYear').value,month=+$('timesheetMonth').value;
 let branchFilter=$('timesheetBranchFilter').value;
 let search=$('timesheetEmployeeSearch').value.trim().toLowerCase();
 let set=state.timesheetSettings;
 let people=visible(state.people).filter(p=>{
  if(branchFilter&&p.branch!==branchFilter)return false;
  if(search&&!`${p.name} ${p.position||''} ${p.iin}`.toLowerCase().includes(search))return false;
  return true;
 }).sort((a,b)=>a.name.localeCompare(b.name));
 let records=state.timesheetRecords.filter(r=>people.some(p=>p.id===r.personId)&&r.date.startsWith(`${year}-${String(month).padStart(2,'0')}`));
 let rows=[['Сотрудник','Дата','Приход','Уход','Перерывы','Статус','Норма часов','Отработано часов','Примечание']];
 records.forEach(r=>{
  let p=person(r.personId),calc=tsCalculate(r,set);
  let expected=calc.required?tsFormatDecimal(calc.required):'0,00';
  let breaks=(r.breaks||[]).map(b=>`${b.start||''}-${b.end||''} ${b.reason||''}`).join('; ');
  rows.push([p.name,r.date,r.arrival||'',r.departure||'',breaks,tsStatusLabels[r.status]||r.status,expected,tsFormatDecimal(calc.worked),r.note||'']);
 });
 let text=rows.map(r=>r.map(v=>`"${String(v).replace(/"/g,'""')}"`).join(';')).join('\n');
 let a=document.createElement('a');a.href=URL.createObjectURL(new Blob(['\ufeff'+text],{type:'text/csv'}));a.download=`tabel-${year}-${String(month).padStart(2,'0')}.csv`;a.click();
}

function timesheetMarkArrival(){
 let p=tsSelectedEmployee();
 if(!p)return;
 let today=tsTodayStr();
 let existing=tsGetRecord(p.id,today);
 if(!tsCanEditRecord(p,existing)&&p.id!==user.id)return toast('Нет права отмечать приход для этого сотрудника');
 let r=tsEnsureRecord(p.id,today);
 if(r.departure)return toast('Уход уже отмечен');
 let now=new Date().toLocaleTimeString('ru-RU',{hour:'2-digit',minute:'2-digit',hour12:false});
 if(!r.arrival){r.arrival=now;save();renderTimesheet();log('Табель',`${p.name} · ${dateRu(today)}`,'Отмечен приход',p.branch);toast('Приход отмечен');}
 else toast('Приход уже отмечен');
}

function timesheetMarkDeparture(){
 let p=tsSelectedEmployee();
 if(!p)return;
 let today=tsTodayStr();
 let existing=tsGetRecord(p.id,today);
 if(!tsCanEditRecord(p,existing)&&p.id!==user.id)return toast('Нет права отмечать уход для этого сотрудника');
 let r=tsEnsureRecord(p.id,today);
 if(!r.arrival)return toast('Сначала отметьте приход');
 let now=new Date().toLocaleTimeString('ru-RU',{hour:'2-digit',minute:'2-digit',hour12:false});
 if(!r.departure){r.departure=now;save();renderTimesheet();log('Табель',`${p.name} · ${dateRu(today)}`,'Отмечен уход',p.branch);toast('Уход отмечен');}
 else toast('Уход уже отмечен');
}

function openTimesheetBreakQuickModal(){
 let p=tsSelectedEmployee();
 if(!p)return;
 let today=tsTodayStr();
 let existing=tsGetRecord(p.id,today);
 if(!tsCanEditRecord(p,existing)&&p.id!==user.id)return toast('Нет права добавлять перерыв для этого сотрудника');
 options('tsBreakQuickPerson',visible(state.people).filter(x=>tsCanEditRecord(x,null)||x.id===user.id).map(x=>({value:x.id,label:`${x.name} · ${x.branch}`})),'');
 $('tsBreakQuickPerson').value=p.id;
 $('tsBreakQuickDate').value=today;
 $('tsBreakQuickStart').value='12:00';$('tsBreakQuickEnd').value='13:00';$('tsBreakQuickReason').value='';
 openModal('timesheetBreakQuickModal');
}

function saveTimesheetBreakQuick(){
 let pid=$('tsBreakQuickPerson').value,date=$('tsBreakQuickDate').value,start=$('tsBreakQuickStart').value,end=$('tsBreakQuickEnd').value,reason=$('tsBreakQuickReason').value.trim();
 if(!pid||!date||!start||!end)return toast('Заполните поля');
 let p=state.people.find(x=>x.id===pid);
 if(!p)return;
 let existing=tsGetRecord(p.id,date);
 if(!tsCanEditRecord(p,existing)&&p.id!==user.id)return toast('Нет права добавлять перерыв');
 let r=tsEnsureRecord(p.id,date);
 r.breaks=r.breaks||[];r.breaks.push({start,end,reason});save();closeModal('timesheetBreakQuickModal');renderTimesheet();
 log('Табель',`${p.name} · ${dateRu(date)}`,'Добавлен перерыв',p.branch);
 toast('Перерыв добавлен');
}

const _timesheetBaseRolePages=rolePages;
rolePages=function(){
 let p=_timesheetBaseRolePages();
 if(!p.includes('timesheet'))p.push('timesheet');
 if([ROLE.DIRECTOR,ROLE.HR].includes(user.role)&&!p.includes('timesheetSettings'))p.push('timesheetSettings');
 return p;
};

const _timesheetBaseApplyPermissions=applyPermissions;
applyPermissions=function(){
 _timesheetBaseApplyPermissions();
 document.querySelectorAll('.timesheet-settings-link').forEach(x=>x.classList.toggle('hidden',![ROLE.DIRECTOR,ROLE.HR].includes(user.role)));
 document.querySelectorAll('.timesheet-fill').forEach(x=>x.classList.toggle('hidden',![ROLE.DIRECTOR,ROLE.DEPUTY,ROLE.HR,ROLE.ACCOUNTING,ROLE.BRANCH_DIRECTOR,ROLE.MANAGER].includes(user.role)));
 document.querySelectorAll('.timesheet-quick-actions').forEach(x=>x.classList.toggle('hidden',false));
};

const _timesheetBaseFillCommon=fillCommon;
fillCommon=function(){
 _timesheetBaseFillCommon();
 let b=branchOptions();
 options('timesheetBranchFilter',b,'Все филиалы');
 let opts=visible(state.people).map(p=>({value:p.id,label:`${p.name} · ${p.branch}`}));
 options('tsBreakQuickPerson',opts);
};

const _timesheetBaseRenderAll=renderAll;
renderAll=function(){
 _timesheetBaseRenderAll();
 renderTimesheet();renderTimesheetSettings();
};

if($('timesheetMonth'))$('timesheetMonth').onchange=renderTimesheet;
if($('timesheetYear'))$('timesheetYear').onchange=renderTimesheet;
if($('timesheetBranchFilter'))$('timesheetBranchFilter').onchange=renderTimesheet;
if($('timesheetEmployeeSearch'))$('timesheetEmployeeSearch').oninput=renderTimesheet;
if($('timesheetEmployeeSelect'))$('timesheetEmployeeSelect').onchange=renderTimesheet;
if($('timesheetMassFillBtn'))$('timesheetMassFillBtn').onclick=()=>{openModal('timesheetMassFillModal');};
if($('timesheetExportBtn'))$('timesheetExportBtn').onclick=timesheetExport;
if($('timesheetArrivalBtn'))$('timesheetArrivalBtn').onclick=timesheetMarkArrival;
if($('timesheetDepartureBtn'))$('timesheetDepartureBtn').onclick=timesheetMarkDeparture;
if($('timesheetBreakBtn'))$('timesheetBreakBtn').onclick=openTimesheetBreakQuickModal;
if($('timesheetSaveSettings'))$('timesheetSaveSettings').onclick=saveTimesheetSettings;
if($('tsSetAddHoliday'))$('tsSetAddHoliday').onclick=addTimesheetHoliday;
if($('tsTransferAdd'))$('tsTransferAdd').onclick=addTimesheetTransfer;
if($('tsTransferSourceDate'))$('tsTransferSourceDate').onchange=tsTransferSourceChanged;
if($('tsRecordSave'))$('tsRecordSave').onclick=saveTimesheetRecord;
if($('tsRecordDelete'))$('tsRecordDelete').onclick=deleteTimesheetRecord;
if($('tsRecordAddBreak'))$('tsRecordAddBreak').onclick=function(){addTimesheetBreak();tsRecordUpdateCalc();};
['tsRecordStatus','tsRecordArrival','tsRecordDeparture'].forEach(id=>{let el=$(id);if(el)el.addEventListener('input',tsRecordUpdateCalc);});
if($('tsMassFillConfirm'))$('tsMassFillConfirm').onclick=timesheetMassFill;
if($('tsBreakQuickSave'))$('tsBreakQuickSave').onclick=saveTimesheetBreakQuick;


// === Расширение: интеграция с СКУД HikCentral ===
let tsSkudPreviewRecords = [];

function tsSkudOpenModal(){
  if(!tsCanEditOther(user))return toast('Недостаточно прав для синхронизации с СКУД');
  let today = tsTodayStr();
  let firstDay = today.slice(0,8)+'01';
  $('tsSkudStart').value = firstDay;
  $('tsSkudEnd').value = today;
  $('tsSkudPreviewWrap').style.display = 'none';
  $('tsSkudApplyBtn').classList.add('hidden');
  $('tsSkudStatus').textContent = 'Нажмите «Загрузить», чтобы получить события проходов из HikCentral.';
  openModal('timesheetSkudModal');
}

async function tsSkudApi(path, query = {}){
  const qp = new URLSearchParams(query).toString();
  const res = await fetch('/api' + path + (qp ? '?' + qp : ''));
  if(!res.ok){
    const txt = await res.text();
    throw new Error(txt || 'Ошибка '+res.status);
  }
  return res.json();
}

async function tsSkudTest(){
  const status = $('tsSkudStatus');
  status.textContent = 'Проверка связи с HikCentral...';
  try{
    const data = await tsSkudApi('/test');
    status.textContent = 'Связь установлена. Ответ: '+JSON.stringify(data.response).slice(0,200);
  }catch(e){
    status.textContent = 'Ошибка связи: '+e.message;
  }
}

async function tsSkudLoad(){
  const status = $('tsSkudStatus');
  const start = $('tsSkudStart').value;
  const end = $('tsSkudEnd').value;
  if(!start || !end || start > end)return toast('Укажите корректный период');
  status.textContent = 'Загрузка событий из HikCentral...';
  tsSkudPreviewRecords = [];
  try{
    const data = await tsSkudApi('/timesheet-sync', { startDate: start, endDate: end });
    const records = data.records || [];
    const matchBy = $('tsSkudMatchBy').value;
    const matched = [];
    const unmatched = [];
    records.forEach(rec => {
      let key = matchBy === 'iin' ? rec.personId : matchBy === 'cardNumber' ? rec.cardNo : rec.personName;
      let p = null;
      if(matchBy === 'iin') p = state.people.find(x => x.iin === key);
      else if(matchBy === 'cardNumber') p = state.people.find(x => x.cardNumber && x.cardNumber === key);
      else p = state.people.find(x => x.name.trim().toLowerCase() === key.trim().toLowerCase());
      if(p){
        matched.push(Object.assign({}, rec, { personId: p.id, personName: p.name, branch: p.branch }));
      }else{
        unmatched.push(rec);
      }
    });
    tsSkudPreviewRecords = matched;
    tsSkudRenderPreview(matched, unmatched);
    $('tsSkudPreviewWrap').style.display = 'block';
    if(matched.length) $('tsSkudApplyBtn').classList.remove('hidden');
    status.textContent = `Найдено событий: ${data.eventCount||0}. Сопоставлено: ${matched.length}, не сопоставлено: ${unmatched.length}.`;
  }catch(e){
    status.textContent = 'Ошибка загрузки: '+e.message;
  }
}

function tsSkudRenderPreview(matched, unmatched){
  let html = '<table class="ts-skud-table"><thead><tr><th>Сотрудник</th><th>Дата</th><th>Приход</th><th>Уход</th><th>Перерывы</th><th>Статус</th></tr></thead><tbody>';
  matched.forEach(r => {
    let breaks = (r.breaks||[]).map(b => b.start+'–'+b.end).join(', ') || '—';
    html += `<tr><td><b>${esc(r.personName)}</b><br><small>${esc(r.branch||'')}</small></td><td>${dateRu(r.date)}</td><td>${r.arrival||'—'}</td><td>${r.departure||'—'}</td><td>${breaks}</td><td class="ts-status-work">Будет применено</td></tr>`;
  });
  unmatched.forEach(r => {
    html += `<tr class="ts-skud-unmatched"><td>${esc(r.personName||'—')}<br><small>карта: ${esc(r.cardNo||'—')}, ИИН: ${esc(r.personId||'—')}</small></td><td>${dateRu(r.date)}</td><td>${r.arrival||'—'}</td><td>${r.departure||'—'}</td><td>—</td><td class="ts-status-absent">Не сопоставлен</td></tr>`;
  });
  html += '</tbody></table>';
  $('tsSkudPreview').innerHTML = html || '<div class="empty">Нет данных</div>';
}

function tsSkudApply(){
  if(!tsSkudPreviewRecords.length)return;
  const mode = $('tsSkudMode').value;
  let applied = 0;
  tsSkudPreviewRecords.forEach(rec => {
    let r = tsGetRecord(rec.personId, rec.date);
    if(!r){
      r = { id:'TS'+Date.now()+Math.random().toString(36).slice(2,6), personId: rec.personId, date: rec.date, arrival:'', departure:'', breaks:[], status:'work', note:'' };
      state.timesheetRecords.push(r);
    }
    if(mode === 'overwrite' || !r.arrival) r.arrival = rec.arrival;
    if(mode === 'overwrite' || !r.departure) r.departure = rec.departure;
    const breaks = rec.breaks || [];
    if(mode === 'overwrite'){
      r.breaks = breaks.map(b => ({ start: b.start, end: b.end, reason: b.reason }));
      r.status = 'work';
    }else if(breaks.length && !r.breaks.length){
      r.breaks = breaks.map(b => ({ start: b.start, end: b.end, reason: b.reason }));
    }
    if(rec.arrival || rec.departure) r.status = 'work';
    applied++;
  });
  save();
  renderTimesheet();
  closeModal('timesheetSkudModal');
  log('Табель', `${$('tsSkudStart').value} – ${$('tsSkudEnd').value}`, `Загружено из СКУД: ${applied} записей`, user.branch);
  toast(`Применено ${applied} записей из СКУД`);
}

let personDossierTemp={education:[],languages:[],work:[],certs:[],idCard:null,photo:null};

function resetPersonDossier(){
 personDossierTemp={education:[],languages:[],work:[],certs:[],idCard:null,photo:null};
 let preview=$('personPhotoPreview');if(preview){preview.innerHTML='';preview.style.display='none';}
 let idCardName=$('personIdCardFileName');if(idCardName)idCardName.textContent='Файл не прикреплён';
 renderPersonDossierLists();
}
function syncPersonDossierInputs(){
 document.querySelectorAll('#personEducationList .qual-item').forEach((el,i)=>{if(!personDossierTemp.education[i])return;personDossierTemp.education[i].level=el.querySelector('.qual-edu-level').value;personDossierTemp.education[i].institution=el.querySelector('.qual-edu-inst').value;personDossierTemp.education[i].specialty=el.querySelector('.qual-edu-spec').value;personDossierTemp.education[i].degree=el.querySelector('.qual-edu-degree').value;personDossierTemp.education[i].year=el.querySelector('.qual-edu-year').value;});
 document.querySelectorAll('#personCertsList .qual-item').forEach((el,i)=>{if(!personDossierTemp.certs[i])return;personDossierTemp.certs[i].name=el.querySelector('.qual-cert-name').value;personDossierTemp.certs[i].type=el.querySelector('.qual-cert-type').value;personDossierTemp.certs[i].issuer=el.querySelector('.qual-cert-issuer').value;personDossierTemp.certs[i].issueDate=el.querySelector('.qual-cert-issue').value;personDossierTemp.certs[i].expiryDate=el.querySelector('.qual-cert-expiry').value;});
 document.querySelectorAll('#personLanguagesList .qual-item').forEach((el,i)=>{if(!personDossierTemp.languages[i])return;personDossierTemp.languages[i].language=el.querySelector('.qual-lang-name').value;personDossierTemp.languages[i].level=el.querySelector('.qual-lang-level').value;});
 document.querySelectorAll('#personWorkList .qual-item').forEach((el,i)=>{if(!personDossierTemp.work[i])return;personDossierTemp.work[i].company=el.querySelector('.qual-work-company').value;personDossierTemp.work[i].position=el.querySelector('.qual-work-position').value;personDossierTemp.work[i].start=el.querySelector('.qual-work-start').value;personDossierTemp.work[i].end=el.querySelector('.qual-work-end').value;personDossierTemp.work[i].description=el.querySelector('.qual-work-desc').value;});
}
function renderPersonDossierLists(){
 $('personEducationList').innerHTML=personDossierTemp.education.map((e,i)=>`<div class="qual-item"><div class="qual-item-grid"><div class="form-group"><label>Уровень</label><select class="qual-edu-level">${['Начальное','Основное','Среднее','Среднее специальное','Высшее','Аспирантура','Докторантура'].map(l=>`<option ${(e.level||'')===l?'selected':''}>${l}</option>`).join('')}</select></div><div class="form-group"><label>Учебное заведение</label><input class="qual-edu-inst" value="${esc(e.institution||'')}"></div><div class="form-group"><label>Специальность</label><input class="qual-edu-spec" value="${esc(e.specialty||'')}"></div><div class="form-group"><label>Степень</label><input class="qual-edu-degree" value="${esc(e.degree||'')}"></div><div class="form-group"><label>Год выпуска</label><input class="qual-edu-year" value="${esc(e.year||'')}"></div></div><div class="qual-item-file"><span class="qual-remove" onclick="removePersonEducation(${i})">Удалить</span><input type="file" class="qual-edu-file" data-index="${i}" accept=".pdf,.jpg,.png">${e.file?`<a href="${e.file.data}" download="${e.file.name}">Скачать ${e.file.name}</a>`:'Файл не прикреплён'}</div></div>`).join('')||'<div class="qual-empty">Добавьте образование</div>';
 $('personCertsList').innerHTML=personDossierTemp.certs.map((c,i)=>`<div class="qual-item"><div class="qual-item-grid"><div class="form-group full"><label>Название сертификата</label><input class="qual-cert-name" value="${esc(c.name||'')}"></div><div class="form-group"><label>Вид</label><input class="qual-cert-type" value="${esc(c.type||'')}"></div><div class="form-group"><label>Кем выдан</label><input class="qual-cert-issuer" value="${esc(c.issuer||'')}"></div><div class="form-group"><label>Дата выдачи</label><input type="date" class="qual-cert-issue" value="${esc(c.issueDate||'')}"></div><div class="form-group"><label>Срок действия</label><input type="date" class="qual-cert-expiry" value="${esc(c.expiryDate||'')}"></div></div><div class="qual-item-file"><span class="qual-remove" onclick="removePersonCert(${i})">Удалить</span><input type="file" class="qual-cert-file" data-index="${i}" accept=".pdf,.jpg,.png">${c.file?`<a href="${c.file.data}" download="${c.file.name}">Скачать ${c.file.name}</a>`:'Файл не прикреплён'}</div></div>`).join('')||'<div class="qual-empty">Добавьте сертификаты</div>';
 $('personLanguagesList').innerHTML=personDossierTemp.languages.map((e,i)=>`<div class="qual-item"><div class="qual-lang-grid"><div class="form-group"><label>Язык</label><input class="qual-lang-name" value="${esc(e.language||'')}" placeholder="Казахский"></div><div class="form-group"><label>Уровень</label><select class="qual-lang-level">${['Базовый','Разговорный','Свободно','Носитель'].map(l=>`<option ${(e.level||'')===l?'selected':''}>${l}</option>`).join('')}</select></div><button type="button" class="btn btn-danger btn-sm" onclick="removePersonLanguage(${i})">Удалить</button></div></div>`).join('')||'<div class="qual-empty">Добавьте языки</div>';
 $('personWorkList').innerHTML=personDossierTemp.work.map((e,i)=>`<div class="qual-item"><div class="qual-work-grid"><div class="form-group"><label>Организация</label><input class="qual-work-company" value="${esc(e.company||'')}"></div><div class="form-group"><label>Должность</label><input class="qual-work-position" value="${esc(e.position||'')}"></div><div class="form-group"><label>С</label><input type="date" class="qual-work-start" value="${esc(e.start||'')}"></div><div class="form-group"><label>По</label><input type="date" class="qual-work-end" value="${esc(e.end||'')}"></div><button type="button" class="btn btn-danger btn-sm" onclick="removePersonWork(${i})">Удалить</button></div><div class="form-group full" style="margin-top:8px"><label>Обязанности / примечания</label><textarea class="qual-work-desc" placeholder="Краткое описание">${esc(e.description||'')}</textarea></div></div>`).join('')||'<div class="qual-empty">Добавьте опыт работы</div>';
 let span=$('personIdCardFileName');if(span){if(personDossierTemp.idCard&&personDossierTemp.idCard.name)span.innerHTML=`<a href="${personDossierTemp.idCard.data}" download="${personDossierTemp.idCard.name}">⬇ Скачать ${esc(personDossierTemp.idCard.name)}</a>`;else span.textContent='Файл не прикреплён';}
 let box=$('personPhotoPreview');if(box){if(personDossierTemp.photo&&personDossierTemp.photo.data){box.innerHTML=`<img src="${personDossierTemp.photo.data}" alt="Фото">`;box.style.display='block';}else{box.innerHTML='';box.style.display='none';}}
}
window.removePersonEducation=function(i){syncPersonDossierInputs();personDossierTemp.education.splice(i,1);renderPersonDossierLists();};
window.removePersonCert=function(i){syncPersonDossierInputs();personDossierTemp.certs.splice(i,1);renderPersonDossierLists();};
window.removePersonLanguage=function(i){syncPersonDossierInputs();personDossierTemp.languages.splice(i,1);renderPersonDossierLists();};
window.removePersonWork=function(i){syncPersonDossierInputs();personDossierTemp.work.splice(i,1);renderPersonDossierLists();};
function addPersonEducation(){syncPersonDossierInputs();personDossierTemp.education.push({id:'E'+Date.now()+Math.random().toString(36).slice(2,6)});renderPersonDossierLists();}
function addPersonCert(){syncPersonDossierInputs();personDossierTemp.certs.push({id:'C'+Date.now()+Math.random().toString(36).slice(2,6)});renderPersonDossierLists();}
function addPersonLanguage(){syncPersonDossierInputs();personDossierTemp.languages.push({id:'L'+Date.now()+Math.random().toString(36).slice(2,6)});renderPersonDossierLists();}
function addPersonWork(){syncPersonDossierInputs();personDossierTemp.work.push({id:'W'+Date.now()+Math.random().toString(36).slice(2,6)});renderPersonDossierLists();}

function fillPersonDossierFields(d){
 d=d||{};
 $('personBirthDate').value=d.birthDate||'';
 $('personBirthPlace').value=d.birthPlace||'';
 $('personCitizenship').value=d.citizenship||'';
 $('personMarital').value=d.marital||'';
 $('personAddress').value=d.address||'';
 $('personPhone').value=d.phone||'';
 $('personEmail').value=d.email||'';
 $('personTotalExp').value=d.totalExp||'';
 $('personCompanyExp').value=d.companyExp||'';
 $('personAbout').value=d.about||'';
 $('personSkills').value=d.skills||'';
 $('personNotes').value=d.notes||'';
 personDossierTemp.education=JSON.parse(JSON.stringify(d.education||[]));
 personDossierTemp.languages=JSON.parse(JSON.stringify(d.languages||[]));
 personDossierTemp.work=JSON.parse(JSON.stringify(d.workExperience||[]));
 personDossierTemp.certs=JSON.parse(JSON.stringify(d.certificates||[]));
 personDossierTemp.idCard=d.idCard?JSON.parse(JSON.stringify(d.idCard)):null;
 personDossierTemp.photo=d.photo?JSON.parse(JSON.stringify(d.photo)):null;
 renderPersonDossierLists();
}
function readPersonDossier(){
 syncPersonDossierInputs();
 let education=personDossierTemp.education.map(e=>({id:e.id||'E'+Date.now()+Math.random().toString(36).slice(2,6),level:e.level||'',institution:e.institution||'',specialty:e.specialty||'',degree:e.degree||'',year:e.year||'',file:e.file||null}));
 let certificates=personDossierTemp.certs.map(c=>({id:c.id||'C'+Date.now()+Math.random().toString(36).slice(2,6),name:c.name||'',type:c.type||'',issuer:c.issuer||'',issueDate:c.issueDate||'',expiryDate:c.expiryDate||'',file:c.file||null}));
 let languages=personDossierTemp.languages.map(l=>({id:l.id||'L'+Date.now()+Math.random().toString(36).slice(2,6),language:l.language||'',level:l.level||''}));
 let workExperience=personDossierTemp.work.map(w=>({id:w.id||'W'+Date.now()+Math.random().toString(36).slice(2,6),company:w.company||'',position:w.position||'',start:w.start||'',end:w.end||'',description:w.description||''}));
 return {
  birthDate:$('personBirthDate').value,birthPlace:$('personBirthPlace').value.trim(),citizenship:$('personCitizenship').value.trim(),
  marital:$('personMarital').value,address:$('personAddress').value.trim(),phone:$('personPhone').value.trim(),email:$('personEmail').value.trim(),
  totalExp:Number($('personTotalExp').value)||0,companyExp:Number($('personCompanyExp').value)||0,
  about:$('personAbout').value.trim(),skills:$('personSkills').value.trim(),notes:$('personNotes').value.trim(),
  education,certificates,languages,workExperience,idCard:personDossierTemp.idCard,photo:personDossierTemp.photo
 };
}

const baseResetPersonModal=resetPersonModal;
resetPersonModal=function(){
 editPersonId=null;
 baseResetPersonModal();
 resetPersonDossier();
 document.querySelectorAll('#personModal input, #personModal select, #personModal textarea').forEach(el=>el.disabled=false);
 document.querySelectorAll('#personModal .qual-remove, #personModal #addPersonEducation, #personModal #addPersonCert, #personModal #addPersonLanguage, #personModal #addPersonWork').forEach(el=>el.classList.remove('hidden'));
};
const baseEditPerson=editPerson;
editPerson=function(id){
 let x=state.people.find(v=>v.id===id);if(!x)return;
 editPersonId=id;
 $('personNameInput').value=x.name;$('personIinInput').value=x.iin;$('personBranchInput').value=x.branch;$('personOrgInput').value=x.org||orgOfBranch(x.branch);$('personPositionInput').value=x.position;$('personDepartmentInput').value=x.department||'';$('personRoleInput').value=x.role;$('personPasswordInput').value=x.password;$('personAccessInput').value=String(x.portal);$('personCardInput').value=x.cardNumber||'';
 fillPersonDossierFields(x.dossier);
 $('personModal').querySelector('h3').textContent='Карточка физического лица';
 $('createPerson').textContent='Сохранить';
 let editable=canManage();
 $('createPerson').classList.toggle('hidden',!editable);
 document.querySelectorAll('#personModal input, #personModal select, #personModal textarea').forEach(el=>{
  if(el.classList.contains('btn')||el.classList.contains('close'))return;
  if(!editable && el.id!=='personPhotoFile' && el.id!=='personIdCardFile') el.disabled=true;
 });
 document.querySelectorAll('#personModal .qual-remove, #personModal #addPersonEducation, #personModal #addPersonCert, #personModal #addPersonLanguage, #personModal #addPersonWork').forEach(el=>el.classList.toggle('hidden',!editable));
 if(editable) openModal('personModal');
 else { closeAllModalsExcept('personModal'); $('personModal').classList.add('show'); }
};
window.viewPersonCard=function(id){
 editPerson(id);
};
const baseSavePerson=savePerson;
savePerson=function(){
 if(!canManage())return toast('Доступно только директору');
 let n=$('personNameInput').value.trim(),iin=$('personIinInput').value.trim(),b=$('personBranchInput').value,org=$('personOrgInput').value||orgOfBranch(b),dept=$('personDepartmentInput').value,r=$('personRoleInput').value,p=$('personPasswordInput').value,access=$('personAccessInput').value==='true',card=$('personCardInput').value.trim();
 if(!n||iin.length!==12||!b)return toast('Заполните ФИО, ИИН и филиал');
 if(access&&!p)return toast('Укажите пароль');
 let dossier=readPersonDossier();
 if(editPersonId){
  let x=state.people.find(v=>v.id===editPersonId);
  Object.assign(x,{name:n,iin,branch:b,org,department:dept,position:$('personPositionInput').value,role:r,password:p,portal:access,cardNumber:card,dossier});
  log('Справочник',n,'Изменены данные пользователя',b);
 }else{
  state.people.push({id:'P'+Date.now(),name:n,iin,branch:b,org,department:dept,position:$('personPositionInput').value,role:r,password:p,portal:access,cardNumber:card,dossier});
  log('Справочник',n,`Создан пользователь: ${r}`,b);
 }
 editPersonId=null;save();closeModal('personModal');fillCommon();renderAll();
};

$bind('createPerson','onclick',savePerson);
if($('createPersonBtn'))$('createPersonBtn').onclick=function(){resetPersonModal();openModal('personModal');};
$bind('addPersonEducation','onclick',addPersonEducation);
$bind('addPersonCert','onclick',addPersonCert);
$bind('addPersonLanguage','onclick',addPersonLanguage);
$bind('addPersonWork','onclick',addPersonWork);
$('personEducationList').addEventListener('change',e=>{
 if(e.target.classList.contains('qual-edu-file')&&e.target.files[0]){syncPersonDossierInputs();let i=Number(e.target.dataset.index),f=e.target.files[0];readFileBase64(f,d=>{personDossierTemp.education[i].file={name:f.name,type:f.type,data:d};renderPersonDossierLists();toast('Файл прикреплён');});}
});
$('personCertsList').addEventListener('change',e=>{
 if(e.target.classList.contains('qual-cert-file')&&e.target.files[0]){syncPersonDossierInputs();let i=Number(e.target.dataset.index),f=e.target.files[0];readFileBase64(f,d=>{personDossierTemp.certs[i].file={name:f.name,type:f.type,data:d};renderPersonDossierLists();toast('Файл прикреплён');});}
});
$('personIdCardFile').addEventListener('change',e=>{if(e.target.files[0]){let f=e.target.files[0];readFileBase64(f,d=>{personDossierTemp.idCard={name:f.name,type:f.type,data:d};renderPersonDossierLists();toast('Удостоверение личности прикреплено');});}});
$('personPhotoFile').addEventListener('change',e=>{if(e.target.files[0]){let f=e.target.files[0];if(!f.type.startsWith('image/'))return toast('Выберите изображение');readFileBase64(f,d=>{personDossierTemp.photo={name:f.name,type:f.type,data:d};renderPersonDossierLists();toast('Фото прикреплено');});}});

const oldRenderPeople=renderPeople;
renderPeople=function(){
 let q=$('peopleSearch').value.toLowerCase(),b=$('peopleBranch').value,o=$('peopleOrg').value;
 let r=visible(state.people).filter(x=>(!q||`${x.name} ${x.iin} ${x.position} ${x.cardNumber||''}`.toLowerCase().includes(q))&&(!b||x.branch===b)&&(!o||x.org===o));
 $('peopleTable').innerHTML=r.map(x=>{
  let d=x.department?state.departments.find(dep=>dep.id===x.department):null;
  let photoUrl=x.dossier&&x.dossier.photo&&x.dossier.photo.data?x.dossier.photo.data:null;
  let photo=photoUrl?`<img src="${esc(photoUrl)}" class="people-table-photo" alt="">`:'<span class="people-table-photo" style="display:inline-flex;align-items:center;justify-content:center;color:#64748b;font-size:12px">👤</span>';
  return`<tr><td>${photo}</td><td><b>${esc(x.name)}</b><br><small>Логин: ${esc(x.name)}</small></td><td>${esc(x.iin)}</td><td>${esc(x.cardNumber||'—')}</td><td>${esc(x.branch)}<br><small>${esc(orgName(x.branch))}</small></td><td>${esc(d?d.name:'—')}</td><td>${esc(x.position||'—')}</td><td>${esc(x.role)}</td><td><span class="status ${x.portal?'status-green':'status-yellow'}">${x.portal?'Разрешен':'Нет доступа'}</span></td><td>${canManage()?`<button class="btn btn-light btn-sm" onclick="editPerson('${x.id}')">Карточка</button> <button class="btn btn-light btn-sm" onclick="password('${x.id}')">Пароль</button> <button class="btn btn-light btn-sm" onclick="toggleUser('${x.id}')">${x.portal?'Отключить':'Включить'}</button> <button class="btn btn-danger btn-sm" onclick="deletePerson('${x.id}')">Удалить</button>`:`<button class="btn btn-light btn-sm" onclick="viewPersonCard('${x.id}')">Просмотр</button>`}</td></tr>`
 }).join('');
};

let peopleSkudPreviewRecords=[];
function peopleSkudOpenModal(){
 if(!canManage())return toast('Недостаточно прав');
 if($('peopleSkudBranch') && state.branches.length && !$('peopleSkudBranch').value) $('peopleSkudBranch').value=state.branches[0].name;
 $('peopleSkudPreviewWrap').style.display='none';
 $('peopleSkudApplyBtn').classList.add('hidden');
 $('peopleSkudStatus').textContent='Нажмите «Загрузить», чтобы получить сотрудников из HikCentral.';
 openModal('peopleSkudModal');
}
async function peopleSkudApi(path,query={}){
 const qp=new URLSearchParams(query).toString();
 const res=await fetch('/api'+path+(qp?'?'+qp:''));
 if(!res.ok){const txt=await res.text();throw new Error(txt||'Ошибка '+res.status);}
 return res.json();
}
async function peopleSkudTest(){
 const status=$('peopleSkudStatus');status.textContent='Проверка связи с HikCentral...';
 try{const data=await peopleSkudApi('/test');status.textContent='Связь установлена. Ответ: '+JSON.stringify(data.response).slice(0,200);}catch(e){status.textContent='Ошибка связи: '+e.message;}
}
function peopleSkudMatch(rec,matchBy){
 let key=matchBy==='cardNumber'?rec.cardNo:matchBy==='iin'?rec.personId:rec.personName;
 if(matchBy==='cardNumber')return state.people.find(x=>x.cardNumber && x.cardNumber===key);
 if(matchBy==='iin')return state.people.find(x=>x.iin===key);
 return state.people.find(x=>x.name.trim().toLowerCase()===key.trim().toLowerCase());
}
async function peopleSkudLoad(){
 const status=$('peopleSkudStatus');status.textContent='Загрузка сотрудников из HikCentral...';
 peopleSkudPreviewRecords=[];
 try{
  const data=await peopleSkudApi('/people-sync');
  const records=data.people||[];
  const matchBy=$('peopleSkudMatchBy').value;
  const defaultBranch=$('peopleSkudBranch').value||state.branches[0]?.name||'Центральный офис';
  const matched=records.map(rec=>{
   let p=peopleSkudMatch(rec,matchBy);
   return Object.assign({},rec,{matched:p,action:p?'update':'create',targetBranch:p?p.branch:defaultBranch});
  });
  peopleSkudPreviewRecords=matched;
  peopleSkudRenderPreview(matched);
  $('peopleSkudPreviewWrap').style.display='block';
  if(matched.length)$('peopleSkudApplyBtn').classList.remove('hidden');
  status.textContent=`Получено: ${records.length}. Будет создано: ${matched.filter(x=>x.action==='create').length}, обновлено: ${matched.filter(x=>x.action==='update').length}.`;
 }catch(e){status.textContent='Ошибка загрузки: '+e.message;}
}
function peopleSkudRenderPreview(records){
 let html='<table class="people-skud-table"><thead><tr><th>Фото</th><th>ФИО</th><th>ИИН</th><th>Карта</th><th>Подразделение</th><th>Статус</th></tr></thead><tbody>';
 records.forEach(r=>{
  let photo=r.photo?`<img src="${esc(r.photo)}" class="people-skud-photo" alt="">`:'<span class="people-skud-photo" style="display:flex;align-items:center;justify-content:center;color:#64748b;font-size:16px">👤</span>';
  let cls=r.action==='create'?'people-skud-new':'people-skud-update';
  html+=`<tr class="${cls}"><td>${photo}</td><td><b>${esc(r.personName)}</b></td><td>${esc(r.personId)}</td><td>${esc(r.cardNo||'—')}</td><td>${esc(r.department||'—')}</td><td>${r.action==='create'?'Создать':'Обновить'}</td></tr>`;
 });
 html+='</tbody></table>';
 $('peopleSkudPreview').innerHTML=html||'<div class="empty">Нет данных</div>';
}
function peopleSkudApply(){
 if(!peopleSkudPreviewRecords.length)return;
 if(!canManage())return toast('Недостаточно прав');
 const matchBy=$('peopleSkudMatchBy').value;
 const defaultBranch=$('peopleSkudBranch').value||state.branches[0]?.name||'Центральный офис';
 const defaultOrg=state.branches.find(br=>br.name===defaultBranch)?.org||'O1';
 let created=0,updated=0;
 peopleSkudPreviewRecords.forEach(rec=>{
  let dept=state.departments.find(d=>d.name===rec.department);
  if(!dept && rec.department){
   dept={id:'D'+Date.now()+Math.random().toString(36).slice(2,6),name:rec.department,branch:defaultBranch,org:defaultOrg};
   state.departments.push(dept);
  }
  let p=rec.matched;
  if(p){
   p.name=rec.personName;
   p.iin=rec.personId;
   p.cardNumber=rec.cardNo;
   if(rec.photo){
    if(!p.dossier)p.dossier={};
    p.dossier.photo={name:'photo.jpg',type:'image/jpeg',data:rec.photo};
   }
   if(dept)p.department=dept.id;
   updated++;
  }else{
   const dossier=rec.photo?{photo:{name:'photo.jpg',type:'image/jpeg',data:rec.photo}}:{};
   state.people.push({id:'P'+Date.now()+Math.random().toString(36).slice(2,6),name:rec.personName,iin:rec.personId,branch:defaultBranch,org:defaultOrg,position:'',department:dept?dept.id:'',role:'Без доступа',password:'',portal:false,cardNumber:rec.cardNo||'',dossier});
   created++;
  }
 });
 save();
 renderAll();
 closeModal('peopleSkudModal');
 log('Физические лица','Синхронизация из СКУД',`Создано: ${created}, обновлено: ${updated}`,user.branch);
 toast(`Синхронизация завершена: ${created} создано, ${updated} обновлено`);
}

if($('timesheetSkudBtn')) $('timesheetSkudBtn').onclick = tsSkudOpenModal;
if($('tsSkudTestBtn')) $('tsSkudTestBtn').onclick = tsSkudTest;
if($('tsSkudLoadBtn')) $('tsSkudLoadBtn').onclick = tsSkudLoad;
if($('tsSkudApplyBtn')) $('tsSkudApplyBtn').onclick = tsSkudApply;
if($('peopleSkudBtn')) $('peopleSkudBtn').onclick = peopleSkudOpenModal;
if($('peopleSkudTestBtn')) $('peopleSkudTestBtn').onclick = peopleSkudTest;
if($('peopleSkudLoadBtn')) $('peopleSkudLoadBtn').onclick = peopleSkudLoad;
if($('peopleSkudApplyBtn')) $('peopleSkudApplyBtn').onclick = peopleSkudApply;
