require('dotenv').config({ path: require('node:path').join(__dirname, '../.env'), quiet: true });
const assert = require('node:assert/strict');
const { mkdirSync, writeFileSync } = require('node:fs');
const { join } = require('node:path');
const { createHash, randomUUID } = require('node:crypto');
const { PrismaClient } = require('@prisma/client');
const { DocumentsService } = require('../dist/documents/documents.service');
const { DocumentWorkflowService } = require('../dist/documents/document-workflow.service');
const { OperationsService } = require('../dist/operations/operations.service');
const { PeopleService } = require('../dist/people/people.service');
const { TimesheetService } = require('../dist/timesheet/timesheet.service');
const db = new PrismaClient();
const results = [];
const tracked = { documents: [], users: [], people: [], rules: [], departments: [] };
const marker = randomUUID(); const rollback = new Error('ROLLBACK_ROUTING_TEST');
(async () => {
 try {
  await db.$transaction(async tx => {
   const client = new Proxy(tx, { get(t,p) { return p === '$transaction' ? cb => cb(client) : Reflect.get(t,p); } });
   const org = await tx.organization.create({data:{name:'QA route '+marker}});
   const division = await tx.department.create({data:{name:'QA division',organizationId:org.id}});
   const team = await tx.department.create({data:{name:'QA team',organizationId:org.id,parentId:division.id}});
   const other = await tx.department.create({data:{name:'QA unrelated',organizationId:org.id}});
   tracked.departments.push(division.id, team.id, other.id);
   const actors=[];
   for(const [i,role] of ['NONE','MANAGER','BRANCH_DIRECTOR','ACCOUNTING','HR','DIRECTOR'].entries()) {
    const departmentId=role==='BRANCH_DIRECTOR'?division.id:team.id;
    const person=await tx.person.create({data:{name:'QA '+role,departmentId,iin:String(900000000000 + Math.floor(Math.random()*9000000000)+i)}});
    const u=await tx.user.create({data:{name:'QA '+role,email:`${role}-${marker}@test.invalid`,password:'not-a-login-password',role,personId:person.id}});
    tracked.users.push(u.id); tracked.people.push(person.id);
    actors.push({userId:u.id,email:u.email,role,personId:person.id,departmentId});
   }
   const [author,head,branch,accountant,hr,director]=actors;
   const documents=new DocumentsService(client);
   let verified=0;
   const workflow=new DocumentWorkflowService(client,documents,{configured:()=>true,verify:async(cms, content, expectedIin)=>{
     assert.equal(cms, 'TEST-ONLY');
     assert.match(expectedIin, /^\d{12}$/);
     const snapshot=JSON.parse(content); assert.ok(snapshot.documentId); assert.equal(snapshot.approvalRoute.length,4);
     verified++;return {signerName:'QA test verifier',serialNumber:'TEST-ONLY'};}});
   const ops=new OperationsService(client,documents,new TimesheetService(client));
   const people = new PeopleService(client);
   for (const role of ['MANAGER', 'BRANCH_DIRECTOR']) {
    const person = await tx.person.create({data:{name:'QA additional '+role,departmentId:role==='MANAGER'?team.id:division.id}});
    const result = await people.update(person.id,{role},director);
    tracked.people.push(person.id);
    assert.ok(result.accountAccess?.temporaryPassword);
    const assigned = await tx.user.findUnique({where:{personId:person.id}});
    tracked.users.push(assigned.id);
    assert.equal(assigned.role,role);
   }
   for(const [index,type] of ['ADVANCE','LETTER','LEAVE','TRIP','HR_CHANGE'].entries()) {
    const final=['ADVANCE','TRIP'].includes(type)?accountant:hr;
    const rule=await ops.saveRule({name:'QA '+type,documentType:type,departmentId:team.id,minAmount:0,approverIds:[head.userId,branch.userId,final.userId],stepDays:[1,2,3],active:true},director);
    tracked.rules.push(rule.id);
    await ops.saveRule({id:rule.id,name:'QA edited '+type,documentType:type,departmentId:team.id,minAmount:0,approverIds:[head.userId,branch.userId,final.userId],stepDays:[2,2,3],active:true},director);
    const doc=await documents.create({type,departmentId:team.id,personId:author.personId,subject:'QA test',comment:'QA content',...(type==='ADVANCE'?{amount:100}:{}),...(type==='LEAVE'||type==='TRIP'?{startDate:`2027-0${index+1}-01`,endDate:`2027-0${index+1}-02`}:{}),...(type==='TRIP'?{destination:'QA destination'}:{})},author);
    tracked.documents.push(doc.id);
    const check=await workflow.preflight(doc.id,author);assert.equal(check.ready,true,JSON.stringify(check.issues));
    assert.deepEqual(check.route.map(p=>p.id),[author.userId,head.userId,branch.userId,final.userId]);
    await workflow.submit(doc.id,undefined,author);
    await assert.rejects(documents.findOne(doc.id,head));
    let payload=await workflow.payload(doc.id,author);
    await workflow.sign(doc.id,{hash:payload.hash,cms:'TEST-ONLY'},author);
    await documents.reject(doc.id,{reason:'QA director veto'},director);
    assert.equal((await documents.findOne(doc.id,author)).status,'Отклонено');
    await workflow.submit(doc.id,undefined,author);
    const route=[author,head,branch,final]; const transitions=[];
    for(const [position,actor] of route.entries()) {
     const before=await documents.findOne(doc.id,director);
     assert.equal(before.approverId,actor.userId);
     assert.equal(before.approvalSteps.filter(step=>step.state==='signed').length,position);
     // Later participants must not advance a pending step.
     if(position>0 && position<3) {
      const count=verified;
      await assert.rejects(workflow.sign(doc.id,{hash:'invalid',cms:'TEST-ONLY'},route[position+1]),/вашей подписи/);
      assert.equal(verified,count);
     }
     payload=await workflow.payload(doc.id,actor);
     assert.equal(createHash('sha256').update(Buffer.from(payload.content,'base64')).digest('hex'),payload.hash);
     const count=verified;
     await assert.rejects(workflow.sign(doc.id,{hash:'stale-version',cms:'TEST-ONLY'},actor),/Версия документа/);
     assert.equal(verified,count);
     const signed=await workflow.sign(doc.id,{hash:payload.hash,cms:'TEST-ONLY'},actor);
     assert.equal(signed.approvalSteps.filter(step=>step.state==='signed').length,position+1);
     const stored=signed.approvalSteps.find(step=>step.position===position+1);
     const persisted=await tx.approvalStep.findUnique({where:{id:stored.id}});
     assert.equal(persisted.cms,'TEST-ONLY'); assert.equal(persisted.hash,payload.hash);
     assert.equal(persisted.actedById,actor.userId); assert.ok(persisted.signedAt);
     assert.equal(signed.status,position===3?'Подписан':'На подпись');
     if(position<3) assert.equal(signed.approverId,route[position+1].userId);
     transitions.push({step:position+1,role:actor.role,status:signed.status,signatureStored:true});
     await assert.rejects(workflow.sign(doc.id,{hash:payload.hash,cms:'TEST-ONLY'},actor),/вашей подписи/);
    }
    results.push({type,passed:true,transitions,skipBlocked:true,staleVersionBlocked:true,replayBlocked:true,directorVetoPassed:true});
    const completed=await documents.findOne(doc.id,director);
    assert.equal(completed.status,'Подписан');assert.equal(completed.approvalSteps.filter(s=>s.state==='signed').length,4);
    await assert.rejects(documents.reject(doc.id,{reason:'Too late'},director));
   }
   assert.equal(verified,25);
   assert.deepEqual((await ops.scope(head)).departmentIds,[team.id]);
   assert.deepEqual(new Set((await ops.scope(branch)).departmentIds),new Set([division.id,team.id]));
   assert(!(await ops.scope(branch)).departmentIds.includes(other.id));
   assert.deepEqual(await ops.scope(director),{});
   throw rollback;
  },{timeout:60000});
 } catch(e) { if(e!==rollback) throw e; }
 assert.equal(await db.organization.count({where:{name:'QA route '+marker}}),0);
 for(const [model, ids] of Object.entries(tracked)) {
  const names={documents:'document',users:'user',people:'person',rules:'approvalRule',departments:'department'};
  assert.equal(await db[names[model]].count({where:{id:{in:ids}}}),0,model+' must roll back');
 }
 mkdirSync(join(__dirname,'../../outputs'),{recursive:true});
 writeFileSync(join(__dirname,'../../outputs/approval-signing-test.json'),JSON.stringify({passed:true,checkedAt:new Date().toISOString(),signatureMode:'Isolated test verifier; no real certificate used',rollbackVerified:true,results},null,2));
 console.log(JSON.stringify({passed:true,documents:results.length,completedSignatures:results.reduce((n,r)=>n+r.transitions.length,0),rollbackVerified:true,report:'outputs/approval-signing-test.json'}));
 console.log('PASS: five document types, automatic routes, author-first signatures, director veto, rule editing, department scopes, multiple leaders assigned through employee editing; all fixtures rolled back');
})().catch(e=>{console.error(e);process.exitCode=1}).finally(()=>db.$disconnect());
