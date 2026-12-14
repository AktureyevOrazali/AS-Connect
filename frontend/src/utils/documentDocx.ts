import JSZip from 'jszip';
import QRCode from 'qrcode';
import type { Document } from '../api/documents';
import { tripCosts, money } from './spending.ts';
import { personnelRequestLayout } from './hrDocuments.ts';
import { documentVerificationUrl, isTestSignature } from './documentVerification.ts';

type SigningCopy = { content: string; hash: string; verificationToken?: string };
type Snapshot = Record<string, unknown>;
const types: Record<string, string> = { TRIP: 'Командировка', LETTER: 'Служебное письмо', ADVANCE: 'Аванс', LEAVE: 'Заявление', HR_CHANGE: 'Кадровое изменение' };
// oxlint-disable-next-line no-control-regex -- XML 1.0 excludes these characters.
const xml = (value: unknown) => String(value ?? '').replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F]/g, '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
const paragraph = (value: unknown, style = '') => `<w:p>${style ? `<w:pPr><w:pStyle w:val="${style}"/></w:pPr>` : ''}<w:r>${String(value ?? '').split(/\r?\n/).map((line, index) => `${index ? '<w:br/>' : ''}<w:t xml:space="preserve">${xml(line)}</w:t>`).join('')}</w:r></w:p>`;
const requestParagraph = (value: unknown, properties = '', before = 0, emphasis = '') => paragraph(value)
  .replace('<w:p>', `<w:p><w:pPr><w:spacing w:before="${before * 20}" w:after="0" w:line="480" w:lineRule="exact"/>${properties}</w:pPr>`)
  .replace('<w:r>', `<w:r><w:rPr><w:rFonts w:ascii="Times New Roman" w:hAnsi="Times New Roman"/>${emphasis}<w:color w:val="000000"/><w:sz w:val="28"/></w:rPr>`);
const amount = (value: unknown) => `${money(value).toLocaleString('ru-RU', { maximumFractionDigits: 2 })} ₸`;
const date = (value: unknown) => value ? new Date(String(value)).toLocaleDateString('ru-RU', { timeZone: 'Asia/Qyzylorda' }) : '—';
const table = (rows: unknown[][]) => `<w:tbl><w:tblPr><w:tblW w:w="0" w:type="auto"/><w:tblBorders><w:bottom w:val="single" w:sz="4" w:color="DDDDDD"/><w:insideH w:val="single" w:sz="4" w:color="DDDDDD"/></w:tblBorders><w:tblCellMar><w:top w:w="100" w:type="dxa"/><w:bottom w:w="100" w:type="dxa"/><w:left w:w="100" w:type="dxa"/><w:right w:w="100" w:type="dxa"/></w:tblCellMar></w:tblPr><w:tblGrid><w:gridCol w:w="6500"/><w:gridCol w:w="3000"/></w:tblGrid>${rows.map((row, index) => `<w:tr>${index === 0 ? '<w:trPr><w:tblHeader/></w:trPr>' : ''}${row.map(cell => `<w:tc>${paragraph(cell, index === 0 ? 'TableHeader' : '')}</w:tc>`).join('')}</w:tr>`).join('')}</w:tbl>`;

const verificationBlock = `<w:p><w:pPr><w:keepNext/></w:pPr>
  <w:hyperlink r:id="rIdVerificationLink"><w:r><w:rPr><w:u w:val="single"/></w:rPr><w:t>Проверить ЭЦП</w:t></w:r></w:hyperlink>
</w:p><w:p><w:r><w:drawing>
  <wp:inline xmlns:wp="http://schemas.openxmlformats.org/drawingml/2006/wordprocessingDrawing">
    <wp:extent cx="1344000" cy="1344000"/><wp:docPr id="1" name="QR-код проверки ЭЦП"/>
    <a:graphic xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main">
      <a:graphicData uri="http://schemas.openxmlformats.org/drawingml/2006/picture">
        <pic:pic xmlns:pic="http://schemas.openxmlformats.org/drawingml/2006/picture">
          <pic:nvPicPr><pic:cNvPr id="0" name="verification.png"/><pic:cNvPicPr/></pic:nvPicPr>
          <pic:blipFill><a:blip r:embed="rIdVerificationQr"/><a:stretch><a:fillRect/></a:stretch></pic:blipFill>
          <pic:spPr><a:xfrm><a:off x="0" y="0"/><a:ext cx="1344000" cy="1344000"/></a:xfrm><a:prstGeom prst="rect"><a:avLst/></a:prstGeom></pic:spPr>
        </pic:pic>
      </a:graphicData>
    </a:graphic>
  </wp:inline>
</w:drawing></w:r></w:p>`;

/** A readable copy; the original JSON and CMS remain the cryptographic evidence. */
export async function buildDocumentDocx(doc: Document, signing?: SigningCopy, origin?: string): Promise<Uint8Array> {
  let snapshot: Snapshot;
  if (signing) {
    if (doc.signing && doc.signing.hash !== signing.hash) throw new Error('Версия документа обновилась. Повторите скачивание.');
    const parsed: unknown = JSON.parse(new TextDecoder('utf-8', { fatal: true }).decode(Uint8Array.from(atob(signing.content), char => char.charCodeAt(0))));
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed) || (parsed as Snapshot).documentId !== doc.id) throw new Error('Не удалось прочитать зафиксированную версию документа.');
    snapshot = parsed as Snapshot;
  } else {
    if (doc.signing) throw new Error('Дождитесь загрузки зафиксированной версии документа.');
    snapshot = { ...doc, documentId: doc.id, employee: doc.person?.name, employeeId: doc.personId, department: doc.department?.name, author: doc.author?.name, approver: doc.approver?.name, lines: doc.lines?.map(line => ({ ...line, total: line.totalAmount ?? money(line.quantity) * money(line.unitPrice) })) };
  }
  const data = snapshot.data && typeof snapshot.data === 'object' ? snapshot.data as Snapshot : {};
  const personnel = snapshot.type === 'HR_CHANGE' && data.templateVersion === '2';
  const request = snapshot.type === 'LEAVE' ? personnelRequestLayout(
    String(data.kind || ''),
    String(data.organizationName || (!signing && doc.department?.organization?.name) || ''),
  ) : undefined;
  const title = `${personnel ? data.language === 'kk' ? 'БҰЙРЫҚ' : 'ПРИКАЗ' : types[String(snapshot.type)] || 'Документ'} ${snapshot.number ? `№ ${snapshot.number}` : `№ ${doc.id.slice(0, 6)}`}`;
  const body = [...(data.organizationName ? [paragraph(data.organizationName)] : []), paragraph(title, 'Title')];
  if (personnel) body.push(paragraph([data.city, date(snapshot.date || doc.createdAt)].filter(Boolean).join(' · ')));
  const fields: [string, unknown][] = personnel ? [] : [['Сотрудник', snapshot.employee], ['Подразделение', snapshot.department], ['Автор', snapshot.author], ['Согласующий', snapshot.approver], ['Регион', data.region], ['Место назначения', snapshot.destination]];
  for (const [label, value] of fields) if (value) body.push(paragraph(`${label}: ${String(value)}`));
  if (!personnel && (snapshot.startDate || snapshot.endDate)) body.push(paragraph(`Период: ${date(snapshot.startDate)} — ${date(snapshot.endDate)}`));
  const subject = personnel ? data.language === 'kk' ? data.titleKk : data.titleRu : snapshot.subject;
  if (subject || snapshot.subject) body.push(paragraph(subject || snapshot.subject, 'Heading1'));
  if (snapshot.comment) body.push(paragraph(snapshot.comment));
  if (snapshot.amount != null) body.push(paragraph(`Итоговая сумма: ${amount(snapshot.amount)}`, 'Heading1'));
  if (snapshot.type === 'TRIP' && Array.isArray(data.employees)) {
    data.employees.forEach((employee: Snapshot, index: number) => {
      const name = employee.personId === snapshot.employeeId ? snapshot.employee : `Сотрудник ${index + 1}`;
      body.push(paragraph(name || `Сотрудник ${index + 1}`, 'Heading1'));
      body.push(table([['Статья расходов', 'Сумма'], ...Object.entries(tripCosts).map(([key, label]) => [label, amount(employee[key])]), ['Итого', amount(Object.keys(tripCosts).reduce((sum, key) => sum + money(employee[key]), 0))]]));
    });
  }
  if (Array.isArray(snapshot.lines) && snapshot.lines.length) body.push(table([['Наименование', 'Сумма'], ...snapshot.lines.map((line: Snapshot) => [line.name, amount(line.total ?? money(line.quantity) * money(line.price))])]));
  if (Array.isArray(snapshot.attachments) && snapshot.attachments.length) {
    body.push(paragraph('Вложения', 'Heading1'));
    for (const file of snapshot.attachments as Snapshot[]) body.push(paragraph(file.name || file.originalName));
  }
  if (request) {
    const right = '<w:jc w:val="right"/>';
    const blank = '________________';
    const requestDate = snapshot.date || snapshot.createdAt || (!signing && doc.createdAt);
    const text = String(snapshot.comment || '').split(/\r?\n\r?\n/);
    body.splice(0, body.length,
      requestParagraph(['Директору', request.organization || blank, data.recipientName || blank, `От ${snapshot.employee || blank}`].join('\n'), `<w:ind w:left="4300"/>${right}`, 0, '<w:b/>'),
      requestParagraph('ЗАЯВЛЕНИЕ', '<w:jc w:val="center"/>', request.titleGap, '<w:b/>'),
      ...text.map(value => requestParagraph(value, '<w:ind w:firstLine="700"/><w:jc w:val="both"/>', 12)),
      requestParagraph(requestDate ? date(requestDate) : request.labeledSignature ? 'Дата' : blank, right, request.signatureGap, '<w:i/>'),
      requestParagraph(request.labeledSignature ? 'Подпись' : blank, right, 0, '<w:i/>'),
    );
    if (Array.isArray(snapshot.attachments) && snapshot.attachments.length) {
      body.push(requestParagraph(`Приложения: ${(snapshot.attachments as Snapshot[]).map(file => String(file.name || file.originalName || '')).join('; ')}`));
    }
  }
  if (doc.signing?.verifiedAt) {
    const test = isTestSignature(doc.signing.serialNumber);
    body.push(paragraph(test ? 'Имитация подписи · тестовый документ' : 'Электронная подпись', 'Heading1'));
    body.push(paragraph(`${doc.signing.signerName || 'Подписант'} · ${new Date(doc.signing.verifiedAt).toLocaleString('ru-RU', { timeZone: 'Asia/Qyzylorda' })}`));
    if (!test) body.push(paragraph(`Сертификат: ${doc.signing.serialNumber || '—'}`, 'Caption'));
    body.push(paragraph(`SHA-256 оригинала: ${signing?.hash || doc.signing.hash}`, 'Caption'));
    if (!test) body.push(paragraph('Печатная копия. Электронный оригинал хранится в JSON и CMS.', 'Caption'));
  }
  const zip = new JSZip();
  const relationship = 'http://schemas.openxmlformats.org/officeDocument/2006/relationships';
  const verificationUrl = documentVerificationUrl(doc, signing, origin);
  let imageType = '';
  let verificationRelationships = '';
  if (verificationUrl) {
    const image = await QRCode.toDataURL(verificationUrl, { scale: 6 });
    zip.file('word/media/verification.png', image.slice('data:image/png;base64,'.length), { base64: true });
    body.push(verificationBlock);
    imageType = '<Default Extension="png" ContentType="image/png"/>';
    verificationRelationships = `<Relationship Id="rIdVerificationQr" Type="${relationship}/image" Target="media/verification.png"/><Relationship Id="rIdVerificationLink" Type="${relationship}/hyperlink" Target="${xml(verificationUrl)}" TargetMode="External"/>`;
  }
  zip.file('[Content_Types].xml', `<?xml version="1.0" encoding="UTF-8"?><Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/>${imageType}<Override PartName="/word/document.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml"/><Override PartName="/word/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.styles+xml"/></Types>`);
  zip.file('_rels/.rels', '<?xml version="1.0"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="word/document.xml"/></Relationships>');
  zip.file('word/_rels/document.xml.rels', `<?xml version="1.0"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="${relationship}/styles" Target="styles.xml"/>${verificationRelationships}</Relationships>`);
  zip.file('word/styles.xml', '<?xml version="1.0" encoding="UTF-8"?><w:styles xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main"><w:docDefaults><w:rPrDefault><w:rPr><w:rFonts w:ascii="Calibri" w:hAnsi="Calibri"/><w:sz w:val="22"/><w:color w:val="222222"/></w:rPr></w:rPrDefault><w:pPrDefault><w:pPr><w:spacing w:after="120" w:line="276" w:lineRule="auto"/></w:pPr></w:pPrDefault></w:docDefaults><w:style w:type="paragraph" w:default="1" w:styleId="Normal"><w:name w:val="Normal"/></w:style><w:style w:type="paragraph" w:styleId="Title"><w:name w:val="Title"/><w:basedOn w:val="Normal"/><w:pPr><w:keepNext/><w:spacing w:after="280"/></w:pPr><w:rPr><w:sz w:val="36"/><w:b/></w:rPr></w:style><w:style w:type="paragraph" w:styleId="Heading1"><w:name w:val="heading 1"/><w:basedOn w:val="Normal"/><w:pPr><w:keepNext/><w:spacing w:before="220" w:after="120"/></w:pPr><w:rPr><w:b/><w:sz w:val="24"/></w:rPr></w:style><w:style w:type="paragraph" w:styleId="TableHeader"><w:basedOn w:val="Normal"/><w:rPr><w:b/></w:rPr></w:style><w:style w:type="paragraph" w:styleId="Caption"><w:basedOn w:val="Normal"/><w:rPr><w:sz w:val="18"/><w:color w:val="666666"/></w:rPr></w:style></w:styles>');
  const margins = request ? `w:top="${request.top * 20}" w:bottom="1134" w:left="1701" w:right="850"` : 'w:top="1134" w:bottom="1134" w:left="1134" w:right="1134"';
  zip.file('word/document.xml', `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main" xmlns:r="${relationship}"><w:body>${body.join('')}<w:sectPr><w:pgSz w:w="11906" w:h="16838"/><w:pgMar ${margins} w:header="708" w:footer="708" w:gutter="0"/></w:sectPr></w:body></w:document>`);
  return zip.generateAsync({ type: 'uint8array', compression: 'DEFLATE' });
}

export async function downloadDocumentDocx(doc: Document, signing?: SigningCopy) {
  const bytes = await buildDocumentDocx(doc, signing, window.location.origin);
  const url = URL.createObjectURL(new Blob([new Uint8Array(bytes)], { type: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document' }));
  const link = document.createElement('a');
  link.href = url;
  link.download = `${types[doc.type] || 'Документ'}-${doc.number || doc.id.slice(0, 6)}.docx`.replace(/[<>:"/\\|?*]/g, '_');
  link.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
