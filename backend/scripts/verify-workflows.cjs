// Real database regression inside one transaction that ALWAYS rolls back.
// The signature verifier below belongs only to this test process.
require('dotenv').config({path: require('node:path').join(__dirname, '../.env'), quiet: true});
const assert = require('node:assert/strict');
const {randomUUID, randomInt} = require('node:crypto');
const {writeFile, unlink} = require('node:fs/promises');
const {join} = require('node:path');
const {PrismaClient} = require('@prisma/client');
const {ConfigService} = require('@nestjs/config');
const {DocumentsService} = require('../dist/documents/documents.service');
const {DocumentWorkflowService} = require('../dist/documents/document-workflow.service');
const {OperationsService} = require('../dist/operations/operations.service');
const {PlanningService} = require('../dist/operations/planning.service');
const {CommunityService} = require('../dist/community/community.service');
const {CommunityCallsService} = require('../dist/community/community-calls.service');
const {uploadsRoot} = require('../dist/common/paths');

async function main() {
  const fakeIin = () => String(randomInt(900000000000, 999999999999));
  const db = new PrismaClient();
  const runId = randomUUID();
  const fixtureFile = `qa-${runId}.pdf`;
  const receipt = {originalName: 'QA receipt.pdf', fileName: fixtureFile, path: `/uploads/${fixtureFile}`};
  const rollback = new Error('QA_ROLLBACK');
  let documentId;
  const results = [];
  await writeFile(join(uploadsRoot, fixtureFile), '%PDF-1.4\n% Synthetic AS-Connect QA receipt, no personal data\n%%EOF');
  try {
    try {
      await db.$transaction(async tx => {
        const client = new Proxy(tx, {get(target, property) {
          return property === '$transaction' ? callback => callback(client) : Reflect.get(target, property);
        }});
        const organization = await tx.organization.create({data:{name:`QA ${runId}`}});
        const department = await tx.department.create({data:{name:'QA department',organizationId:organization.id}});
        const employeePerson = await tx.person.create({data:{name:'QA employee',departmentId:department.id,iin:fakeIin()}});
        const leaderPerson = await tx.person.create({data:{name:'QA director',departmentId:department.id,iin:fakeIin()}});
        const employee = await tx.user.create({data:{email:`qa-employee-${runId}@test.invalid`,name:'QA employee',password:'not-a-login-password',role:'NONE',personId:employeePerson.id}});
        const director = await tx.user.create({data:{email:`qa-director-${runId}@test.invalid`,name:'QA director',password:'not-a-login-password',role:'MANAGER',personId:leaderPerson.id}});
        const secondPerson = await tx.person.create({data:{name:'QA deputy',departmentId:department.id,iin:fakeIin()}});
        const secondDirector = await tx.user.create({data:{email:`qa-second-${runId}@test.invalid`,name:'QA second director',password:'not-a-login-password',role:'BRANCH_DIRECTOR',personId:secondPerson.id}});
        const extraUsers = [];
        for (const role of ['ACCOUNTING', 'HR', 'DIRECTOR']) {
          const person = await tx.person.create({data:{name:'QA '+role,departmentId:department.id,iin:fakeIin()}});
          extraUsers.push(await tx.user.create({data:{email:role+runId+'@test.invalid',name:'QA '+role,password:'not-a-login-password',role,personId:person.id}}));
        }
        const actor = user => ({userId:user.id,email:user.email,role:user.role,personId:user.personId,departmentId:department.id});
        const author = actor(employee), approver = actor(director), finalApprover = actor(extraUsers[0]), hrApprover = actor(extraUsers[1]), generalDirector = actor(extraUsers[2]), branchApprover = actor(secondDirector);
        const documents = new DocumentsService(client);
        const operations = new OperationsService(client,documents,{});
        const verifier = {configured:()=>true,verify:async()=>({signerName:'QA director (TEST VERIFIER)',serialNumber:'QA-ONLY'})};
        const planning = new PlanningService(client,operations,documents,verifier);
        const workflow = new DocumentWorkflowService(client,documents,verifier);
        await operations.saveRule({name:'QA advance route',documentType:'ADVANCE',departmentId:department.id,minAmount:0,approverIds:[director.id,finalApprover.userId,secondDirector.id],stepDays:[3,3,3],active:true},generalDirector);
        const prepareAndSignAuthor = async id => {
          await workflow.submit(id,undefined,author);
          const payload=await workflow.payload(id,author);
          await workflow.sign(id,{cms:'QA-TEST-ONLY',hash:payload.hash},author);
        };
        const created = await documents.create({type:'ADVANCE',subject:'Аванс',amount:100,departmentId:department.id,personId:employeePerson.id,comment:'QA workflow',endDate:'2026-12-31'},author);
        documentId = created.id;
        assert.equal(created.status,'Черновик');
        await prepareAndSignAuthor(created.id);
        await documents.reject(created.id,{reason:'QA: уточнить основание'},approver);
        assert.equal((await documents.findOne(created.id,author)).status,'Отклонено');
        await documents.update(created.id,{comment:'QA: основание уточнено'},author);
        await prepareAndSignAuthor(created.id);
        const payload = await workflow.payload(created.id,approver);
        await assert.rejects(workflow.sign(created.id,{cms:'QA',hash:payload.hash},author));
        const firstSigned = await workflow.sign(created.id,{cms:'QA-TEST-ONLY',hash:payload.hash},approver);
        assert.equal(firstSigned.status,'На подпись');
        assert.equal(firstSigned.approverId,finalApprover.userId);
        const notification = (await operations.notifications(finalApprover)).find(item=>item.kind==='signature' && item.id.includes(created.id));
        assert.ok(notification && !notification.read);
        await operations.markRead(notification.id,finalApprover);
        assert.equal((await operations.notifications(finalApprover)).find(item=>item.id===notification.id).read,true);
        results.push('second-stage notification persists as read after reloading');
        const finalPayload = await workflow.payload(created.id,finalApprover);
        await workflow.sign(created.id,{cms:'QA-TEST-ONLY',hash:finalPayload.hash},finalApprover);
        const signed = await workflow.sign(created.id,{cms:'QA-TEST-ONLY',hash:finalPayload.hash},branchApprover);
        assert.equal(signed.status,'Подписан');
        assert.ok(signed.signing.verifiedAt);
        await assert.rejects(documents.update(created.id,{amount:200},author));
        results.push('create → submit → reject → edit → resubmit → author → manager → accounting → branch director; signed edits blocked');
        const issue = {kind:'ISSUE',amount:100,date:'2026-10-01',note:'QA issue',requestId:randomUUID()};
        await operations.addAdvanceEntry(created.id,issue,finalApprover);
        await operations.addAdvanceEntry(created.id,issue,finalApprover);
        const expenseDto = {requestId:randomUUID(),amount:30,date:'2026-10-01',category:'OTHER',note:'QA receipt expense',files:[receipt]};
        const claim = await planning.submitExpense(created.id,expenseDto,author);
        const reason = 'QA receipt verified';
        const { hash } = await planning.expenseSigningPayload(claim.id, { reason }, finalApprover);
        const signature = { reason, hash, cms: 'QA-TEST-ONLY' };
        await planning.signExpense(claim.id, signature, finalApprover);
        await assert.rejects(planning.signExpense(claim.id, signature, finalApprover), /уже рассмотрен/);
        await assert.rejects(operations.addAdvanceEntry(created.id,{kind:'EXPENSE',amount:1,date:'2026-10-01',note:'QA bypass',requestId:randomUUID()},finalApprover), /Ручное списание/);
        await operations.addAdvanceEntry(created.id,{kind:'RETURN',amount:70,date:'2026-10-01',note:'QA return balance',requestId:randomUUID()},finalApprover);
        const ledger = (await operations.advances(author)).find(item=>item.document.id===created.id);
        assert.deepEqual([ledger.issued,ledger.expenses,ledger.returned,ledger.balance],[100,30,70,0]);
        assert.equal(ledger.entries.length,3);
        results.push('issue → receipt → accept → return; balance zero; duplicate operations blocked');
        for (const type of ['LETTER','TRIP']) {
          const routeFinal = type === 'TRIP' ? finalApprover : hrApprover;
          await operations.saveRule({name:`QA ${type} route`,documentType:type,departmentId:department.id,minAmount:0,approverIds:[director.id,routeFinal.userId,secondDirector.id],stepDays:[3,3,3],active:true},generalDirector);
          const draft = await documents.create({type,subject:`QA ${type}`,comment:'QA document content',departmentId:department.id,personId:employeePerson.id,startDate:type==='TRIP'?'2026-10-05':'2026-10-01',endDate:type==='TRIP'?'2026-10-06':'2026-10-02',destination:type==='TRIP'?'QA destination':undefined,data:type==='LEAVE'?{kind:'отпуск'}:{}},author);
          await prepareAndSignAuthor(draft.id);
          const signing = await workflow.payload(draft.id,approver);
          assert.equal((await workflow.sign(draft.id,{cms:'QA-TEST-ONLY',hash:signing.hash},approver)).status,'На подпись');
          const finalSigning = await workflow.payload(draft.id,routeFinal);
          await workflow.sign(draft.id,{cms:'QA-TEST-ONLY',hash:finalSigning.hash},routeFinal);
          assert.equal((await workflow.sign(draft.id,{cms:'QA-TEST-ONLY',hash:finalSigning.hash},branchApprover)).status,'Подписан');
        }
        results.push('LETTER and TRIP: automatic route through manager, specialist and branch director');
        const chat = await tx.communityChannel.create({data:{name:'QA private call',type:'CHAT',memberIds:[employee.id,director.id],createdById:employee.id}});
        const calls = new CommunityCallsService(new CommunityService(client),new ConfigService({}));
        const call = await calls.start(chat.id,author,'video');
        await calls.signal(call.id,author,'offer',JSON.stringify({type:'offer',sdp:'qa'}));
        assert.equal((await calls.poll(call.id,approver,0)).signals.length,1);
        await calls.accept(call.id,approver);
        await calls.signal(call.id,approver,'answer',JSON.stringify({type:'answer',sdp:'qa'}));
        assert.equal((await calls.poll(call.id,author,0)).signals[0].kind,'answer');
        assert.equal((await calls.end(call.id,author)).status,'ended');
        results.push('private call → offer → accept → answer → end (signaling)');
        throw rollback;
      }, {timeout:30000});
    } catch(error) { if(error!==rollback) throw error; }
    assert.equal(await db.document.count({where:{id:documentId}}),0);
    assert.equal(await db.organization.count({where:{name:`QA ${runId}`}}),0);
    console.log(JSON.stringify({passed:results,rollbackVerified:true,realSignatureUsed:false},null,2));
  } finally {
    await unlink(join(uploadsRoot,fixtureFile));
    await db.$disconnect();
  }
}
main().catch(error=>{console.error(error);process.exitCode=1;});
