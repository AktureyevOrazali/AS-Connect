import { portalCalendarDate } from './portal-time';

function validBirthDate(value?: string | null): value is string {
  if (!value || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const date = new Date(`${value}T00:00:00.000Z`);
  return (
    Number.isFinite(date.getTime()) && date.toISOString().slice(0, 10) === value
  );
}

export function birthDateFromIin(iin?: string | null) {
  const match = iin?.trim().match(/^(\d{2})(\d{2})(\d{2})([1-6])\d{5}$/);
  if (!match) return null;
  const [, year, month, day, centuryCode] = match;
  const century = 18 + Math.floor((Number(centuryCode) - 1) / 2);
  const date = `${century}${year}-${month}-${day}`;
  return validBirthDate(date) ? date : null;
}

export function employeeBirthDate(
  value?: string | null,
  iin?: string | null,
  today = portalCalendarDate(),
) {
  const date =
    validBirthDate(value) && value <= today ? value : birthDateFromIin(iin);
  return date && date <= today ? date : null;
}
