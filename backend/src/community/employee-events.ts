import { employeeBirthDate } from '../common/employee-birth-date';
import { portalCalendarDate as companyDay } from '../common/portal-time';

export { companyDay };

export function birthdayToday(
  value: string | null,
  now = new Date(),
  iin?: string | null,
) {
  const today = companyDay(now);
  return employeeBirthDate(value, iin, today)?.slice(5) === today.slice(5);
}
