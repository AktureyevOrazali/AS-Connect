import type { Document } from '../api/documents';

export const hrKinds = {
  HIRE: 'Приём на работу',
  TRANSFER: 'Кадровый перевод',
  SALARY: 'Изменение оплаты труда',
  VACATION: 'Предоставление отпуска',
  DISMISSAL: 'Увольнение',
} as const;
export type HrKind = keyof typeof hrKinds;
export const hrKind = (doc: Pick<Document, 'data'>): HrKind =>
  Object.hasOwn(hrKinds, String(doc.data?.hrKind)) ? doc.data!.hrKind as HrKind : 'SALARY';
export const hrTitle = (kind: HrKind) => `Приказ: ${hrKinds[kind].toLocaleLowerCase('ru')}`;

export const calendarDays = (start?: string, end?: string) => {
  const days = Math.round((Date.parse(String(end)?.slice(0, 10)) - Date.parse(String(start)?.slice(0, 10))) / 86400000) + 1;
  return Number.isFinite(days) && days > 0 ? days : 0;
};

export const personnelRequestKinds = {
  'отпуск': 'Ежегодный оплачиваемый трудовой отпуск',
  'без содержания': 'Отпуск без сохранения заработной платы',
  'увольнение': 'Увольнение по собственному желанию',
  'отгул': 'Отгул',
  'больничный': 'Больничный',
  'другое': 'Другое заявление',
} as const;

export function personnelRequestLayout(kind: string, organization = '') {
  const integrator = kind === 'увольнение' && /единый\s+интегратор|(?:^|[^\p{L}])ЕИБП(?:$|[^\p{L}])/iu.test(organization);
  const creator = kind === 'увольнение' && /\bcreator\b/i.test(organization);
  return {
    organization: integrator ? organization.replace(/(интегратор)\s+(бюджетного)/iu, '$1\n$2')
      : creator ? organization.replace(/(дизайнерская)\s+(студия)/iu, '$1\n$2') : organization,
    top: creator ? 75 : 85,
    titleGap: integrator ? 98 : 171,
    signatureGap: integrator ? 49 : 123,
    labeledSignature: integrator,
  };
}

export function personnelRequestText(kind: string, start: string, end: string, extra: string) {
  const date = (s: string) => s ? s.slice(0, 10).split('-').reverse().join('.') : '__________';
  const sameYear = start && end && start.slice(0, 4) === end.slice(0, 4);
  const period = `с ${sameYear ? date(start).slice(0, 5) : date(start)} по ${date(end)} года включительно.`;
  const days = kind === 'отпуск' ? calendarDays(start, end) : 0;
  const duration = `${days || '___'} ${days % 10 === 1 && days % 100 !== 11 ? 'дня' : 'дней'}`;
  const text = kind === 'увольнение' ? `Прошу Вас уволить меня с занимаемой должности по собственному желанию с ${date(start)}г.`
    : kind === 'отпуск' ? `Прошу Вас предоставить мне ежегодный оплачиваемый трудовой отпуск в размере ${duration} ${period}`
    : kind === 'без содержания' ? `Прошу Вас предоставить мне отпуск без сохранения заработной платы ${period}`
    : kind === 'отгул' ? `Прошу Вас предоставить мне дни отдыха (отгул) с ${date(start)} по ${date(end)} включительно.`
    : kind === 'больничный' ? `Прошу Вас оформить моё отсутствие в связи с временной нетрудоспособностью с ${date(start)} по ${date(end)} включительно. Подтверждающий документ предоставлю в установленном порядке.` : '';
  return [text, extra.trim()].filter(Boolean).join('\n\n');
}

export function personnelOrderTexts(kind: HrKind, values: Record<string, string>) {
  const v = (key: string) => values[key]?.trim() || '__________';
  const date = (key: string) => values[key] ? values[key].slice(0, 10).split('-').reverse().join('.') : '__________';
  const days = calendarDays(values.startDate, values.endDate) || '___';
  const paid = values.leaveKind !== 'без содержания';
  const salary = values.salaryMode === 'schedule' ? 'с окладом согласно штатному расписанию' : `с окладом ${Number(values.newSalary || 0).toLocaleString('ru-KZ')} ₸`;
  const salaryKk = values.salaryMode === 'schedule' ? 'штаттық кестеге сәйкес жалақысымен' : `${Number(values.newSalary || 0).toLocaleString('ru-KZ')} ₸ жалақысымен`;
  const contract = `№ ${v('contractNumber')} от ${date('contractDate')}`;
  const contractKk = `${date('contractDate')} күнгі № ${v('contractNumber')}`;
  const ru = kind === 'HIRE'
    ? `Принять ${v('employeeName')} с ${date('startDate')} на должность «${v('position')}» на условиях трудового договора ${contract}, ${salary}.${values.schedule ? `\nУсловия и график работы: ${values.schedule}.` : ''}${values.probation ? `\nИспытательный срок: ${values.probation}.` : ''}`
    : kind === 'DISMISSAL'
      ? `Расторгнуть с ${date('startDate')} трудовой договор ${contract} с ${v('employeeName')}, должность «${v('position')}», ${v('dismissalBasis')}.\n\nБухгалтерии произвести окончательный расчёт, включая компенсацию за неиспользованные дни оплачиваемого трудового отпуска при наличии.`
      : `Предоставить ${v('employeeName')}, должность «${v('position')}», ${paid ? 'ежегодный оплачиваемый трудовой отпуск' : 'отпуск без сохранения заработной платы'} продолжительностью ${days} календарных дней с ${date('startDate')} по ${date('endDate')} включительно.${paid ? `\nЗа период работы с ${date('workPeriodStart')} по ${date('workPeriodEnd')}.\n\nБухгалтерии произвести выплату за трудовой отпуск.` : ''}`;
  const kk = kind === 'HIRE'
    ? `${v('employeeName')} ${date('startDate')} бастап «${v('positionKk')}» лауазымына ${contractKk} еңбек шартының талаптарына сәйкес ${salaryKk} жұмысқа қабылдансын.`
    : kind === 'DISMISSAL'
      ? `«${v('positionKk')}» лауазымындағы ${v('employeeName')} қызметкерімен жасалған ${contractKk} еңбек шарты ${date('startDate')} бастап ${v('dismissalBasisKk')} бұзылсын.\n\nБухгалтерия қызметкерге тиесілі барлық сомаларды, оның ішінде пайдаланылмаған ақылы еңбек демалысы күндері үшін өтемақыны (болған жағдайда) төлесін.`
      : `${v('employeeName')}, «${v('positionKk')}» лауазымы, ${date('startDate')} бастап ${date('endDate')} дейін қоса алғанда ұзақтығы ${days} күнтізбелік күн ${paid ? 'жыл сайынғы ақылы еңбек демалысы' : 'жалақы сақталмайтын демалыс'} берілсін.${paid ? `\nЖұмыс кезеңі: ${date('workPeriodStart')} — ${date('workPeriodEnd')}.\n\nБухгалтерия еңбек демалысы үшін төлем жүргізсін.` : ''}`;
  const titleKk = kind === 'HIRE' ? 'Жұмысқа қабылдау туралы' : kind === 'DISMISSAL' ? 'Еңбек шартын бұзу туралы' : paid ? 'Жыл сайынғы ақылы еңбек демалысын беру туралы' : 'Жалақы сақталмайтын демалыс беру туралы';
  return {
    titleRu: kind === 'HIRE' ? 'О приёме на работу' : kind === 'DISMISSAL' ? 'О расторжении трудового договора' : paid ? 'О предоставлении ежегодного оплачиваемого трудового отпуска' : 'О предоставлении отпуска без сохранения заработной платы',
    ru: `ПРИКАЗЫВАЮ:\n\n${ru}\n\nОснование: ${v('reason')}.${values.additional ? `\n\n${values.additional.trim()}` : ''}`,
    kk: `БҰЙЫРАМЫН:\n\n${kk}\n\nНегіздеме: ${v('reasonKk')}.${values.additionalKk ? `\n\n${values.additionalKk.trim()}` : ''}`,
    titleKk,
  };
}

export function hrOrderText(kind: HrKind, values: Record<string, string>): string {
  if (values.templateVersion === '2' && ['HIRE', 'VACATION', 'DISMISSAL'].includes(kind)) {
    const texts = personnelOrderTexts(kind, values);
    return values.language === 'kk' ? texts.kk : values.language === 'ru' ? texts.ru : `${texts.ru}\n\n${texts.titleKk}\n\n${texts.kk}`;
  }
  const v = (key: string) => values[key]?.trim() || '__________';
  const salary = `${Number(values.newSalary || 0).toLocaleString('ru-KZ')} ₸`;
  const date = values.startDate ? values.startDate.split('-').reverse().join('.') : '__________';
  const intro = {
    HIRE: `Принять ${v('employeeName')} на работу с ${date} на должность «${v('position')}» в подразделение «${v('departmentName')}».\nУстановить должностной оклад ${salary}. Условия работы: ${v('schedule')}. Испытательный срок: ${v('probation')}.`,
    TRANSFER: `Перевести ${v('employeeName')} с ${date} на должность «${v('position')}» в подразделение «${v('targetDepartment')}».\nУстановить должностной оклад ${salary}. Условия работы: ${v('schedule')}.`,
    SALARY: `Установить ${v('employeeName')} с ${date} должностной оклад ${salary} и бонус ${Number(values.newBonus || 0).toLocaleString('ru-KZ')} ₸.`,
    VACATION: `Предоставить ${v('employeeName')} ежегодный оплачиваемый отпуск с ${date} по ${values.endDate ? values.endDate.split('-').reverse().join('.') : '__________'}.`,
    DISMISSAL: `Прекратить трудовые отношения с ${v('employeeName')} с ${date}.\nОснование прекращения: ${v('reason')}.`,
  };
  return `ПРИКАЗЫВАЮ:\n\n${intro[kind]}\n\nОснование: ${v('reason')}.\n${values.contractNumber ? `Трудовой договор: ${values.contractNumber}.\n` : ''}${values.additional?.trim() || ''}`.trim();
}
