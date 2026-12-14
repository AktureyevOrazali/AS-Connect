/* Jest asymmetric matchers intentionally return untyped matcher values. */
/* eslint-disable @typescript-eslint/no-unsafe-assignment */
import { DocumentsService } from './documents.service';
import { PrismaService } from '../prisma/prisma.service';
import { DocumentType } from '@prisma/client';
import { DocumentLineType } from './dto/document-line.dto';
describe('Document money at persistence boundaries', () => {
  const db = {
    person: { findUnique: jest.fn() },
    document: { create: jest.fn() },
  };
  const service = new DocumentsService(db as unknown as PrismaService);
  const author = { userId: 'author', email: 'a@test', role: 'NONE' as const };
  const base = {
    type: DocumentType.ADVANCE,
    personId: 'person',
    departmentId: 'department',
    amount: 100,
  };
  beforeEach(() => {
    jest.clearAllMocks();
    db.person.findUnique.mockResolvedValue({
      departmentId: 'department',
      user: { id: 'author' },
    });
  });
  it('rejects negative line totals even when the supplied document amount is positive', async () => {
    await expect(
      service.create(
        {
          ...base,
          lines: [
            {
              lineType: DocumentLineType.ITEM,
              name: 'Cost',
              quantity: -1,
              unitPrice: 10,
            },
          ],
        },
        author,
      ),
    ).rejects.toThrow('строки');
    expect(db.document.create).not.toHaveBeenCalled();
  });
  it('rejects inconsistent explicit totals', async () => {
    await expect(
      service.create(
        {
          ...base,
          lines: [
            {
              lineType: DocumentLineType.ITEM,
              name: 'Cost',
              quantity: 2,
              unitPrice: 10,
              totalAmount: 19,
            },
          ],
        },
        author,
      ),
    ).rejects.toThrow('не совпадает');
  });
  it('calculates the authoritative amount in cents', async () => {
    await service.create(
      {
        ...base,
        lines: [
          {
            lineType: DocumentLineType.ITEM,
            name: 'Cost',
            quantity: 3,
            unitPrice: 0.1,
          },
        ],
      },
      author,
    );
    expect(db.document.create).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({ amount: 0.3 }),
      }),
    );
  });
});
