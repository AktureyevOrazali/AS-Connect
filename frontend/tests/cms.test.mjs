import test from 'node:test';
import assert from 'node:assert/strict';
import { normalizeCms, cmsFromFile } from '../src/utils/cms.ts';
import { readOrganizationCertificate, signWithNCALayer } from '../src/utils/ncalayer.ts';

// Transport fixtures, not real signatures or personal certificates.
const der = Uint8Array.from([0x30, 0x03, 0x02, 0x01, 0x01]);
const base64 = 'MAMCAQE=';
const pem = `-----BEGIN CMS-----\r\nMAMC\r\nAQE=\r\n-----END CMS-----`;

test('NCALayer PEM and wrapped base64 become the same canonical bytes', () => {
  for (const value of [pem, base64, '\ufeff' + pem, ' MAMC\nAQE=\t', 'MAMCAQE']) {
    assert.equal(normalizeCms(value), base64);
    assert.deepEqual(Uint8Array.from(atob(normalizeCms(value)), c => c.charCodeAt(0)), der);
  }
  assert.equal(normalizeCms(pem.replaceAll('CMS', 'PKCS7')), base64);
});

test('binary DER, PEM and base64 files are not double-encoded', () => {
  for (const bytes of [der, new TextEncoder().encode(pem), new TextEncoder().encode(base64)]) {
    assert.equal(cmsFromFile(bytes), base64);
  }
});

test('malformed signatures, mismatched envelopes and multiple signatures fail locally', () => {
  for (const value of ['', 'not base64!', pem.replace('END CMS', 'END CERTIFICATE'), pem + '\n' + pem, '-----BEGIN CERTIFICATE-----\nMAMCAQE=\n-----END CERTIFICATE-----', 'A===', 'AB==', 'A'.repeat(250004)]) {
    assert.throws(() => normalizeCms(value), /CMS/);
  }
  assert.throws(() => cmsFromFile(new Uint8Array()), /CMS/);
});

test('NCALayer response formats normalize before returning a signature', async () => {
  const original = globalThis.WebSocket;
  let socket;
  globalThis.WebSocket = class {
    constructor() { socket = this; }
    send(message) { this.request = JSON.parse(message); }
    close() { this.onclose?.(); }
  };
  try {
    for (const result of [pem, [pem], { signatures: pem }, { signatures: [pem] }]) {
      const signature = signWithNCALayer('eyJpZCI6MX0=');
      socket.onopen();
      assert.equal(socket.request.args.signingParams.decode, true);
      assert.equal(socket.request.args.data, 'eyJpZCI6MX0=');
      socket.onmessage({ data: JSON.stringify({ version: 'notification' }) });
      socket.onmessage({ data: JSON.stringify({ status: true, body: { result } }) });
      assert.equal(await signature, base64);
    }
    const multiple = signWithNCALayer('eyJpZCI6MX0=');
    socket.onmessage({ data: JSON.stringify({ status: true, body: { result: [pem, pem] } }) });
    await assert.rejects(multiple, /не вернул подпись/);
  } finally { globalThis.WebSocket = original; }
});

test('NCALayer XML signing forwards the XML and preserves the returned bytes', async () => {
  const original = globalThis.WebSocket;
  let socket;
  globalThis.WebSocket = class {
    constructor(url) { this.url = url; socket = this; }
    send(message) { this.request = JSON.parse(message); }
    close() { this.onclose?.(); }
  };
  try {
    const data = '<request><code>001</code></request>';
    const signed = ' \r\n<request><code>001</code><Signature/></request>\r\n';
    for (const payload of [{ body: { result: [signed] } }, { result: signed }]) {
      const signature = signWithNCALayer(data, 'xml');
      socket.onopen();
      assert.equal(socket.url, 'wss://127.0.0.1:13579/');
      assert.deepEqual(socket.request, {
        module: 'kz.gov.pki.knca.basics',
        method: 'sign',
        args: { format: 'xml', data, signingParams: {}, signerParams: { extKeyUsageOids: ['1.3.6.1.5.5.7.3.4'] }, locale: 'ru' },
      });
      socket.onmessage({ data: JSON.stringify({ status: true, ...payload }) });
      assert.equal(await signature, signed);
    }
  } finally { globalThis.WebSocket = original; }
});

test('NCALayer key information reads the organization BIN without using the signer IIN', async () => {
  const original = globalThis.WebSocket;
  let socket;
  globalThis.WebSocket = class {
    constructor() { socket = this; }
    send(message) { this.request = JSON.parse(message); }
    close() { this.onclose?.(); }
  };
  try {
    const cert = readOrganizationCertificate();
    socket.onopen();
    assert.deepEqual(socket.request, {
      module: 'kz.gov.pki.knca.commonUtils', method: 'getKeyInfo', args: ['PKCS12'],
    });
    socket.onmessage({ data: JSON.stringify({
      code: '200', responseObject: { subjectDn: 'CN=Test, SERIALNUMBER=IIN000000000001, O="Company, Ltd", OU=BIN000000000002' },
    }) });
    assert.deepEqual(await cert, { bin: '000000000002', name: '"Company, Ltd"' });
    const personal = readOrganizationCertificate();
    socket.onmessage({ data: JSON.stringify({
      code: '200', responseObject: { subjectDn: 'CN=Test, SERIALNUMBER=IIN000000000001' },
    }) });
    await assert.rejects(personal, /нет однозначного БИН/);
  } finally { globalThis.WebSocket = original; }
});
