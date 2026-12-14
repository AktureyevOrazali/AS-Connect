import 'reflect-metadata';
import { plainToInstance } from 'class-transformer';
import { validateSync } from 'class-validator';
import { CreateDocumentDto } from './dto/create-document.dto';

describe('Hire draft request validation', () => {
  const draft = {
    type: 'HR_CHANGE',
    departmentId: '9bca8297-5477-47eb-8200-ece25e707173',
    clientDraftKey: '9bca8297-5477-47eb-8200-ece25e707174',
    data: { hrKind: 'HIRE' },
    newEmployee: {
      name: 'Новый сотрудник',
      iin: '990101123456',
      birthDate: '1999-01-01',
    },
  };
  const errors = (data: object) =>
    validateSync(plainToInstance(CreateDocumentDto, data), {
      whitelist: true,
      forbidNonWhitelisted: true,
    });
  it('accepts a new hire without an existing person ID', () => {
    expect(errors(draft)).toEqual([]);
    expect(errors({ ...draft, personId: '' })).toEqual([]);
  });
  it('continues requiring a person ID for ordinary documents', () => {
    expect(
      errors({ type: 'HR_CHANGE', departmentId: draft.departmentId }).map(
        (e) => e.property,
      ),
    ).toContain('personId');
  });
  it('validates nested personnel data and prevents account fields from being supplied', () => {
    expect(
      errors({
        ...draft,
        newEmployee: {
          ...draft.newEmployee,
          iin: '123',
          birthDate: '1999-02-31',
          email: 'invalid',
          role: 'DIRECTOR',
        },
      }).map((e) => e.property),
    ).toContain('newEmployee');
  });
});
