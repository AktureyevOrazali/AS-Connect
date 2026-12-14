import {
  checkSignedRequest,
  basicEnbekContractFields,
  isActiveEnbekContract,
  readEnbekContracts,
  verifyEnbekEnrollment,
} from './enbek-protocol';

const request = {
  id: 'test-request',
  employerBin: '250140000001',
  periodBegin: '2026-01-01',
  periodEnd: '2026-11-30',
};
const first = {
  contractId: 'contract-1',
  contractNumber: '001',
  iin: '000000000001',
  bin: request.employerBin,
};
const second = { ...first, contractId: 'contract-2', endDate: '2026-11-15' };

function fixture(single = false, inline = false) {
  const contracts = single ? [first] : [first, second];
  const xmlContracts = contracts
    .map(
      (contract) =>
        '<contract>' +
        Object.entries(contract)
          .map(([name, value]) => '<' + name + '>' + value + '</' + name + '>')
          .join('') +
        '<extra><name>Ответ Enbek</name></extra></contract>',
    )
    .join('');
  const responseData = {
    beginContractDate: request.periodBegin,
    endContractDate: request.periodEnd,
    contractData: { contract: single ? first : contracts },
  };
  const key = inline ? 'data' : 'responseData';
  const body = `<response><responseStatus><code>001</code></responseStatus><${key}><beginContractDate>${request.periodBegin}</beginContractDate><endContractDate>${request.periodEnd}</endContractDate><contractData>${xmlContracts}</contractData></${key}></response>`;
  return {
    employer_bin: request.employerBin,
    request_id: request.id,
    first_signature_verified: true,
    second_signature_verified: true,
    schema_validated: true,
    response_xml: `<s:Envelope xmlns:s="http://schemas.xmlsoap.org/soap/envelope/"><s:Body><outer><responseInfo><status><code>SCSS001</code></status></responseInfo><responseData><data>${inline ? body : '<![CDATA[' + body + ']]>'}</data></responseData></outer></s:Body></s:Envelope>`,
    response: { responseStatus: { code: '001' }, [key]: responseData },
  };
}

describe('Enbek gateway validation', () => {
  it('keeps old contracts active through their end date and excludes terminated or future contracts', () => {
    const day = '2026-12-04';
    const old = { beginDate: '2000-07-01', terminationDate: null };
    expect(isActiveEnbekContract(old, day)).toBe(true);
    expect(isActiveEnbekContract({ ...old, endDate: day }, day)).toBe(true);
    expect(isActiveEnbekContract({ ...old, endDate: '2026-12-03' }, day)).toBe(
      false,
    );
    expect(isActiveEnbekContract({ ...old, terminationDate: day }, day)).toBe(
      false,
    );
    expect(
      isActiveEnbekContract({ ...old, beginDate: '2026-12-05' }, day),
    ).toBe(false);
    expect(
      isActiveEnbekContract({ ...old, terminationDate: '2026-12-05' }, day),
    ).toBe(true);
  });

  it('returns only populated employee card fields and preserves leading zeroes', () => {
    expect(
      basicEnbekContractFields({
        contractNumber: '0001',
        beginDate: '2000-07-01',
        endDate: '',
        establishedPost: 'Engineer',
        workPlaceKato: '791710000',
        workPlace: 'Office',
        iin: '000000000001',
      }),
    ).toEqual({
      contractNumber: '0001',
      beginDate: '2000-07-01',
      establishedPost: 'Engineer',
      workPlace: 'Office',
    });
  });

  it('retains all fields, leading zeroes and all contracts', () => {
    const result = readEnbekContracts(fixture(), request);
    expect(result).toMatchObject([
      {
        id: first.contractId,
        iin: first.iin,
        data: { ...first, extra: { name: 'Ответ Enbek' } },
      },
      { id: second.contractId, iin: second.iin, data: second },
    ]);
  });

  it('accepts a single object and inline XML with the alternative data element', () => {
    expect(readEnbekContracts(fixture(true, true), request)).toHaveLength(1);
  });

  it.each([
    { employer_bin: '250140000002' },
    { request_id: 'another-request' },
    { first_signature_verified: false },
    { second_signature_verified: 'true' },
    { schema_validated: false },
  ])('rejects mismatched metadata %j', (override) => {
    expect(() =>
      readEnbekContracts({ ...fixture(), ...override }, request),
    ).toThrow();
  });

  it.each([
    ['SCSS001', 'SCSS002'],
    ['<code>001</code>', '<code>002</code>'],
    ['2026-11-30', '2026-11-29'],
    ['<iin>000000000001</iin>', '<iin>000000000002</iin>'],
    ['<bin>250140000001</bin>', '<bin>250140000002</bin>'],
  ])('rejects changed SOAP content %s', (before, after) => {
    const reply = fixture();
    reply.response_xml = reply.response_xml.replace(before, after);
    expect(() => readEnbekContracts(reply, request)).toThrow();
  });

  it('rejects an accepted enrollment response for a different employer', () => {
    expect(() =>
      verifyEnbekEnrollment(
        {
          request_id: request.id,
          employer_bin: '250140000002',
          enrolled: true,
          first_signature_verified: true,
        },
        request,
      ),
    ).toThrow();
  });

  it('rejects changing employer or repeating a field in the signed request', () => {
    const fields = { code: '001', bin: request.employerBin };
    expect(() =>
      checkSignedRequest(
        '<request><code>001</code><bin>250140000001</bin><Signature/></request>',
        fields,
      ),
    ).not.toThrow();
    expect(() =>
      checkSignedRequest(
        '<request><code>001</code><bin>250140000002</bin></request>',
        fields,
      ),
    ).toThrow();
    expect(() =>
      checkSignedRequest(
        '<request><code>001</code><bin>250140000001</bin><bin>250140000002</bin></request>',
        fields,
      ),
    ).toThrow();
  });
});
