export const ENBEK_IMPORT_LABEL = 'Импорт Enbek';

export function employeeDepartmentName(name?: string | null, fallback = 'Не назначено') {
  return name && name !== ENBEK_IMPORT_LABEL ? name : fallback;
}
