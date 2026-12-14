import { ArgumentsHost } from '@nestjs/common';
/* eslint-disable @typescript-eslint/no-unsafe-assignment -- Jest asymmetric matchers are typed as any. */
import { Prisma } from '@prisma/client';
import { PrismaExceptionFilter } from './prisma-exception.filter';
describe('Database protection errors', () => {
  it('returns a clear conflict for a PostgreSQL trigger surfaced as an unknown Prisma error', () => {
    const json = jest.fn(),
      status = jest.fn().mockReturnValue({ json });
    const host = {
      switchToHttp: () => ({ getResponse: () => ({ status }) }),
    } as unknown as ArgumentsHost;
    new PrismaExceptionFilter().catch(
      new Prisma.PrismaClientUnknownRequestError('Postgres: TIMESHEET_CLOSED', {
        clientVersion: '6.19.3',
      }),
      host,
    );
    expect(status).toHaveBeenCalledWith(409);
    expect(json).toHaveBeenCalledWith(
      expect.objectContaining({
        statusCode: 409,
        message: expect.stringContaining('закрыт'),
      }),
    );
  });
});
