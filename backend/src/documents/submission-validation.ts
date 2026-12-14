import { employeeProfile } from './employee-profile';

export interface SubmissionIssue {
  code: string;
  field: string;
  message: string;
}
export interface SubmissionDocument {
  type: string;
  subject?: string | null;
  comment?: string | null;
  amount?: number | null;
  startDate?: Date | null;
  endDate?: Date | null;
  destination?: string | null;
  data?: unknown;
  person?: { status?: string | null; departmentId?: string | null };
  departmentId?: string;
  lines: {
    name: string;
    lineType?: string;
    personId?: string | null;
    quantity: number;
    unitPrice?: number | null;
    totalAmount?: number | null;
  }[];
  attachments: { originalName: string; fileName: string; path: string }[];
}
export const moneyValid = (value: unknown) =>
  typeof value === 'number' &&
  Number.isFinite(value) &&
  value >= 0 &&
  Math.abs(value * 100 - Math.round(value * 100)) < 0.00001;
export function submissionIssues(doc: SubmissionDocument): SubmissionIssue[] {
  const issues: SubmissionIssue[] = [];
  const add = (code: string, field: string, message: string) =>
    issues.push({ code, field, message });
  const data =
    doc.data && typeof doc.data === 'object' && !Array.isArray(doc.data)
      ? (doc.data as Record<string, unknown>)
      : {};
  if (doc.person?.status === 'fired')
    add(
      'person.inactive',
      'personId',
      'Сотрудник уволен. Выберите действующего сотрудника.',
    );
  if (
    doc.person?.departmentId &&
    doc.departmentId &&
    doc.person.departmentId !== doc.departmentId
  )
    add(
      'department.changed',
      'departmentId',
      'Подразделение сотрудника изменилось. Создайте новый документ с актуальным подразделением.',
    );
  if (doc.type === 'LETTER' && !doc.subject?.trim())
    add('subject.required', 'subject', 'Заполните тему письма.');
  if (doc.type === 'LETTER' && !doc.comment?.trim() && !doc.lines.length)
    add(
      'comment.required',
      'comment',
      'Заполните содержание письма или добавьте позиции.',
    );
  if (
    (doc.type === 'ADVANCE' ||
      (doc.type === 'LEAVE' && data.kind === 'другое')) &&
    !doc.comment?.trim()
  )
    add(
      'comment.required',
      'comment',
      doc.type === 'ADVANCE'
        ? 'Укажите назначение аванса.'
        : 'Укажите содержание заявления.',
    );
  if (/\{\{[^}]+\}\}/.test(`${doc.subject || ''}\n${doc.comment || ''}`))
    add(
      'template.incomplete',
      'comment',
      'В тексте остались незаполненные поля шаблона.',
    );
  if (doc.amount != null && !moneyValid(doc.amount))
    add(
      'amount.invalid',
      'amount',
      'Сумма должна быть неотрицательным числом с точностью до тиынов.',
    );
  if (doc.type === 'ADVANCE' && !(Number(doc.amount) > 0))
    add('amount.required', 'amount', 'Укажите сумму аванса больше нуля.');
  const periodRequired =
    doc.type === 'TRIP' || (doc.type === 'LEAVE' && data.kind !== 'другое');
  if (periodRequired && !doc.startDate)
    add(
      'date.start.required',
      'startDate',
      'Проверьте даты документа: укажите дату начала.',
    );
  if (periodRequired && data.kind !== 'увольнение' && !doc.endDate)
    add(
      'date.end.required',
      'endDate',
      'Проверьте даты документа: укажите дату окончания.',
    );
  if (
    (doc.startDate && !Number.isFinite(doc.startDate.getTime())) ||
    (doc.endDate && !Number.isFinite(doc.endDate.getTime())) ||
    (doc.startDate && doc.endDate && doc.endDate < doc.startDate)
  )
    add(
      'date.order',
      'endDate',
      'Проверьте даты документа: окончание должно быть не раньше начала.',
    );
  if (doc.type === 'TRIP' && !doc.destination?.trim())
    add('destination.required', 'destination', 'Укажите место командировки.');
  if (doc.type === 'TRIP' && !doc.subject?.trim())
    add('subject.required', 'subject', 'Укажите цель командировки.');
  if (
    doc.type === 'LETTER' &&
    data.template === 'payment' &&
    !doc.attachments.length
  )
    add(
      'attachment.payment',
      'attachments',
      'Приложите счёт или подтверждающий документ для оплаты.',
    );
  doc.lines.forEach((line, index) => {
    const field = `lines.${index}`;
    if (!line.name?.trim() || (line.lineType === 'PERSON' && !line.personId))
      add(
        'line.incomplete',
        field,
        `Строка ${index + 1}: заполните наименование и сотрудника либо удалите строку.`,
      );
    if (!Number.isFinite(line.quantity) || line.quantity <= 0)
      add(
        'line.quantity',
        field,
        `Строка ${index + 1}: количество должно быть больше нуля.`,
      );
    if (
      (line.unitPrice != null && !moneyValid(line.unitPrice)) ||
      (line.totalAmount != null && !moneyValid(line.totalAmount))
    )
      add(
        'line.amount',
        field,
        `Строка ${index + 1}: проверьте цену и сумму, допускается не более двух знаков после запятой.`,
      );
    if (
      line.unitPrice != null &&
      line.totalAmount != null &&
      moneyValid(line.unitPrice) &&
      moneyValid(line.totalAmount) &&
      Math.round(line.quantity * line.unitPrice * 100) !==
        Math.round(line.totalAmount * 100)
    )
      add(
        'line.total',
        field,
        `Строка ${index + 1}: итог не совпадает с количеством × ценой.`,
      );
  });
  if (doc.type === 'TRIP' && data.employees !== undefined) {
    if (!Array.isArray(data.employees) || !data.employees.length)
      add('trip.people', 'tripEmployees', 'Добавьте участников командировки.');
    else {
      const ids = new Set<string>();
      let total = 0,
        valid = true;
      for (const [index, entry] of data.employees.entries()) {
        const employee =
          entry && typeof entry === 'object' && !Array.isArray(entry)
            ? (entry as Record<string, unknown>)
            : {};
        if (
          typeof employee.personId !== 'string' ||
          !employee.personId ||
          ids.has(employee.personId)
        ) {
          add(
            'trip.people',
            'tripEmployees',
            `Участник ${index + 1}: выберите сотрудника без повторов.`,
          );
          valid = false;
        }
        if (typeof employee.personId === 'string') ids.add(employee.personId);
        for (const cost of [
          'daily',
          'stay',
          'transport',
          'taxi',
          'fuel',
          'office',
        ]) {
          const amount = employee[cost] ?? 0;
          if (!moneyValid(amount)) {
            add(
              'trip.cost',
              'amount',
              `Участник ${index + 1}: расходы должны быть неотрицательными суммами с точностью до тиынов.`,
            );
            valid = false;
            break;
          }
          total += Math.round((amount as number) * 100);
        }
      }
      if (valid && doc.amount != null && total !== Math.round(doc.amount * 100))
        add(
          'trip.total',
          'amount',
          'Сумма командировки не совпадает с расходами участников.',
        );
    }
  }
  const seen = new Set<string>();
  // Structured orders are validated separately; historic salary documents remain compatible.
  if (doc.type === 'HR_CHANGE' && data.hrKind !== undefined) {
    const kind = typeof data.hrKind === 'string' ? data.hrKind : '';
    if (kind === 'HIRE' && !employeeProfile(data.employeeProfile).valid)
      add(
        'hr.profile',
        'employeeProfile',
        'Проверьте дату рождения и контактные данные сотрудника.',
      );
    if (
      kind === 'HIRE' &&
      data.employeeIin &&
      (typeof data.employeeIin !== 'string' ||
        !/^\d{12}$/.test(data.employeeIin))
    )
      add('hr.iin', 'employeeIin', 'ИИН должен содержать 12 цифр.');
    if (!['HIRE', 'TRANSFER', 'SALARY', 'VACATION', 'DISMISSAL'].includes(kind))
      add('hr.kind', 'hrKind', 'Выберите вид кадрового приказа.');
    if (!doc.startDate)
      add('hr.date', 'startDate', 'Укажите дату действия приказа.');
    if (!doc.comment?.trim())
      add('hr.content', 'comment', 'Заполните текст приказа.');
    if (
      data.language !== 'kk' &&
      (typeof data.reason !== 'string' || !data.reason.trim())
    )
      add('hr.reason', 'reason', 'Укажите основание приказа.');
    if (['HIRE', 'TRANSFER'].includes(kind)) {
      for (const field of data.templateVersion === '2' && kind === 'HIRE'
        ? ['position']
        : ['position', 'schedule'])
        if (typeof data[field] !== 'string' || !data[field].trim())
          add(
            `hr.${field}`,
            field,
            field === 'position'
              ? 'Укажите должность.'
              : 'Укажите условия и график работы.',
          );
    }
    if (
      kind === 'HIRE' &&
      data.templateVersion !== '2' &&
      (typeof data.probation !== 'string' || !data.probation.trim())
    )
      add(
        'hr.probation',
        'probation',
        'Укажите испытательный срок или отсутствие испытания.',
      );
    if (
      kind === 'TRANSFER' &&
      (typeof data.targetDepartment !== 'string' ||
        !data.targetDepartment.trim())
    )
      add('hr.department', 'targetDepartment', 'Укажите новое подразделение.');
    if (kind === 'VACATION' && !doc.endDate)
      add('hr.endDate', 'endDate', 'Укажите окончание отпуска.');
    if (
      ['HIRE', 'TRANSFER', 'SALARY'].includes(kind) &&
      !(
        kind === 'HIRE' &&
        data.templateVersion === '2' &&
        data.salaryMode === 'schedule'
      ) &&
      !moneyValid(data.newSalary)
    )
      add('hr.salary', 'newSalary', 'Проверьте новый оклад.');
    if (
      data.templateVersion === '2' &&
      ['HIRE', 'VACATION', 'DISMISSAL'].includes(kind)
    ) {
      const required = ['employeeName', 'position'];
      if (data.language !== 'ru') required.push('positionKk', 'reasonKk');
      if (['HIRE', 'DISMISSAL'].includes(kind))
        required.push('contractNumber', 'contractDate');
      if (kind === 'DISMISSAL') {
        required.push('dismissalBasis');
        if (data.language !== 'ru') required.push('dismissalBasisKk');
      }
      if (kind === 'VACATION' && data.leaveKind !== 'без содержания')
        required.push('workPeriodStart', 'workPeriodEnd');
      for (const field of required)
        if (typeof data[field] !== 'string' || !data[field].trim())
          add(
            `hr.${field}`,
            field,
            `Заполните поле «${({ employeeName: 'ФИО', position: 'Должность', positionKk: 'Лауазымы', reasonKk: 'Негіздеме', contractNumber: 'Номер договора', contractDate: 'Дата договора', dismissalBasis: 'Основание увольнения', dismissalBasisKk: 'Бұзу негізі', workPeriodStart: 'Рабочий период с', workPeriodEnd: 'Рабочий период по' } as Record<string, string>)[field]}».`,
          );
      for (const field of [
        'contractDate',
        'workPeriodStart',
        'workPeriodEnd',
      ]) {
        const value = data[field];
        if (
          typeof value === 'string' &&
          value &&
          (!/^\d{4}-\d{2}-\d{2}$/.test(value) ||
            !Number.isFinite(Date.parse(value)) ||
            new Date(value).toISOString().slice(0, 10) !== value)
        )
          add(`hr.${field}.date`, field, 'Укажите корректную дату.');
      }
      if (
        typeof data.workPeriodStart === 'string' &&
        typeof data.workPeriodEnd === 'string' &&
        data.workPeriodEnd < data.workPeriodStart
      )
        add('hr.workPeriod', 'workPeriodEnd', 'Проверьте рабочий период.');
      if (!['ru', 'kk', 'both'].includes(String(data.language)))
        add('hr.language', 'language', 'Выберите язык приказа.');
      const textRu = typeof data.textRu === 'string' ? data.textRu : '';
      const textKk = typeof data.textKk === 'string' ? data.textKk : '';
      const titleKk = typeof data.titleKk === 'string' ? data.titleKk : '';
      const expectedText =
        data.language === 'kk'
          ? textKk
          : data.language === 'ru'
            ? textRu
            : `${textRu}\n\n${titleKk}\n\n${textKk}`;
      if (
        (data.language !== 'kk' && !textRu.trim()) ||
        (data.language !== 'ru' && !textKk.trim()) ||
        (data.language === 'both' && !titleKk.trim()) ||
        doc.comment !== expectedText
      )
        add(
          'hr.text',
          'comment',
          'Обновите приказ в редакторе: текст предпросмотра и печатной копии должен совпадать.',
        );
    }
    if (kind === 'SALARY') {
      for (const field of ['oldSalary', 'oldBonus', 'newBonus'])
        if (!moneyValid(data[field]))
          add(
            `hr.${field}`,
            field,
            'Оклад и бонус должны быть неотрицательными суммами с точностью до тиынов.',
          );
    }
  }
  doc.attachments.forEach((file, index) => {
    if (
      !file.fileName ||
      file.fileName === '.' ||
      file.fileName === '..' ||
      /[\\/]/.test(file.fileName) ||
      file.path !== `/uploads/${file.fileName}`
    )
      add(
        'attachment.path',
        'attachments',
        `Вложение ${index + 1}: некорректный путь файла.`,
      );
    if (seen.has(file.fileName))
      add(
        'attachment.duplicate',
        'attachments',
        `Вложение «${file.originalName}» добавлено повторно.`,
      );
    seen.add(file.fileName);
  });
  return issues;
}
