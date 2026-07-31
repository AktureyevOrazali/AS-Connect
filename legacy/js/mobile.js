// QyzmetFlow — Mobile companion controller
// Reuses state, save, log, canAdvance, canReject, advanceDoc, rejectDoc, status, done, etc. from js/app.js + js/extend.js

(function(){
'use strict';

const m=id=>document.getElementById(id);
let mUser=null, mPage='tasks', mCreateType='letter';

const mStatusClass=s=>{
  if(s==='Отклонено'||s==='Отозван') return 'm-card-status-red';
  if(done(s)||s==='Завершен') return 'm-card-status-green';
  if(s?.includes('Подписано')||s?.includes('Передано')||s==='В отпуске') return 'm-card-status-blue';
  return 'm-card-status-yellow';
};

let mToastTimer=null;
const mToast=t=>{
  const el=m('mToast');
  if(!el)return;
  clearTimeout(mToastTimer);
  el.textContent=t;
  el.classList.add('show');
  mToastTimer=setTimeout(()=>{
    el.classList.remove('show');
  },2200);
};

const mEscape=s=>String(s||'').replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;').replace(/"/g,'&quot;');

const mBranchOptions=()=>{
  const list = allScope() ? state.branches.map(b=>b.name) : [mUser.branch];
  return list.map(b=>`<option value="${mEscape(b)}">${mEscape(b)}</option>`).join('');
};

const mPeopleOptions=()=>{
  return visible(state.people).map(p=>`<option value="${mEscape(p.id)}">${mEscape(p.name)} · ${mEscape(p.branch)}</option>`).join('');
};

const mCatalogOptions=()=>{
  return state.catalog.map(c=>`<option value="${mEscape(c.id)}">${mEscape(c.name)} · ${mEscape(c.group)}</option>`).join('');
};

const mInitials=name=>String(name||'').split(/\s+/).map(x=>x[0]).join('').slice(0,2).toUpperCase();

const mShowPage=page=>{
  mPage=page;
  ['tasks','docs','create','profile','meetings','checkIn'].forEach(p=>{
    m('mPage'+p.charAt(0).toUpperCase()+p.slice(1)).classList.toggle('hidden', p!==page);
  });
  document.querySelectorAll('.m-nav-item').forEach(btn=>{
    btn.classList.toggle('active', btn.dataset.page===page);
  });
  if(page==='checkIn'){ renderCheckIn(); }
  window.scrollTo(0,0);
};
window.mShowPage=mShowPage;

const mBuildAllDocs=()=>{
  const docs=[];
  visible(state.letters).forEach(x=>docs.push({type:'letters', t:'Письмо', icon:'✉', x}));
  visible(state.advances).forEach(x=>docs.push({type:'advances', t:'Аванс', icon:'₸', x}));
  visible(state.leaves).forEach(x=>docs.push({type:'leaves', t:'Заявление', icon:'◷', x}));
  visible(state.trips).forEach(x=>docs.push({type:'trips', t:'Командировка', icon:'✈', x}));
  if(Array.isArray(state.hrChanges)){
    visible(state.hrChanges).forEach(x=>docs.push({type:'hrChanges', t:'HR', icon:'♜', x}));
  }
  return docs.sort((a,b)=>b.x.date.localeCompare(a.x.date));
};

const mBuildActionDocs=()=>{
  return mBuildAllDocs().filter(d=>canAdvance(d.type,d.x)||canReject(d.type,d.x));
};

const mDocAmount=(type,x)=>{
  if(type==='letters'||type==='advances') return money(x.amount);
  if(type==='trips') return money(tripTotal(x));
  if(type==='hrChanges') return money(salaryTotal(x.newSalary,x.newBonus));
  return '—';
};

const mDocSubtitle=(type,x)=>{
  const p=person(x.person).name;
  if(type==='letters') return `${p} · ${x.branch}`;
  if(type==='advances') return `${p} · ${x.branch}`;
  if(type==='leaves') return `${p} · ${x.branch}`;
  if(type==='trips') return `${x.branch} · ${x.destination||x.title||''}`;
  if(type==='hrChanges') return `${p} · ${x.branch}`;
  return x.branch;
};

const mDocDetails=(type,x)=>{
  const rows=[];
  const p=person(x.person).name;
  rows.push(['Статус', `<span class="m-pill ${mStatusClass(status(type,x))}">${status(type,x)}</span>`]);
  rows.push(['Номер', x.number]);
  rows.push(['Дата', dateRu(x.date)]);
  rows.push(['Филиал', x.branch]);
  if(type==='letters'){
    rows.push(['Автор', p]);
    rows.push(['Вид расхода', cat(x.cat).name]);
    rows.push(['Сумма', money(x.amount)]);
    rows.push(['Тема', x.subject]);
    if(x.text) rows.push(['Содержание', x.text]);
  } else if(type==='advances'){
    rows.push(['Сотрудник', p]);
    rows.push(['Цель', cat(x.cat).name]);
    rows.push(['Сумма', money(x.amount)]);
    rows.push(['Использовано', money(x.used||0)]);
    rows.push(['Остаток', money(Math.max(0,(x.amount||0)-(x.used||0)))]);
    rows.push(['Срок отчета', dateRu(x.due)]);
    if(x.comment) rows.push(['Комментарий', x.comment]);
  } else if(type==='leaves'){
    rows.push(['Сотрудник', p]);
    rows.push(['Вид', x.type]);
    rows.push(['Период', `${dateRu(x.start)} – ${dateRu(x.end)}`]);
    rows.push(['Дней', days(x.start,x.end)]);
    if(x.reason) rows.push(['Причина', x.reason]);
  } else if(type==='trips'){
    rows.push(['Место назначения', x.destination||x.title||'—']);
    rows.push(['Цель', x.title||x.purpose||'—']);
    rows.push(['Период', `${dateRu(x.start)} – ${dateRu(x.end)}`]);
    rows.push(['Сотрудников', Array.isArray(x.people)?x.people.length:0]);
    rows.push(['Сумма', money(tripTotal(x))]);
  } else if(type==='hrChanges'){
    rows.push(['Сотрудник', p]);
    rows.push(['Старое итого', money(salaryTotal(x.oldSalary,x.oldBonus))]);
    rows.push(['Новое итого', money(salaryTotal(x.newSalary,x.newBonus))]);
    rows.push(['Дата действия', dateRu(x.effective)]);
    if(x.reason) rows.push(['Основание', x.reason]);
  }
  if(x.rejected && x.reason) rows.push(['Причина отклонения', `<span style="color:var(--m-danger)">${x.reason}</span>`]);
  return rows.map(r=>`<div class="m-detail-row"><div><span>${r[0]}</span><b>${r[1]}</b></div></div>`).join('');
};

const mCardHtml=(d,actions=true)=>{
  const s=status(d.type,d.x);
  const canA=canAdvance(d.type,d.x);
  const canR=canReject(d.type,d.x);
  const expanded = d.x._mExpanded ? 'expanded' : '';
  const btns = [];
  if(actions && canA) btns.push(`<button type="button" class="m-btn m-btn-primary" onclick="mobileAdvance('${d.type}','${d.x.id}')">Подписать</button>`);
  if(actions && canR) btns.push(`<button type="button" class="m-btn m-btn-danger" onclick="mobileReject('${d.type}','${d.x.id}')">Отклонить</button>`);
  btns.push(`<button type="button" class="m-btn m-btn-light" onclick="mobileView('${d.type}','${d.x.id}')">Посмотреть</button>`);
  const btnClass = btns.length === 3 ? 'm-card-actions three' : 'm-card-actions';
  return `
  <div class="m-card ${expanded}" id="m-card-${d.type}-${d.x.id}">
    <div class="m-card-header" onclick="mobileToggleCard('${d.type}','${d.x.id}')">
      <div class="m-card-row">
        <span class="m-card-type">${d.icon} ${d.t}</span>
        <span class="m-card-status ${mStatusClass(s)}">${s}</span>
      </div>
      <div class="m-card-title">${d.x.number}</div>
      <div class="m-card-meta">${mDocSubtitle(d.type,d.x)}</div>
      ${d.type!=='leaves'?`<div class="m-card-amount">${mDocAmount(d.type,d.x)}</div>`:''}
    </div>
    <div class="m-card-body">
      <div class="m-card-detail">${mDocDetails(d.type,d.x)}</div>
      <div class="${btnClass}">${btns.join('')}</div>
    </div>
  </div>`;
};

const renderTasks=()=>{
  const docs=mBuildActionDocs();
  m('mNotifyBadge').textContent=docs.length;
  m('mNotifyBadge').style.display=docs.length?'grid':'none';
  m('mTasksScope').textContent=allScope()?'Все филиалы':'Филиал «'+mUser.branch+'»';
  const list=m('mTasksList');
  if(!docs.length){
    list.innerHTML=`<div class="m-empty"><div class="m-empty-icon">☕</div><p>Нет задач на согласование</p></div>`;
  } else {
    list.innerHTML=docs.map(d=>mCardHtml(d,true)).join('');
  }
  renderStats();
};

const renderStats=()=>{
  const all=mBuildAllDocs();
  const tasks=mBuildActionDocs().length;
  m('mStats').innerHTML=`
    <div class="m-stat"><b>${tasks}</b><span>На действии</span></div>
    <div class="m-stat"><b>${all.length}</b><span>Всего документов</span></div>`;
};

const mMeetingStatusClass=s=>{
  if(s==='Утвержден') return 'm-card-status-green';
  if(s==='Отменен') return 'm-card-status-red';
  return 'm-card-status-yellow';
};

const mAgendaStatusClass=st=>{
  if(st==='done') return 'm-card-status-green';
  if(st==='overdue') return 'm-card-status-red';
  return 'm-card-status-yellow';
};
const mAgendaStatusLabel=st=> st==='done'?'Выполнено':st==='overdue'?'Просрочено':'В работе';

const renderMeetingsMobile=()=>{
  const q=(m('mMeetingSearch')?.value||'').toLowerCase();
  const s=m('mMeetingStatus')?.value||'';
  const all=visible(state.meetings);
  let meetings=all.filter(x=>(!q||`${x.number} ${x.subject} ${x.place}`.toLowerCase().includes(q))&&(!s||x.status===s)).sort((a,b)=>b.date.localeCompare(a.date));
  const total=all.length;
  const approved=all.filter(x=>x.status==='Утвержден').length;
  const cancelled=all.filter(x=>x.status==='Отменен').length;
  let overdueTasks=0;
  all.forEach(mt=>mt.agenda.forEach(a=>{ if(meetingAgendaStatus(a)==='overdue') overdueTasks++; }));
  m('mMeetingStats').innerHTML=`
    <div class="m-stat"><b>${total}</b><span>Всего</span></div>
    <div class="m-stat"><b>${approved}</b><span>Утверждено</span></div>
    <div class="m-stat"><b>${cancelled}</b><span>Отменено</span></div>
    <div class="m-stat"><b>${overdueTasks}</b><span>Просрочено</span></div>`;
  const list=m('mMeetingsList');
  if(!meetings.length){
    list.innerHTML=`<div class="m-empty"><div class="m-empty-icon">📋</div><p>Нет протоколов</p></div>`;
    return;
  }
  list.innerHTML=meetings.map(x=>{
    const expanded=x._mExpanded?'expanded':'';
    const agendaHtml=x.agenda.map((a,i)=>{
      const st=meetingAgendaStatus(a);
      const label=mAgendaStatusLabel(st);
      const cls=mAgendaStatusClass(st);
      const canToggle=canManageMeeting(x);
      return `<div class="m-agenda-item">
        <div class="m-agenda-title">${mEscape(a.title)}</div>
        <div class="m-agenda-meta">Ответственный: ${mEscape(person(a.responsible).name)} · Срок: ${dateRu(a.deadline)}</div>
        ${a.decision?`<div class="m-agenda-decision">Решение: ${mEscape(a.decision)}</div>`:''}
        <div class="m-agenda-footer">
          <span class="m-pill ${cls}">${label}</span>
          ${canToggle?`<button type="button" class="m-btn m-btn-light" onclick="event.stopPropagation();mobileToggleMeetingTask('${x.id}',${i})">${st==='done'?'Вернуть':'Выполнено'}</button>`:''}
        </div>
      </div>`;
    }).join('');
    const participantsHtml=x.participants.map(pid=>`<li>${mEscape(person(pid).name)} · ${mEscape(person(pid).branch)}</li>`).join('');
    return `
    <div class="m-card ${expanded}" id="m-meeting-${x.id}">
      <div class="m-card-header" onclick="mobileToggleMeeting('${x.id}')">
        <div class="m-card-row">
          <span class="m-card-type">📝 Протокол</span>
          <span class="m-card-status ${mMeetingStatusClass(x.status)}">${x.status}</span>
        </div>
        <div class="m-card-title">${mEscape(x.number)}</div>
        <div class="m-card-meta">${dateRu(x.date)} · ${mEscape(x.branch)}</div>
        <div class="m-card-amount" style="font-size:14px;font-weight:600">${mEscape(x.subject)}</div>
      </div>
      <div class="m-card-body">
        <div class="m-card-detail">
          <div class="m-detail-row"><div><span>Место</span><b>${mEscape(x.place)}</b></div><div><span>Председатель</span><b>${mEscape(person(x.chair).name)}</b></div></div>
          <div class="m-detail-row"><div><span>Секретарь</span><b>${mEscape(person(x.secretary).name)}</b></div><div><span>Тема</span><b>${mEscape(x.subject)}</b></div></div>
        </div>
        <div class="m-section-title">Участники</div>
        <ul class="m-meeting-list">${participantsHtml}</ul>
        <div class="m-section-title">Повестка и задачи</div>
        <div class="m-agenda-list">${agendaHtml}</div>
      </div>
    </div>`;
  }).join('');
};

window.mobileToggleMeeting=(id)=>{
  const x=state.meetings.find(mt=>mt.id===id); if(!x) return;
  x._mExpanded=!x._mExpanded;
  const card=m('m-meeting-'+id);
  if(card) card.classList.toggle('expanded', x._mExpanded);
};

window.mobileToggleMeetingTask=(meetingId,idx)=>{
  if(!mUser) return;
  const mt=state.meetings.find(m=>m.id===meetingId);
  if(!mt || !canManageMeeting(mt)) return mToast('Действие недоступно');
  const a=mt.agenda[idx]; if(!a) return;
  a.status=(a.status==='Выполнено'?'В работе':'Выполнено');
  log('Протокол собрания',mt.number,(a.status==='Выполнено'?'Задача выполнена: ':'Задача возвращена в работу: ')+a.title,mt.branch);
  save();
  renderMeetingsMobile();
};

const renderDocs=()=>{
  const q=(m('mDocSearch').value||'').toLowerCase();
  const t=m('mDocType').value;
  let docs=mBuildAllDocs().filter(d=>{
    const matchType=!t || d.type===t;
    const matchQ=!q || `${d.x.number} ${person(d.x.person).name} ${d.x.branch}`.toLowerCase().includes(q);
    return matchType && matchQ;
  });
  const list=m('mDocsList');
  if(!docs.length){
    list.innerHTML=`<div class="m-empty"><div class="m-empty-icon">📂</div><p>Нет документов</p></div>`;
  } else {
    list.innerHTML=docs.map(d=>mCardHtml(d,true)).join('');
  }
};

const renderCreate=()=>{
  const container=m('mCreateForm');
  if(mCreateType==='letter'){
    container.innerHTML=`
      <div class="m-form">
        <div class="m-field"><label>Автор</label><select id="mLetterPerson">${mPeopleOptions()}</select></div>
        <div class="m-field"><label>Филиал</label><select id="mLetterBranch">${mBranchOptions()}</select></div>
        <div class="m-field"><label>Вид расхода</label><select id="mLetterCatalog">${mCatalogOptions()}</select></div>
        <div class="m-field"><label>Сумма</label><input id="mLetterAmount" type="number" placeholder="0"></div>
        <div class="m-field"><label>Тема</label><input id="mLetterSubject" placeholder="Тема письма"></div>
        <div class="m-field"><label>Содержание</label><textarea id="mLetterText" placeholder="Краткое содержание"></textarea></div>
        <div class="m-form-actions"><button type="button" class="m-btn m-btn-primary m-btn-block m-btn-lg" onclick="createMobileLetter()">Создать и отправить</button></div>
      </div>`;
    m('mLetterPerson').onchange=e=>{ m('mLetterBranch').value=person(e.target.value).branch; };
  } else {
    container.innerHTML=`
      <div class="m-form">
        <div class="m-field"><label>Сотрудник</label><select id="mLeavePerson">${mPeopleOptions()}</select></div>
        <div class="m-field"><label>Филиал</label><select id="mLeaveBranch">${mBranchOptions()}</select></div>
        <div class="m-field"><label>Вид</label><select id="mLeaveType"><option>Ежегодный трудовой отпуск</option><option>Отпуск без содержания</option><option>Отгул</option></select></div>
        <div class="m-field"><label>Начало</label><input id="mLeaveStart" type="date" value="2026-07-21"></div>
        <div class="m-field"><label>Окончание</label><input id="mLeaveEnd" type="date" value="2026-07-21"></div>
        <div class="m-field"><label>Причина</label><textarea id="mLeaveReason" placeholder="Причина отсутствия"></textarea></div>
        <div class="m-form-actions"><button type="button" class="m-btn m-btn-primary m-btn-block m-btn-lg" onclick="createMobileLeave()">Создать и отправить</button></div>
      </div>`;
    m('mLeavePerson').onchange=e=>{ m('mLeaveBranch').value=person(e.target.value).branch; };
  }
};

const renderProfile=()=>{
  m('mAvatar').textContent=mInitials(mUser.name);
  m('mProfileName').textContent=mUser.name;
  m('mProfileMeta').textContent=`${mUser.role} · ${mUser.branch}`;
  m('mScopeBox').textContent=allScope()?'Доступны все филиалы и организации':'Только филиал «'+mUser.branch+'»';
  const audit=(allScope()?state.audit:state.audit.filter(x=>x.branch===mUser.branch)).slice(0,8);
  const html=audit.map(x=>`
    <div class="m-card" style="margin-bottom:10px">
      <div class="m-card-header" style="cursor:default">
        <div class="m-card-title" style="font-size:14px">${x.action}</div>
        <div class="m-card-meta">${x.user} · ${x.role} · ${x.branch}</div>
        <div class="m-card-meta">${x.date}</div>
      </div>
    </div>`).join('');
  m('mProfileAudit').innerHTML=html || '<div class="m-empty">Нет записей</div>';
};

let mCheckInTab='checkin', mCurrentPos=null, mMap=null, mMapMarkers=[];

const mTodayStr=()=>{const d=new Date();return `${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,'0')}-${String(d.getDate()).padStart(2,'0')}`;};
const mNowStr=()=>{const d=new Date();return String(d.getHours()).padStart(2,'0')+':'+String(d.getMinutes()).padStart(2,'0');};

const mFormatGeo=(pos)=>{
  if(!pos)return '';
  return `${pos.lat.toFixed(5)}, ${pos.lng.toFixed(5)} (±${Math.round(pos.accuracy)} м)`;
};

const mGetUserGeo=(onOk,onErr)=>{
  if(!('geolocation' in navigator)) return onErr('Геолокация не поддерживается');
  navigator.geolocation.getCurrentPosition(
    pos=>onOk({lat:pos.coords.latitude,lng:pos.coords.longitude,accuracy:pos.coords.accuracy,time:new Date().toISOString()}),
    err=>onErr(err?.message||'Не удалось определить местоположение'),
    {enableHighAccuracy:true,timeout:15000,maximumAge:0}
  );
};

const mUpdateCheckInUI=()=>{
  const coordsEl=m('mCheckInCoords');
  const errEl=m('mCheckInGeoError');
  const arrBtn=m('mArrivalBtn');
  const depBtn=m('mDepartureBtn');
  if(!mCurrentPos){
    coordsEl.textContent='';
    arrBtn.disabled=true;depBtn.disabled=true;
    return;
  }
  coordsEl.textContent='Координаты: '+mFormatGeo(mCurrentPos);
  errEl.textContent='';
  arrBtn.disabled=false;depBtn.disabled=false;
};

const mRequireGeo=(onOk)=>{
  if(!('geolocation' in navigator)){
    m('mCheckInGeoError').textContent='Геолокация не поддерживается устройством';
    return;
  }
  m('mCheckInInfo').textContent='Определение местоположения...';
  mGetUserGeo(
    pos=>{mCurrentPos=pos;mUpdateCheckInUI();m('mCheckInInfo').textContent='Местоположение определено. Можно отметить приход или уход.';if(onOk)onOk(pos);},
    err=>{
      m('mCheckInInfo').textContent='Для отметок прихода/ухода требуется геолокация.';
      m('mCheckInGeoError').textContent='Ошибка геолокации: '+err+'. Разрешите доступ к местоположению и нажмите «Обновить местоположение».';
    }
  );
};

const mLoadCheckInHistory=()=>{
  if(!mUser)return [];
  const recs=(state.timesheetRecords||[]).filter(r=>r.personId===mUser.id && r.geo && r.geo.length);
  return recs.flatMap(r=>r.geo.map(g=>Object.assign({},g,{date:r.date}))).sort((a,b)=>b.time.localeCompare(a.time));
};

const mRenderCheckInHistory=()=>{
  const list=m('mCheckInHistory');
  const items=mLoadCheckInHistory().slice(0,20);
  if(!items.length){list.innerHTML='<div class="m-empty">Нет отметок</div>';return;}
  list.innerHTML=items.map(g=>`
    <div class="m-checkin-history-item">
      <div><b>${g.type==='arrival'?'Приход':'Уход'}</b> · ${g.date} ${g.time.slice(0,5)}</div>
      <div class="m-checkin-history-geo">${mFormatGeo(g)}</div>
    </div>`).join('');
};

const mDoCheckIn=(type)=>{
  if(!mUser)return mToast('Необходимо войти');
  if(!mCurrentPos)return mToast('Сначала определите геолокацию');
  const today=mTodayStr();
  let r=state.timesheetRecords.find(x=>x.personId===mUser.id&&x.date===today);
  if(!r){
    r={id:'TS'+Date.now()+Math.random().toString(36).slice(2,6),personId:mUser.id,date:today,arrival:'',departure:'',breaks:[],status:'work',note:'',geo:[]};
    state.timesheetRecords.push(r);
  }
  const time=mNowStr();
  r.geo=r.geo||[];
  r.geo.push({type,time,lat:mCurrentPos.lat,lng:mCurrentPos.lng,accuracy:mCurrentPos.accuracy,source:'mobile'});
  if(type==='arrival' && !r.arrival) r.arrival=time;
  if(type==='departure') r.departure=time;
  log('Табель',`${mUser.name} · ${today} · ${type==='arrival'?'Приход':'Уход'}`,'Отмечено через мобильное приложение',mUser.branch);
  save();
  mRenderCheckInHistory();
  mToast(type==='arrival'?'Приход отмечен':'Уход отмечен');
};

const renderCheckIn=()=>{
  if(!mUser)return;
  mCurrentPos=null;
  m('mCheckInInfo').textContent='Для отметок прихода/ухода требуется геолокация.';
  m('mCheckInCoords').textContent='';
  m('mCheckInGeoError').textContent='';
  m('mArrivalBtn').disabled=true;
  m('mDepartureBtn').disabled=true;
  mRenderCheckInHistory();
  mRequireGeo();
};

const mInitMap=()=>{
  if(mMap)return;
  if(typeof L==='undefined'){mToast('Карта недоступна');return;}
  const wrap=m('mMapWrap');
  if(!wrap)return;
  mMap=L.map(wrap).setView([43.2380,76.8829],12);
  L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png',{attribution:'© OpenStreetMap'}).addTo(mMap);
};

const mRenderMap=()=>{
  if(!mMap)mInitMap();
  if(!mMap)return;
  setTimeout(()=>mMap.invalidateSize(),60);
  mMapMarkers.forEach(x=>mMap.removeLayer(x));mMapMarkers=[];
  const items=mLoadCheckInHistory();
  if(!items.length){mToast('Нет отметок для отображения');return;}
  items.forEach(g=>{
    const marker=L.marker([g.lat,g.lng]).addTo(mMap);
    marker.bindPopup(`<b>${g.type==='arrival'?'Приход':'Уход'}</b><br>${g.date} ${g.time.slice(0,5)}<br>±${Math.round(g.accuracy)} м`);
    mMapMarkers.push(marker);
  });
  const group=L.featureGroup(mMapMarkers);mMap.fitBounds(group.getBounds().pad(0.2));
};

const mShowCheckInTab=(tab)=>{
  mCheckInTab=tab;
  document.querySelectorAll('#mCheckInTabs button').forEach(b=>b.classList.toggle('active',b.dataset.tab===tab));
  m('mCheckInPanel').classList.toggle('hidden',tab!=='checkin');
  m('mMapPanel').classList.toggle('hidden',tab!=='map');
  if(tab==='map'){ setTimeout(mRenderMap,50); }
};

const mobileRender=()=>{
  if(!mUser) return;
  renderTasks();
  renderDocs();
  renderMeetingsMobile();
  renderCreate();
  renderProfile();
  const badgeCount=mBuildActionDocs().length;
  m('mNotifyBadge').textContent=badgeCount;
  m('mNotifyBadge').style.display=badgeCount?'grid':'none';
};

window.mobileRender=mobileRender;

const mobileLogin=()=>{
  const u=state.people.find(x=>x.portal && x.name.toLowerCase()===m('mLoginName').value.trim().toLowerCase() && x.password===m('mLoginPassword').value);
  if(!u){
    m('mLoginError').textContent='Неверное ФИО, пароль или доступ отключен';
    return;
  }
  mUser=u;
  user=u; // shared global used by canAdvance/canReject
  m('mLoginScreen').classList.add('hidden');
  m('mobileApp').classList.remove('hidden');
  mobileRender();
  mShowPage('tasks');
  mToast('Добро пожаловать, '+u.name);
};

const mobileLogout=()=>{
  if(confirm('Выйти из портала?')) location.reload();
};

const mobileAdvance=(type,id)=>{
  if(!mUser) return;
  const x=state[type].find(v=>v.id===id);
  if(!canAdvance(type,x)) return mToast('Действие недоступно');
  advanceDoc(type,id);
  mToast(status(type,x));
};

const mobileReject=(type,id)=>{
  if(!mUser) return;
  const x=state[type].find(v=>v.id===id);
  if(!canReject(type,x)) return mToast('Действие недоступно');
  rejectDoc(type,id);
};

const mobileView=(type,id)=>{
  const x=state[type].find(v=>v.id===id);
  if(!x) return;
  const d={type,t:type==='letters'?'Письмо':type==='advances'?'Аванс':type==='leaves'?'Заявление':type==='trips'?'Командировка':'HR',icon:'',x};
  m('mModalTitle').textContent=x.number;
  m('mModalBody').innerHTML=`<div class="m-card-detail">${mDocDetails(type,x)}</div>`;
  const foot=[];
  if(canAdvance(type,x)) foot.push(`<button type="button" class="m-btn m-btn-primary" onclick="mobileAdvance('${type}','${id}');closeModal()">Подписать</button>`);
  if(canReject(type,x)) foot.push(`<button type="button" class="m-btn m-btn-danger" onclick="mobileReject('${type}','${id}');closeModal()">Отклонить</button>`);
  foot.push(`<button type="button" class="m-btn m-btn-light" onclick="closeModal()">Закрыть</button>`);
  m('mModalFoot').innerHTML=foot.join('');
  m('mModalBackdrop').classList.add('show');
};

window.mobileAdvance=mobileAdvance;
window.mobileReject=mobileReject;
window.mobileView=mobileView;
window.mobileToggleCard=(type,id)=>{
  const x=state[type].find(v=>v.id===id);
  x._mExpanded=!x._mExpanded;
  const card=m('m-card-'+type+'-'+id);
  if(card) card.classList.toggle('expanded', x._mExpanded);
};

window.closeModal=()=>{
  m('mModalBackdrop').classList.remove('show');
};

const createMobileLetter=()=>{
  if(!canCreate()) return mToast('Нет права создавать документы');
  const p=m('mLetterPerson').value,b=m('mLetterBranch').value,c=m('mLetterCatalog').value,a=+m('mLetterAmount').value,s=m('mLetterSubject').value.trim();
  if(!p||!b||!c||!a||!s) return mToast('Заполните поля');
  const n='СП-2026-'+String(150+state.letters.length).padStart(4,'0');
  state.letters.unshift({id:'L'+Date.now(),number:n,date:'2026-07-20',person:p,branch:b,cat:c,subject:s,text:m('mLetterText').value,amount:a,stage:0,rejected:false,reason:''});
  log('Служебное письмо',n,'Создано',b);
  save();
  mobileRender();
  mShowPage('tasks');
  mToast('Письмо создано');
};

const createMobileLeave=()=>{
  if(!canCreate()) return mToast('Нет права создавать документы');
  const p=m('mLeavePerson').value,b=m('mLeaveBranch').value,t=m('mLeaveType').value,start=m('mLeaveStart').value,end=m('mLeaveEnd').value;
  if(!p||!b||!start||!end) return mToast('Заполните поля');
  if(new Date(end)<new Date(start)) return mToast('Дата окончания раньше начала');
  const n='ЗО-2026-'+String(40+state.leaves.length).padStart(4,'0');
  state.leaves.unshift({id:'O'+Date.now(),number:n,date:'2026-07-20',person:p,branch:b,type:t,start,end,reason:m('mLeaveReason').value,stage:0});
  log('Заявление',n,'Создано',b);
  save();
  mobileRender();
  mShowPage('tasks');
  mToast('Заявление создано');
};

window.createMobileLetter=createMobileLetter;
window.createMobileLeave=createMobileLeave;

const mobileRestoreSession=()=>{
  let s=localStorage.getItem('aziaPortalUser');if(!s)return;
  try{let data=JSON.parse(s),u=state.people.find(x=>x.id===data.id&&x.portal);if(!u){localStorage.removeItem('aziaPortalUser');return}mUser=u;user=u;m('mLoginScreen').classList.add('hidden');m('mobileApp').classList.remove('hidden');mobileRender();mShowPage('tasks');mToast('С возвращением, '+u.name);}catch(e){localStorage.removeItem('aziaPortalUser');}
};

// Wire up UI
m('mLoginBtn').onclick=mobileLogin;
m('mLoginPassword').onkeydown=e=>{ if(e.key==='Enter') mobileLogin(); };
m('mLogoutBtn').onclick=mobileLogout;
m('mArrivalBtn').onclick=()=>mDoCheckIn('arrival');
m('mDepartureBtn').onclick=()=>mDoCheckIn('departure');
if(m('mRefreshGeoBtn'))m('mRefreshGeoBtn').onclick=()=>mRequireGeo();
document.querySelectorAll('#mCheckInTabs button').forEach(b=>b.onclick=()=>mShowCheckInTab(b.dataset.tab));
m('mModalClose').onclick=window.closeModal;
m('mCreateBtn').onclick=()=>mShowPage('create');
m('mNotifyBtn').onclick=()=>mShowPage('tasks');
m('mModalBackdrop').onclick=e=>{ if(e.target===m('mModalBackdrop')) window.closeModal(); };

const demoList=m('mDemoList');
if(demoList){
  const users=state.people.filter(p=>p.portal && p.password).slice(0,6);
  demoList.innerHTML=users.map(u=>`
    <button type="button" class="m-demo-item" data-name="${mEscape(u.name)}" data-pass="${mEscape(u.password)}">
      <b>${mEscape(u.name)}</b>
      <span>${mEscape(u.role)} · ${mEscape(u.branch)}</span>
    </button>`).join('');
  demoList.querySelectorAll('.m-demo-item').forEach(btn=>{
    btn.onclick=()=>{
      m('mLoginName').value=btn.dataset.name;
      m('mLoginPassword').value=btn.dataset.pass;
      mobileLogin();
    };
  });
}

document.querySelectorAll('.m-nav-item').forEach(btn=>{
  btn.onclick=()=>mShowPage(btn.dataset.page);
});

document.querySelectorAll('.m-type-select button').forEach(btn=>{
  btn.onclick=()=>{
    document.querySelectorAll('.m-type-select button').forEach(b=>b.classList.remove('active'));
    btn.classList.add('active');
    mCreateType=btn.dataset.form;
    renderCreate();
  };
});

m('mDocSearch').oninput=renderDocs;
m('mDocType').onchange=renderDocs;
m('mMeetingSearch').oninput=renderMeetingsMobile;
m('mMeetingStatus').onchange=renderMeetingsMobile;

// Override desktop toast/render so app.js functions update mobile UI without crashing
window.renderAll=mobileRender;
window.toast=mToast;

mobileRestoreSession();

})();
