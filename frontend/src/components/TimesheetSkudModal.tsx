import { ShieldCheck as ActionShieldCheckIcon, Upload as ActionUploadIcon, X as ActionXIcon } from '../icons';
import { ActionButton } from './ActionButton';
import { DialogShell } from './DialogShell';
import { useEffect, useState } from 'react';
import { hikcentralApi, type HikCentralConfig } from '../api/hikcentral';

interface TimesheetSkudModalProps {
  isOpen: boolean;
  onClose: () => void;
  onSaved: () => void;
  year: number;
  month: number;
}

function formatDate(year: number, month: number, day: number): string {
  return `${year}-${String(month).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
}

function daysInMonth(year: number, month: number): number {
  return new Date(year, month, 0).getDate();
}

export function TimesheetSkudModal({ isOpen, onClose, onSaved, year, month }: TimesheetSkudModalProps) {
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [info, setInfo] = useState('');
  const [mode, setMode] = useState<'merge' | 'overwrite'>('merge');
  const [config, setConfig] = useState<HikCentralConfig | null>(null);

  const [startDate, setStartDate] = useState(formatDate(year, month, 1));
  const [endDate, setEndDate] = useState(formatDate(year, month, daysInMonth(year, month)));

  useEffect(() => {
    if (!isOpen) return;
    setError('');
    setInfo('');
    hikcentralApi.getConfig().then(setConfig).catch(() => setConfig(null));
    setStartDate(formatDate(year, month, 1));
    setEndDate(formatDate(year, month, daysInMonth(year, month)));
  }, [isOpen, year, month]);

  const formatSkudError = (err: any): string => {
    return err.response?.data?.message || err.message || 'Ошибка связи со СКУД';
  };

  const handleTest = async () => {
    setLoading(true);
    setError('');
    setInfo('');
    try {
      const { count } = await hikcentralApi.getPersons();
      const modeLabel = config?.mockMode
        ? 'демо-режим'
        : config?.enabled
        ? 'реальный сервер'
        : 'интеграция отключена';
      setInfo(`Связь с СКУД ок. Режим: ${modeLabel}. Загружено ${count} сотрудников.`);
    } catch (err: any) {
      setError(formatSkudError(err));
    } finally {
      setLoading(false);
    }
  };

  const handleLoad = async () => {
    if (!startDate || !endDate) {
      setError('Укажите период');
      return;
    }
    setLoading(true);
    setError('');
    setInfo('');
    try {
      const attendanceResult =
        config?.syncMode === 'pgsql'
          ? await hikcentralApi.syncAttendanceFromDb(startDate, endDate, mode)
          : await hikcentralApi.syncAttendance(startDate, endDate, mode);

      setInfo(
        `Синхронизировано записей из HikCentral: ${attendanceResult.total}. Создано: ${attendanceResult.created}, обновлено: ${attendanceResult.updated}, пропущено: ${attendanceResult.skipped}.`,
      );
      onSaved();
    } catch (err: any) {
      setError(formatSkudError(err));
    } finally {
      setLoading(false);
    }
  };

  if (!isOpen) return null;

  return (
    <DialogShell isOpen={isOpen} onClose={onClose} title={<><h3>
            Загрузить из СКУД HikCentral
            {config && (
              <span
                className="skud-mode-badge"
                title={
                  config.mockMode
                    ? 'Интеграция работает в демо-режиме. Для реального сервера настройте HIKCENTRAL_* в .env'
                    : config.enabled
                    ? `Подключение к ${config.baseUrl}`
                    : 'Интеграция отключена. Установите HIKCENTRAL_ENABLED=true в .env'
                }
              >
                {config.mockMode
                  ? 'Демо'
                  : config.enabled
                  ? `Реальный СКУД (${config.syncMode || 'openapi'})`
                  : 'Отключено'}
              </span>
            )}
          </h3></>} className="modal skud-modal">
        <div className="modal-body">
          {error && (
            <div
              className="notice"
              style={{
                marginBottom: '14px',
                background: 'var(--danger-soft)',
                color: 'var(--danger)',
                whiteSpace: 'pre-line',
              }}
            >
              {error}
            </div>
          )}
          {info && (
            <div
              className="notice"
              style={{
                marginBottom: '14px',
                background: 'var(--success-soft)',
                color: 'var(--success)',
              }}
            >
              {info}
            </div>
          )}
          <div className="form-grid">
            <div className="form-group">
              <label htmlFor="timesheetskudmodal-field-1">С начала периода</label>
              <input id="timesheetskudmodal-field-1" type="date" value={startDate} onChange={(e) => setStartDate(e.target.value)} />
            </div>
            <div className="form-group">
              <label htmlFor="timesheetskudmodal-field-2">По конец периода</label>
              <input id="timesheetskudmodal-field-2" type="date" value={endDate} onChange={(e) => setEndDate(e.target.value)} />
            </div>
            <div className="form-group full">
              <label>Режим загрузки</label>
              <div style={{ display: 'flex', gap: 16 }}>
                <label style={{ display: 'flex', gap: 6, alignItems: 'center' }}>
                  <input
                    type="radio"
                    name="skud-mode"
                    value="merge"
                    checked={mode === 'merge'}
                    onChange={() => setMode('merge')}
                  />
                  Объединить
                </label>
                <label style={{ display: 'flex', gap: 6, alignItems: 'center' }}>
                  <input
                    type="radio"
                    name="skud-mode"
                    value="overwrite"
                    checked={mode === 'overwrite'}
                    onChange={() => setMode('overwrite')}
                  />
                  Перезаписать часы
                </label>
              </div>
            </div>
          </div>

        </div>
        <div className="modal-foot">
          <ActionButton icon={<ActionXIcon size={18} />} type="button" className="btn btn-light" onClick={onClose}>
            Закрыть
          </ActionButton>
          <ActionButton icon={<ActionShieldCheckIcon size={18} />} type="button" className="btn btn-light" onClick={handleTest} disabled={loading}>
            Тест связи
          </ActionButton>
          <ActionButton icon={<ActionUploadIcon size={18} />}
            type="button"
            className="btn btn-success"
            onClick={handleLoad}
            disabled={loading}
          >
            {loading ? 'Загрузка...' : 'Загрузить'}
          </ActionButton>
        </div>
      </DialogShell>
  );
}
