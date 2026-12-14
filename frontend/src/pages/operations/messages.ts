import { isAxiosError } from 'axios';
export const errorText = (error: unknown) => isAxiosError(error)
  ? String(error.response?.data?.message || 'Не удалось выполнить действие') : 'Не удалось выполнить действие';
export const kinds: Record<string, string> = {
  signature: 'Подпись', returned: 'Возвращено', task: 'Задача', attendance: 'Табель', advance: 'Аванс', signed: 'Подписано',
};
