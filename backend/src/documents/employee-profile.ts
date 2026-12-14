import { plainToInstance } from 'class-transformer';
import { validateSync } from 'class-validator';
import { EmployeeProfileDto } from './dto/new-hire.dto';

export function employeeProfile(value: unknown): {
  data: EmployeeProfileDto;
  valid: boolean;
} {
  if (!value || typeof value !== 'object' || Array.isArray(value))
    return { data: {}, valid: value == null };
  const keys = [
    'birthDate',
    'phone',
    'email',
    'address',
    'birthPlace',
    'citizenship',
    'marital',
  ];
  const data = plainToInstance(
    EmployeeProfileDto,
    Object.fromEntries(
      Object.entries(value).filter(
        ([key, field]) => keys.includes(key) && field !== '',
      ),
    ),
  );
  const valid =
    !validateSync(data, { whitelist: true, forbidNonWhitelisted: true })
      .length &&
    (!data.birthDate ||
      (/^\d{4}-\d{2}-\d{2}$/.test(data.birthDate) &&
        data.birthDate <= new Date().toISOString().slice(0, 10)));
  return { data, valid };
}
