import test from 'node:test';
import assert from 'node:assert/strict';
import { canManageHrDocuments, inDocumentScope, canSignDocument, legacyDocumentUrl, documentAccessDescription } from '../src/utils/documentRegister.ts';
import { portalSections, sectionForPath, canAccessPath } from '../src/router/sections.ts';

test('all document lists resolve to one register and personnel documents do not belong to Employees', () => {
  for (const [path,type] of [['/hr','HR_CHANGE'],['/letters','LETTER'],['/advances','ADVANCE'],['/leaves','LEAVE'],['/trips','TRIP']]) {
    assert.equal(sectionForPath(path).id,'documents');
    const url = new URL(legacyDocumentUrl(type,'?document=test&scope=mine&status=Черновик'), 'http://localhost');
    assert.equal(url.pathname,'/service-docs');
    assert.equal(url.searchParams.get('type'),type);
    assert.equal(url.searchParams.get('document'),'test');
    assert.equal(url.searchParams.get('scope'),'mine');
  }
  assert.ok(portalSections.find(s=>s.id==='employees').pages.every(p=>p.path!=='/hr'));
  assert.ok(!portalSections.find(s=>s.id==='documents').pages.some(p=>['/hr','/letters','/leaves','/advances','/trips'].includes(p.path)));
  assert.equal(canAccessPath('/service-docs',['documents:self']),true);
});

test('only explicit HR document permission enables the personnel editor', () => {
  assert.equal(canManageHrDocuments({permissions:['documents:hr']}),true);
  assert.equal(canManageHrDocuments({permissions:['documents:self','people:read']}),false);
  assert.equal(canManageHrDocuments(null),false);
  assert.match(documentAccessDescription('HR'),/Кадровые документы компании/);
});

test('queue, personal drafts and employee-owned documents stay separate', () => {
  const user={id:'me',personId:'person-me'};
  const doc={authorId:'other',personId:'person-me',status:'На подпись',approverId:'me',rejected:false};
  assert.equal(inDocumentScope(doc,'mine',user),true);
  assert.equal(inDocumentScope(doc,'queue',user),true);
  assert.equal(inDocumentScope(doc,'drafts',user),false);
  assert.equal(canSignDocument({...doc,approvalAccess:{canAct:false}},'me'),false);
  assert.equal(canSignDocument({...doc,rejected:true},'me'),false);
  assert.equal(inDocumentScope({...doc,authorId:'me',status:'Черновик'},'drafts',user),true);
  assert.equal(inDocumentScope({...doc,authorId:'me',status:'Отклонено',rejected:true},'drafts',user),true);
  assert.equal(inDocumentScope({...doc,status:'Подписан'},'queue',user),false);
});
