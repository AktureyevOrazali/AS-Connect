const fs = require('fs');
const file = 'js/app.js';
let lines = fs.readFileSync(file, 'utf8').split('\n');

// line 38: add $bind helper after $ definition
const line38 = lines[37];
if (!line38.includes('$bind')) {
  lines[37] = line38.replace(
    "const $=id=>document.getElementById(id),",
    "const $=id=>document.getElementById(id),$bind=(id,evt,fn)=>{let e=$(id);if(e)e[evt]=fn;},"
  );
}

// Replace line 144 (1-indexed) with safe bindings
lines[143] = `
$bind('loginBtn','onclick',authenticate);$bind('loginPassword','onkeydown',e=>{if(e.key==='Enter')authenticate()});$bind('logoutBtn','onclick',()=>{if(confirm('Выйти из портала?')){localStorage.removeItem('aziaPortalUser');location.reload()}});$bind('menuBtn','onclick',()=>$('sidebar').classList.toggle('open'));document.querySelectorAll('.nav-item').forEach(x=>x.onclick=e=>{e.preventDefault();showPage(x.dataset.page)});document.querySelectorAll('[data-go]').forEach(x=>x.onclick=()=>showPage(x.dataset.go));document.querySelectorAll('[data-open]').forEach(x=>x.onclick=()=>openModal(x.dataset.open));if($('createPersonBtn'))$('createPersonBtn').onclick=()=>{resetPersonModal();openModal('personModal')};document.querySelectorAll('[data-close]').forEach(x=>x.onclick=()=>closeModal(x.dataset.close));
`.trim();

lines[144] = `
$bind('saveLetter','onclick',saveLetter);$bind('createAdvance','onclick',saveAdvance);$bind('createLeave','onclick',saveLeave);$bind('createPerson','onclick',savePerson);$bind('createCatalog','onclick',createCatalog);$bind('createBranch','onclick',createBranch);if($('createBranchBtn'))$('createBranchBtn').onclick=()=>{resetBranchModal();openModal('branchModal')};$bind('createDepartment','onclick',createDepartment);if($('createDepartmentBtn'))$('createDepartmentBtn').onclick=()=>{resetDepartmentModal();openModal('departmentModal')};$bind('buildReport','onclick',()=>buildReport(true));$bind('exportReport','onclick',csv);document.querySelectorAll('[data-period]').forEach(x=>x.onclick=()=>setPeriod(x.dataset.period));
`.trim();

lines[145] = `
['letterSearch','letterStatus','letterBranch'].forEach(id=>$bind(id,'oninput',renderLetters));['advanceSearch','advanceStatus','advanceBranch'].forEach(id=>$bind(id,'oninput',renderAdvances));['leaveSearch','leaveStatus','leaveBranch'].forEach(id=>$bind(id,'oninput',renderLeaves));['vacationBranch','vacationStatus'].forEach(id=>$bind(id,'oninput',renderVacations));['peopleSearch','peopleBranch','peopleOrg'].forEach(id=>$bind(id,'oninput',renderPeople));['catalogSearch','catalogGroup'].forEach(id=>$bind(id,'oninput',renderCatalog));$bind('auditSearch','oninput',renderAudit);$bind('globalSearch','onkeydown',e=>{if(e.key==='Enter'){showPage('letters');$('letterSearch').value=e.target.value;renderLetters()}});$bind('letterPersonInput','onchange',e=>$('letterBranchInput').value=person(e.target.value).branch);$bind('advancePersonInput','onchange',e=>$('advanceBranchInput').value=person(e.target.value).branch);$bind('leavePersonInput','onchange',e=>$('leaveBranchInput').value=person(e.target.value).branch);$bind('personBranchInput','onchange',e=>{$('personOrgInput').value=orgOfBranch(e.target.value);let b=e.target.value,opts=state.departments.filter(d=>state.branches.find(br=>br.name===b)?.id===d.branch||d.branch===state.branches.find(br=>br.name===b)?.id).map(d=>({value:d.id,label:d.name}));options('personDepartmentInput',opts,'Без подразделения');});$bind('createOrg','onclick',createOrganization);if($('createOrgBtn'))$('createOrgBtn').onclick=()=>{resetOrgModal();openModal('orgModal')};$bind('orgSearch','oninput',renderOrganizations);$bind('saveMeeting','onclick',createMeeting);$bind('addMeetingAgendaItem','onclick',addMeetingAgendaItem);['meetingSearch','meetingBranch','meetingStatus'].forEach(id=>$bind(id,'oninput',renderMeetings));['departmentSearch','departmentBranch','departmentOrg'].forEach(id=>$bind(id,'oninput',renderDepartments));['reportOrg','reportBranch','reportDepartment','reportPerson','reportCatalog'].forEach(id=>{let e=$(id);if(e)e.onchange=()=>buildReport(false)});$bind('reportSection','onchange',()=>buildReport(false));$bind('saveVacation','onclick',saveVacation);$bind('vacationPersonInput','onchange',e=>$('vacationBranchInput').value=person(e.target.value).branch);
`.trim();

fs.writeFileSync(file, lines.join('\n'));
console.log('app.js bindings replaced');
