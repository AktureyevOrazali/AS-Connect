import { ArgumentsHost, Catch, ExceptionFilter } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import type { Response } from 'express';

@Catch(
  Prisma.PrismaClientKnownRequestError,
  Prisma.PrismaClientUnknownRequestError,
)
export class PrismaExceptionFilter implements ExceptionFilter {
  catch(
    error:
      | Prisma.PrismaClientKnownRequestError
      | Prisma.PrismaClientUnknownRequestError,
    host: ArgumentsHost,
  ) {
    const response = host.switchToHttp().getResponse<Response>();
    if (error.message.includes('TIMESHEET_CLOSED')) {
      response.status(409).json({
        statusCode: 409,
        message:
          'Табель месяца закрыт. Сначала откройте корректировку с причиной',
      });
      return;
    }
    const errors: Record<string, [number, string]> = {
      P2002: [409, 'Запись с такими уникальными данными уже существует'],
      P2003: [409, 'Операция нарушает связи с другими записями'],
      P2025: [404, 'Запись не найдена'],
    };
    const [statusCode, message] = errors[
      'code' in error ? error.code : 'unknown'
    ] ?? [500, 'Ошибка базы данных'];
    response.status(statusCode).json({ statusCode, message });
  }
}
