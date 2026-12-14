export interface HolidayEntry {
  date: string;
  name: string;
}

/**
 * Возвращает перечень официальных нерабочих праздничных дней Республики Казахстан
 * на указанный год. Даты приведены по местному времени (формат YYYY-MM-DD).
 * Список может быть скорректирован пользователем после автозаполнения.
 */
export function getKazakhstanHolidays(year: number): HolidayEntry[] {
  const holidays: HolidayEntry[] = [
    { date: `${year}-01-01`, name: 'Новый год' },
    { date: `${year}-01-02`, name: 'Новый год (перенос)' },
    { date: `${year}-03-08`, name: 'Международный женский день' },
    { date: `${year}-03-21`, name: 'Наурыз' },
    { date: `${year}-03-22`, name: 'Наурыз' },
    { date: `${year}-03-23`, name: 'Наурыз' },
    { date: `${year}-05-01`, name: 'Праздник единства народа Казахстана' },
    { date: `${year}-05-07`, name: 'День защитника Отечества' },
    { date: `${year}-05-09`, name: 'День Победы' },
    { date: `${year}-07-06`, name: 'День столицы' },
    { date: `${year}-08-30`, name: 'День Конститции РК' },
    { date: `${year}-12-16`, name: 'День независимости РК' },
    { date: `${year}-12-17`, name: 'День независимости РК' },
  ];

  return holidays;
}
