import test from 'node:test';
import assert from 'node:assert/strict';
import JSZip from 'jszip';
import { buildDocumentDocx } from '../src/utils/documentDocx.ts';

const doc = { id: 'doc-one', type: 'TRIP', subject: 'Изменённая тема', amount: 999999, signing: { hash: 'a'.repeat(64), verifiedAt: '2026-10-28T07:00:00Z', signerName: 'Тестовый подписант', serialNumber: 'test-serial' } };
const snapshot = { documentId: 'doc-one', type: 'TRIP', subject: 'Поездка <Алматы> & область', employee: 'Тестовый сотрудник', employeeId: 'person-one', department: 'Отдел', amount: 100, destination: 'Алматы', data: { employees: [{ personId: 'person-one', daily: 30, stay: 70 }] } };
const signing = { content: Buffer.from(JSON.stringify(snapshot)).toString('base64'), hash: 'a'.repeat(64) };

test('application export follows the form and uses frozen text and addressee', async () => {
  const frozen = { ...snapshot, type: 'LEAVE', comment: 'Прошу предоставить отпуск', data: { organizationName: 'ТОО «Азия-Сервис»', recipientName: 'Директор из снимка' } };
  const bytes = await buildDocumentDocx({ ...doc, type: 'LEAVE' }, { ...signing, content: Buffer.from(JSON.stringify(frozen)).toString('base64') });
  const zip = await JSZip.loadAsync(bytes);
  const xml = await zip.file('word/document.xml').async('string');
  const styles = await zip.file('word/styles.xml').async('string');
  assert.match(xml, /ЗАЯВЛЕНИЕ/);
  assert.match(xml, /Директор из снимка/);
  assert.match(xml, /ТОО «Азия-Сервис»/);
  assert.match(xml, /Прошу предоставить отпуск/);
  assert.match(xml, /w:pStyle w:val="Addressee"/);
  assert.match(xml, /w:pStyle w:val="Title"/);
  assert.match(styles, /Times New Roman/);
  assert.match(styles, /w:styleId="Addressee"[\s\S]*?w:jc w:val="right"/);
  assert.match(styles, /w:styleId="Title"[\s\S]*?w:jc w:val="center"/);
  assert.match(xml, /w:pgMar w:top="1700" w:bottom="1134" w:left="1701" w:right="850"/);
  assert.doesNotMatch(xml, /Сотрудник:|Согласующий:|Итоговая сумма:|Изменённая тема/);
  assert.match(xml, /Тестовый подписант/);
});

test('both resignation layouts use the organization and signature format of the corresponding sample', async () => {
  const variants = [
    ['ТОО «Единый интегратор бюджетного процесса»', 'бюджетного процесса»', 'Подпись', '1960'],
    ['ТОО «Дизайнерская студия CREATOR»', 'студия CREATOR»', '________________', '3420'],
  ];
  for (const [organizationName, secondLine, signature, titleGap] of variants) {
    const bytes = await buildDocumentDocx({ ...doc, type: 'LEAVE', signing: null, data: { kind: 'увольнение', organizationName } });
    const xml = await (await JSZip.loadAsync(bytes)).file('word/document.xml').async('string');
    assert.ok(xml.includes(`<w:br/><w:t xml:space="preserve">${secondLine}</w:t>`));
    assert.ok(xml.includes(`<w:t xml:space="preserve">${signature}</w:t>`));
    assert.ok(xml.includes(`w:before="${titleGap}"`));
  }
});

test('Word download uses the frozen signed version and produces a real DOCX package', async () => {
  const bytes = await buildDocumentDocx(doc, signing);
  assert.equal(Buffer.from(bytes).subarray(0, 2).toString(), 'PK');
  const zip = await JSZip.loadAsync(bytes);
  for (const part of ['[Content_Types].xml', '_rels/.rels', 'word/document.xml', 'word/styles.xml', 'word/_rels/document.xml.rels']) assert.ok(zip.file(part));
  const xml = await zip.file('word/document.xml').async('string');
  assert.match(xml, /Поездка &lt;Алматы&gt; &amp; область/);
  assert.match(xml, /Тестовый сотрудник/);
  assert.match(xml, /Проживание/);
  assert.match(xml, /Тестовый подписант/);
  assert.match(xml, /Печатная копия/);
  assert.doesNotMatch(xml, /Изменённая тема|999/);
});

test('signed documents cannot silently fall back to mutable data', async () => {
  await assert.rejects(buildDocumentDocx(doc), /зафиксированной версии/);
  await assert.rejects(buildDocumentDocx(doc, { ...signing, content: Buffer.from(JSON.stringify({ ...snapshot, documentId: 'another-document' })).toString('base64') }), /зафиксированную версию/);
});

test('the printed QR and link reference the frozen version after the first verified signature', async () => {
  const id = '6872528e-a577-48d1-822f-86b05d3255cc';
  const origin = 'https://portal.example.test';
  const frozen = { ...snapshot, documentId: id, type: 'LEAVE' };
  const payload = { ...signing, verificationToken: 'Z'.repeat(43), content: Buffer.from(JSON.stringify(frozen)).toString('base64') };
  const application = {
    ...doc, id, type: 'LEAVE', status: 'На подпись', signing: { hash: signing.hash },
    approvalSteps: [
      { position: 1, state: 'signed', hash: signing.hash, signerName: 'Автор', signedAt: doc.signing.verifiedAt },
      { position: 2, state: 'signed', hash: 'b'.repeat(64), signerName: 'Подписант старой версии', signedAt: doc.signing.verifiedAt },
    ],
  };
  const path = `/verify-document/${id}#${payload.verificationToken}`;
  const zip = await JSZip.loadAsync(await buildDocumentDocx(application, payload, origin));
  assert.match(await zip.file('word/document.xml').async('string'), /Проверить ЭЦП[\s\S]*r:embed="rIdVerificationQr"/);
  assert.ok((await zip.file('word/_rels/document.xml.rels').async('string')).includes(`Target="${origin}${path}"`));
  assert.equal((await zip.file('word/media/verification.png').async('nodebuffer')).subarray(1, 4).toString(), 'PNG');
  for (const inactive of [{ ...application, approvalSteps: application.approvalSteps.slice(1) }, { ...application, status: 'Отклонено' }]) {
    const copy = await JSZip.loadAsync(await buildDocumentDocx(inactive, payload, origin));
    assert.equal(copy.file('word/media/verification.png'), null);
  }
  const oldCopy = await JSZip.loadAsync(await buildDocumentDocx(application, { ...payload, verificationToken: undefined }, origin));
  assert.equal(oldCopy.file('word/media/verification.png'), null);
  await assert.rejects(buildDocumentDocx(application, { ...payload, hash: 'c'.repeat(64) }, origin), /Версия документа обновилась/);
});

test('a signed trip uses the Word letter layout and keeps verification with the signature', async () => {
  const id = '6872528e-a577-48d1-822f-86b05d3255cc';
  const current = { ...doc, id, number: 'LIVE', status: 'Подписан', department: { organization: { name: 'Текущая организация' } } };
  const frozen = { ...snapshot, documentId: id, number: '12', author: 'Автор из снимка', lines: [{ name: 'Билет', total: 12000 }], data: {
    ...snapshot.data, recipientName: 'Адресат из снимка', organizationName: 'Организация из снимка',
  } };
  const bytes = await buildDocumentDocx(current, { ...signing, verificationToken: 'Z'.repeat(43), content: Buffer.from(JSON.stringify(frozen)).toString('base64') }, 'https://portal.example.test');
  const zip = await JSZip.loadAsync(bytes);
  const xml = await zip.file('word/document.xml').async('string');
  assert.match(xml, /w:val="Addressee"[\s\S]*?Организация из снимка[\s\S]*?Кому: Адресат из снимка[\s\S]*?От: Автор из снимка/);
  assert.match(xml, /w:val="Title"[\s\S]*?Командировка № 12/);
  assert.match(xml, /<\/w:tbl><w:p><w:pPr><w:keepNext\/><w:spacing[^>]*\/><\/w:pPr><\/w:p><w:tbl>/);
  assert.match(xml, /<w:cantSplit\/>[\s\S]*?r:embed="rIdVerificationQr"[\s\S]*?Тестовый подписант[\s\S]*?<\/w:tbl>/);
  assert.match(xml, /w:pgMar w:top="1700" w:bottom="1134" w:left="1701" w:right="850"/);
  assert.doesNotMatch(xml, /LIVE|Текущая организация/);
});

test('unsigned drafts and financial line totals can be exported', async () => {
  const bytes = await buildDocumentDocx({ ...doc, signing: null, type: 'LETTER', person: { name: 'Автор' }, department: { name: 'Отдел' }, lines: [{ name: 'Бумага', quantity: 2, unitPrice: 10 }], data: {} });
  const xml = await (await JSZip.loadAsync(bytes)).file('word/document.xml').async('string');
  assert.match(xml, /Служебное письмо/);
  assert.match(xml, /Бумага/);
  assert.match(xml, /20 ₸/);
});

test('personnel DOCX keeps both frozen languages, organization, number and date', async () => {
  const personnel = { ...doc, id: 'order', type: 'HR_CHANGE', number: '47-Л/С', date: '2026-11-24', signing: null, subject: 'Приказ: приём', comment: 'Русский текст\n\nҚазақша мәтін', data: { templateVersion: '2', language: 'both', titleRu: 'О приёме на работу', organizationName: 'ТОО «Азия-Сервис»', city: 'Шымкент' }, amount: undefined };
  const bytes = await buildDocumentDocx(personnel);
  const xml = await (await JSZip.loadAsync(bytes)).file('word/document.xml').async('string');
  for (const text of ['ПРИКАЗ № 47-Л/С', 'О приёме на работу', 'Азия-Сервис', 'Шымкент', '24.11.2026', 'Русский текст', 'Қазақша мәтін']) assert.ok(xml.includes(text));
  assert.doesNotMatch(xml, /Кадровое изменение/);
});
