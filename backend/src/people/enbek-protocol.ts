import { BadGatewayException, BadRequestException } from '@nestjs/common';
import { SaxesParser } from 'saxes';
import type { Prisma } from '@prisma/client';

export const ENBEK_URL =
  'http://shymkent2.asia-servis.kz:46823/integrationcenter1/hs/esutd/contracts';

type XmlNode = { name: string; text: string; children: XmlNode[] };
type JsonObject = Prisma.JsonObject;
type JsonValue = Prisma.JsonValue;
type EmployerRequest = { id: string; employerBin: string };
type ImportRequest = EmployerRequest & {
  periodBegin: string;
  periodEnd: string;
};
export type EnbekContractData = {
  id: string;
  iin: string;
  data: JsonObject;
};

function parseXml(xml: string) {
  const parser = new SaxesParser({ xmlns: true });
  const stack: XmlNode[] = [];
  let root: XmlNode | undefined;
  parser.on('doctype', () => {
    throw new Error('DOCTYPE');
  });
  parser.on('opentag', ({ local }) => {
    if (stack.length >= 64) throw new Error('XML depth');
    const node = { name: local, text: '', children: [] };
    const parent = stack.at(-1);
    if (parent) parent.children.push(node);
    else root = node;
    stack.push(node);
  });
  const addText = (value: string) => {
    const node = stack.at(-1);
    if (node) node.text += value;
  };
  parser.on('text', addText);
  parser.on('cdata', addText);
  parser.on('closetag', () => stack.pop());
  parser.write(xml).close();
  if (!root) throw new Error('Missing XML root');
  return root;
}

function child(node: XmlNode | undefined, name: string) {
  const matches = node?.children.filter((entry) => entry.name === name) ?? [];
  if (matches.length > 1) throw new Error('Duplicate XML field');
  return matches[0];
}

function value(node: XmlNode | undefined, name: string) {
  const field = child(node, name);
  if (field?.children.length) throw new Error('Unexpected nested XML field');
  return field?.text.trim();
}

function object(value: unknown): JsonObject | undefined {
  return value && typeof value === 'object' && !Array.isArray(value)
    ? (value as JsonObject)
    : undefined;
}

function contractDate(fields: JsonObject, key: string) {
  const date = fields[key];
  return typeof date === 'string' ? date.trim().slice(0, 10) : '';
}

export function isActiveEnbekContract(data: JsonValue, day: string) {
  const fields = object(data);
  if (!fields) return false;
  const began = contractDate(fields, 'beginDate');
  const ends = contractDate(fields, 'endDate');
  const terminated = contractDate(fields, 'terminationDate');
  const datesValid = [began, ends, terminated].every(
    (date) => !date || /^\d{4}-\d{2}-\d{2}$/.test(date),
  );
  return (
    datesValid &&
    (!began || began <= day) &&
    (!ends || ends >= day) &&
    (!terminated || terminated > day)
  );
}

export function basicEnbekContractFields(data: JsonValue) {
  const fields = object(data);
  return Object.fromEntries(
    [
      'contractNumber',
      'contractDate',
      'beginDate',
      'endDate',
      'establishedPost',
      'workPlace',
    ].flatMap((key) => {
      const value = fields?.[key];
      return typeof value === 'string' && value.trim()
        ? [[key, value] as const]
        : [];
    }),
  );
}

function responseData(data: JsonObject | undefined) {
  return object(data?.responseData ?? data?.data);
}

function findContaining(node: XmlNode, name: string): XmlNode[] {
  if (child(node, name)) return [node];
  return node.children.flatMap((entry) => findContaining(entry, name));
}

function xmlFields(node: XmlNode): JsonObject {
  const fields = new Map<string, JsonValue[]>();
  for (const entry of node.children) {
    const values = fields.get(entry.name) ?? [];
    values.push(entry.children.length ? xmlFields(entry) : entry.text.trim());
    fields.set(entry.name, values);
  }
  return Object.fromEntries(
    [...fields].map(([name, values]) => [
      name,
      values.length === 1 ? values[0] : values,
    ]),
  );
}

function mergeFields(xml: JsonObject, json: JsonObject): JsonObject {
  const entries = new Map(Object.entries(xml));
  for (const [key, val] of Object.entries(json)) {
    const fromXml = object(entries.get(key));
    const fromJson = object(val);
    entries.set(
      key,
      fromXml && fromJson ? mergeFields(fromXml, fromJson) : val,
    );
  }
  return Object.fromEntries(entries);
}

export function enbekRequestXml(fields: Record<string, string>) {
  return (
    '<request>' +
    Object.entries(fields)
      .map(([key, val]) => '<' + key + '>' + val + '</' + key + '>')
      .join('') +
    '</request>'
  );
}

export function checkSignedRequest(
  xml: string,
  fields: Record<string, string>,
) {
  try {
    const root = parseXml(xml);
    if (
      root.name !== 'request' ||
      root.children.some(
        (entry) =>
          !Object.hasOwn(fields, entry.name) && entry.name !== 'Signature',
      ) ||
      Object.entries(fields).some(([key, val]) => value(root, key) !== val)
    ) {
      throw new Error('Signed request mismatch');
    }
  } catch {
    throw new BadRequestException(
      'Подписанный XML не соответствует запросу Enbek. Подпишите его заново.',
    );
  }
}

export function verifyEnbekEnrollment(
  reply: unknown,
  request: EmployerRequest,
) {
  const data = object(reply);
  if (
    data?.request_id !== request.id ||
    data.employer_bin !== request.employerBin ||
    data.enrolled !== true ||
    data.first_signature_verified !== true
  ) {
    throw new BadGatewayException(
      'Шлюз 1С не подтвердил подключение ЭЦП Enbek.',
    );
  }
}

export function readEnbekContracts(
  reply: unknown,
  request: ImportRequest,
): EnbekContractData[] {
  try {
    const data = object(reply);
    if (
      !data ||
      data.request_id !== request.id ||
      data.employer_bin !== request.employerBin ||
      data.first_signature_verified !== true ||
      data.second_signature_verified !== true ||
      data.schema_validated !== true ||
      typeof data.response_xml !== 'string'
    ) {
      throw new Error('Invalid gateway metadata');
    }
    const response = object(data.response);
    const payload = responseData(response);
    if (
      object(response?.responseStatus)?.code !== '001' ||
      payload?.beginContractDate !== request.periodBegin ||
      payload.endContractDate !== request.periodEnd
    ) {
      throw new Error('Invalid JSON response');
    }
    const soap = parseXml(data.response_xml);
    const body = soap.name === 'Envelope' ? child(soap, 'Body') : undefined;
    const transports = body ? findContaining(body, 'responseInfo') : [];
    const transport = transports.length === 1 ? transports[0] : undefined;
    if (
      value(child(child(transport, 'responseInfo'), 'status'), 'code') !==
      'SCSS001'
    ) {
      throw new Error('SOAP transport rejected');
    }
    const innerData = child(child(transport, 'responseData'), 'data');
    const inner =
      innerData?.children.length === 1
        ? innerData.children[0]
        : innerData?.text.trim()
          ? parseXml(innerData.text.trim())
          : innerData;
    const content = child(inner, 'responseData') ?? child(inner, 'data');
    if (
      value(child(inner, 'responseStatus'), 'code') !== '001' ||
      value(content, 'beginContractDate') !== request.periodBegin ||
      value(content, 'endContractDate') !== request.periodEnd
    ) {
      throw new Error('Invalid inner XML');
    }

    const xmlContracts =
      child(content, 'contractData')?.children.filter(
        (node) => node.name === 'contract',
      ) ?? [];
    const xmlById = new Map(
      xmlContracts.map((node) => [value(node, 'contractId'), node]),
    );
    const raw = object(payload.contractData)?.contract;
    const entries = raw == null ? [] : Array.isArray(raw) ? raw : [raw];
    if (
      entries.length !== xmlContracts.length ||
      xmlById.size !== xmlContracts.length
    ) {
      throw new Error('Inconsistent contracts');
    }
    return entries.map((entry) => {
      const fields = object(entry);
      const id = fields?.contractId;
      const iin = fields?.iin;
      if (
        !fields ||
        typeof id !== 'string' ||
        !id.trim() ||
        typeof iin !== 'string' ||
        !/^\d{12}$/.test(iin) ||
        fields.bin !== request.employerBin
      ) {
        throw new Error('Invalid contract identity');
      }
      const xml = xmlById.get(id);
      if (
        !xml ||
        value(xml, 'iin') !== iin ||
        value(xml, 'bin') !== request.employerBin
      ) {
        throw new Error('Inconsistent contract identity');
      }
      xmlById.delete(id);
      return { id, iin, data: mergeFields(xmlFields(xml), fields) };
    });
  } catch {
    throw new BadGatewayException(
      'Ответ Enbek не прошёл проверку подписи, формата, работодателя или периода. Импорт не выполнен.',
    );
  }
}
