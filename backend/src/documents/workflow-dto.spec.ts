import { plainToInstance } from 'class-transformer';
import { validate } from 'class-validator';
import { SignDocumentDto } from './dto/workflow.dto';

describe('CMS signature transport validation', () => {
  const check = (cms: string) =>
    validate(plainToInstance(SignDocumentDto, { cms, hash: 'a'.repeat(64) }));
  it('accepts canonical base64 produced by PEM normalization', async () => {
    expect(await check('MAMCAQE=')).toEqual([]);
  });
  it('keeps rejecting malformed signatures with a readable message', async () => {
    for (const cms of [
      '-----BEGIN CMS-----\nMAMCAQE=\n-----END CMS-----',
      'MAMC\nAQE=',
      'not-base64',
    ]) {
      const errors = await check(cms);
      expect(
        errors.find((error) => error.property === 'cms')?.constraints?.isBase64,
      ).toContain('CMS-подпись');
    }
  });
});
