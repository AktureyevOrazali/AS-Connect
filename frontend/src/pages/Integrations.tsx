import { RefreshCw as ActionRefreshCwIcon, Save as ActionSaveIcon, ShieldCheck as ActionShieldCheckIcon } from '../icons';
import { ActionButton } from '../components/ActionButton';
import { useEffect, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { integrationsApi, type IntegrationConfig, type IntegrationStatus } from '../api/integrations';

const HIKCENTRAL_TYPE = 'HIKCENTRAL';

const defaultConfig: IntegrationConfig = {
  syncMode: 'openapi',
  baseUrl: 'https://192.168.15.240',
  apiPath: '/artemis/api/acs/v1',
  authType: 'basic',
  username: 'admin',
  password: '',
  apiKey: '',
  apiKeyHeader: 'X-Subject-Token',
  rejectUnauthorized: false,
  directionEntry: ['entry', 'in', 'enter', '1', 'вход'],
  directionExit: ['exit', 'out', 'leave', '2', 'выход'],
  autoSyncIntervalMin: 10,
  morningFixHour: 9,
  csvWatcher: {
    enabled: false,
    watchPath: '',
    intervalMs: 60000,
    processedSubdir: 'processed',
    peopleFilenamePattern: 'person',
    timesheetFilenamePattern: 'attendance',
  },
  pgSync: {
    enabled: false,
    tableName: 'skud_events',
    schema: 'public',
    useSameDb: true,
    host: 'localhost',
    port: 5432,
    database: '',
    username: '',
    password: '',
    mapping: {
      employeeId: 'employeeId',
      eventTime: 'eventTime',
      eventDate: 'eventDate',
      eventTimeOnly: 'eventTimeOnly',
      authResult: 'authResult',
      authType: 'authType',
      deviceName: 'deviceName',
      deviceSerial: 'deviceSerial',
      resourceName: 'resourceName',
      readerName: 'readerName',
      firstName: 'firstName',
      lastName: 'lastName',
      personName: 'personName',
      peopleGroup: 'peopleGroup',
      department: 'peopleGroup',
      cardNo: 'cardNo',
      direction: 'direction',
      directionIn: 'directionIn',
      directionOut: 'directionOut',
      temperature: 'temperature',
      temperatureStatus: 'temperatureStatus',
      maskStatus: 'maskStatus',
      workStatus: 'workStatus',
    },
  },
};

export function IntegrationsPage() {
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [testing, setTesting] = useState(false);
  const [scanning, setScanning] = useState(false);
  const [scanJobId, setScanJobId] = useState<string | null>(null);
  const scanJob = useQuery({ queryKey: ['csv-job', scanJobId], queryFn: () => integrationsApi.csvJob(scanJobId!), enabled: !!scanJobId, refetchInterval: query => ['completed', 'failed', 'cancelled'].includes(query.state.data?.state || '') ? false : 1000 });
  useEffect(() => {
    if (scanJob.isError) { setScanning(false); setMessage({ type: 'error', text: 'Не удалось получить состояние сканирования' }); setScanJobId(null); }
    const job = scanJob.data;
    if (!job || !['completed', 'failed', 'cancelled'].includes(job.state)) return;
    setScanning(false);
    setMessage({ type: job.state === 'completed' ? 'success' : 'error', text: job.result?.message || job.message || 'Сканирование отменено' });
  }, [scanJob.data, scanJob.isError]);
  const [status, setStatus] = useState<IntegrationStatus | null>(null);
  const [message, setMessage] = useState<{ type: 'success' | 'error'; text: string } | null>(null);

  const [enabled, setEnabled] = useState(false);
  const [mockMode, setMockMode] = useState(true);
  const [config, setConfig] = useState<IntegrationConfig>(defaultConfig);
  const authenticationBlocked = enabled && !mockMode && !!config.authenticationFailure;

  const load = async () => {
    setLoading(true);
    try {
      const data = await integrationsApi.getByType(HIKCENTRAL_TYPE);
      if (data) {
        setEnabled(data.enabled);
        setMockMode(data.mockMode);
        setConfig({ ...defaultConfig, ...data.config });
      }
    } catch (err: any) {
      setMessage({ type: 'error', text: err.response?.data?.message || 'Ошибка загрузки настроек' });
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    load();
  }, []);

  const handleSave = async () => {
    setSaving(true);
    setMessage(null);
    try {
      await integrationsApi.upsert(HIKCENTRAL_TYPE, {
        enabled,
        mockMode,
        config,
      });
      setMessage({ type: 'success', text: 'Настройки сохранены' });
      load();
    } catch (err: any) {
      setMessage({ type: 'error', text: err.response?.data?.message || 'Ошибка сохранения' });
    } finally {
      setSaving(false);
    }
  };

  const handleTest = async () => {
    setTesting(true);
    setStatus(null);
    try {
      const result = await integrationsApi.test(HIKCENTRAL_TYPE, {
        enabled,
        mockMode,
        config,
      });
      setStatus(result);
    } catch (err: any) {
      setStatus({
        type: HIKCENTRAL_TYPE,
        enabled,
        mockMode,
        reachable: false,
        message: err.response?.data?.message || 'Ошибка проверки связи',
      });
    } finally {
      setTesting(false);
    }
  };

  const handleScanNow = async () => {
    setScanning(true);
    setMessage(null);
    try {
      const result = await integrationsApi.enqueueCsvScan(HIKCENTRAL_TYPE);
      setScanJobId(result.jobId);
      if (!result.jobId) setScanning(false);
      setMessage({
        type: 'success',
        text: result.message,
      });
    } catch (err: any) {
      setMessage({ type: 'error', text: err.response?.data?.message || 'Ошибка сканирования' });
      setScanning(false);
    }
  };

  const statusColor = () => {
    if (!status && authenticationBlocked) return 'red';
    if (!status) return 'gray';
    if (!status.enabled) return 'red';
    if (status.mockMode) return 'yellow';
    if (status.reachable) return 'green';
    return 'red';
  };

  const statusText = () => {
    if (!status && authenticationBlocked) return 'Вход в СКУД отклонён';
    if (!status) return 'Не проверено';
    if (!status.enabled) return 'Отключено';
    if (status.mockMode) return 'Демо-режим';
    if (status.reachable) return 'Работает';
    return 'Не работает';
  };

  const updateConfig = (patch: Partial<IntegrationConfig>) => {
    setConfig((prev) => ({ ...prev, ...patch }));
  };

  if (loading) {
    return (
      <div className="empty">
        <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-primary" />
      </div>
    );
  }

  return (
    <div>
      

      {message && (
        <div
          className="notice"
          style={{
            marginBottom: '16px',
            background: message.type === 'success' ? 'var(--success-soft)' : 'var(--danger-soft)',
            color: message.type === 'success' ? 'var(--success)' : 'var(--danger)',
          }}
        >
          {message.text}
        </div>
      )}

      {authenticationBlocked && <div className="notice" role="alert" style={{marginBottom:16,background:'var(--warning-soft)',color:'var(--warning)'}}>
        <strong>Требуется обновление реквизитов СКУД.</strong> {config.authenticationFailure?.message}
        <p>Проверьте сохранённые реквизиты СКУД, внесите исправления и сохраните настройки. После этого выполните проверку подключения.</p>
      </div>}

      <div className="card" style={{ maxWidth: '900px' }}>
        <div className="card-head" style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
          <h3>HikCentral (СКУД)</h3>
          <div style={{ display: 'flex', alignItems: 'center', gap: '12px' }}>
            <span style={{ fontSize: '14px', color: 'var(--text-muted)' }}>Статус:</span>
            <div
              style={{
                width: '8px',
                height: '8px',
                borderRadius: '50%',
                background:
                  statusColor() === 'green'
                    ? 'var(--success)'
                    : statusColor() === 'yellow'
                    ? 'var(--warning)'
                    : statusColor() === 'red'
                    ? 'var(--danger)'
                    : 'var(--muted)',
                boxShadow: 'none',
              }}
              title={statusText()}
            />
            <span style={{ fontSize: '14px', fontWeight: 600 }}>{statusText()}</span>
          </div>
        </div>

        <div className="card-body">
          <div className="form-grid">
            <div className="form-group full" style={{ display: 'flex', alignItems: 'center', gap: '24px' }}>
              <label style={{ display: 'flex', alignItems: 'center', gap: '8px', cursor: 'pointer' }}>
                <input
                  type="checkbox"
                  checked={enabled}
                  onChange={(e) => setEnabled(e.target.checked)}
                />
                <span>Включить интеграцию</span>
              </label>
              <label style={{ display: 'flex', alignItems: 'center', gap: '8px', cursor: 'pointer' }}>
                <input
                  type="checkbox"
                  checked={mockMode}
                  onChange={(e) => setMockMode(e.target.checked)}
                />
                <span>Демо-режим (имитация данных)</span>
              </label>
            </div>

            <div className="form-group full">
              <label htmlFor="integrations-field-1">Режим интеграции</label>
              <select id="integrations-field-1"
                value={config.syncMode || 'openapi'}
                onChange={(e) => updateConfig({ syncMode: e.target.value as IntegrationConfig['syncMode'] })}
              >
                <option value="openapi">OpenAPI / Artemis</option>
                <option value="pgsql">Прямая синхронизация PostgreSQL (рекомендуется для HikCentral Access Control)</option>
                <option value="bumblebee">Bumblebee / веб-интерфейс (Playwright)</option>
              </select>
            </div>

            {config.syncMode !== 'pgsql' && (
              <>
            <div className="form-group full">
              <label htmlFor="integrations-field-2">Базовый URL сервера СКУД</label>
              <input id="integrations-field-2"
                value={config.baseUrl}
                onChange={(e) => updateConfig({ baseUrl: e.target.value })}
                placeholder="https://hikcentral.company.local"
              />
            </div>

            {config.syncMode === 'openapi' && (
              <div className="form-group full">
                <label htmlFor="integrations-field-3">Путь API</label>
                <input id="integrations-field-3"
                  value={config.apiPath}
                  onChange={(e) => updateConfig({ apiPath: e.target.value })}
                  placeholder="/artemis/api/acs/v1"
                />
              </div>
            )}

            <div className="form-group">
              <label htmlFor="integrations-field-4">Тип авторизации</label>
              <select id="integrations-field-4"
                value={config.authType}
                onChange={(e) => updateConfig({ authType: e.target.value as IntegrationConfig['authType'] })}
              >
                <option value="basic">Basic (логин / пароль)</option>
                <option value="apikey">API Key</option>
                <option value="none">Без авторизации</option>
              </select>
            </div>

            <div className="form-group">
              <label htmlFor="integrations-field-5">Проверять SSL-сертификат</label>
              <select id="integrations-field-5"
                value={config.rejectUnauthorized ? 'true' : 'false'}
                onChange={(e) => updateConfig({ rejectUnauthorized: e.target.value === 'true' })}
              >
                <option value="true">Да</option>
                <option value="false">Нет (разрешить самоподписанные)</option>
              </select>
            </div>

            {config.authType === 'basic' && (
              <>
                <div className="form-group">
                  <label htmlFor="integrations-field-6">Логин</label>
                  <input id="integrations-field-6"
                    value={config.username}
                    onChange={(e) => updateConfig({ username: e.target.value })}
                  />
                </div>
                <div className="form-group">
                  <label htmlFor="integrations-field-7">Пароль</label>
                  <input id="integrations-field-7"
                    type="password"
                    value={config.password}
                    onChange={(e) => updateConfig({ password: e.target.value })}
                  />
                </div>
              </>
            )}

            {config.authType === 'apikey' && (
              <>
                <div className="form-group">
                  <label htmlFor="integrations-field-8">API Key</label>
                  <input id="integrations-field-8"
                    value={config.apiKey}
                    onChange={(e) => updateConfig({ apiKey: e.target.value })}
                  />
                </div>
                <div className="form-group">
                  <label htmlFor="integrations-field-9">Заголовок API Key</label>
                  <input id="integrations-field-9"
                    value={config.apiKeyHeader}
                    onChange={(e) => updateConfig({ apiKeyHeader: e.target.value })}
                  />
                </div>
              </>
            )}

              </>
            )}

            {config.syncMode === 'pgsql' && (
              <>
                <div className="form-group full">
                  <label style={{ display: 'flex', alignItems: 'center', gap: '8px', cursor: 'pointer' }}>
                    <input
                      type="checkbox"
                      checked={config.pgSync?.enabled || false}
                      onChange={(e) =>
                        updateConfig({
                          pgSync: { ...(config.pgSync || {}), enabled: e.target.checked },
                        })
                      }
                    />
                    <span>Включить приём событий из PostgreSQL</span>
                  </label>
                </div>

                <div className="form-group">
                  <label htmlFor="integrations-field-10">Имя таблицы в БД</label>
                  <input id="integrations-field-10"
                    value={config.pgSync?.tableName || 'skud_events'}
                    onChange={(e) =>
                      updateConfig({
                        pgSync: { ...(config.pgSync || {}), tableName: e.target.value },
                      })
                    }
                  />
                </div>

                <div className="form-group">
                  <label htmlFor="integrations-field-11">Схема</label>
                  <input id="integrations-field-11"
                    value={config.pgSync?.schema || 'public'}
                    onChange={(e) =>
                      updateConfig({
                        pgSync: { ...(config.pgSync || {}), schema: e.target.value },
                      })
                    }
                  />
                </div>
              </>
            )}

            <div className="form-group full">
              <label htmlFor="integrations-field-12">Метки направления «вход»</label>
              <input id="integrations-field-12"
                value={(config.directionEntry || []).join(', ')}
                onChange={(e) =>
                  updateConfig({ directionEntry: e.target.value.split(',').map((s) => s.trim()).filter(Boolean) })
                }
                placeholder="entry, in, enter, 1"
              />
            </div>

            <div className="form-group full">
              <label htmlFor="integrations-field-13">Метки направления «выход»</label>
              <input id="integrations-field-13"
                value={(config.directionExit || []).join(', ')}
                onChange={(e) =>
                  updateConfig({ directionExit: e.target.value.split(',').map((s) => s.trim()).filter(Boolean) })
                }
                placeholder="exit, out, leave, 2"
              />
            </div>

            <div className="form-group">
              <label htmlFor="integrations-field-14">Интервал авто-синхронизации (мин)</label>
              <input id="integrations-field-14"
                type="number"
                min={1}
                max={1440}
                value={config.autoSyncIntervalMin ?? 10}
                onChange={(e) =>
                  updateConfig({ autoSyncIntervalMin: Math.max(1, parseInt(e.target.value, 10) || 10) })
                }
              />
            </div>

            <div className="form-group">
              <label htmlFor="integrations-field-15">Час утренней фиксации (0–23)</label>
              <input id="integrations-field-15"
                type="number"
                min={0}
                max={23}
                value={config.morningFixHour ?? 9}
                onChange={(e) =>
                  updateConfig({ morningFixHour: Math.min(23, Math.max(0, parseInt(e.target.value, 10) || 9)) })
                }
              />
            </div>
          </div>

          <details className="page-secondary-details">
            <summary>Автоматический импорт табеля из CSV</summary>

            <div className="form-grid">
              <div className="form-group full" style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                <input
                  type="checkbox"
                  id="csvWatcherEnabled"
                  checked={config.csvWatcher?.enabled || false}
                  onChange={(e) =>
                    updateConfig({
                      csvWatcher: { ...(config.csvWatcher || {}), enabled: e.target.checked },
                    })
                  }
                />
                <label htmlFor="csvWatcherEnabled" style={{ margin: 0, cursor: 'pointer' }}>
                  Включить автоимпорт табеля
                </label>
              </div>

              <div className="form-group full">
                <label htmlFor="integrations-field-16">Путь к папке с CSV (на сервере бэкенда)</label>
                <input id="integrations-field-16"
                  value={config.csvWatcher?.watchPath || ''}
                  onChange={(e) =>
                    updateConfig({
                      csvWatcher: { ...(config.csvWatcher || {}), watchPath: e.target.value },
                    })
                  }
                  placeholder="C:/HikCentral/Export"
                />
              </div>

              <div className="form-group">
                <label htmlFor="integrations-field-17">Интервал проверки (мс)</label>
                <input id="integrations-field-17"
                  type="number"
                  value={config.csvWatcher?.intervalMs || 60000}
                  onChange={(e) =>
                    updateConfig({
                      csvWatcher: { ...(config.csvWatcher || {}), intervalMs: parseInt(e.target.value, 10) || 60000 },
                    })
                  }
                />
              </div>

              <div className="form-group">
                <label htmlFor="integrations-field-18">Папка для обработанных файлов</label>
                <input id="integrations-field-18"
                  value={config.csvWatcher?.processedSubdir || 'processed'}
                  onChange={(e) =>
                    updateConfig({
                      csvWatcher: { ...(config.csvWatcher || {}), processedSubdir: e.target.value },
                    })
                  }
                />
              </div>

              <div className="form-group">
                <label htmlFor="integrations-field-19">Метка файла справочника СКУД</label>
                <input id="integrations-field-19"
                  value={config.csvWatcher?.peopleFilenamePattern || ''}
                  onChange={(e) =>
                    updateConfig({
                      csvWatcher: { ...(config.csvWatcher || {}), peopleFilenamePattern: e.target.value },
                    })
                  }
                  placeholder="person"
                />
              </div>

              <div className="form-group">
                <label htmlFor="integrations-field-20">Метка в имени файла «табель»</label>
                <input id="integrations-field-20"
                  value={config.csvWatcher?.timesheetFilenamePattern || ''}
                  onChange={(e) =>
                    updateConfig({
                      csvWatcher: { ...(config.csvWatcher || {}), timesheetFilenamePattern: e.target.value },
                    })
                  }
                  placeholder="attendance"
                />
              </div>
            </div>
          </details>

          {status && (
            <div
              className="notice"
              style={{
                marginTop: '16px',
                background: status.reachable ? 'var(--success-soft)' : 'var(--danger-soft)',
                color: status.reachable ? 'var(--success)' : 'var(--danger)',
              }}
            >
              <div style={{ fontWeight: 600, marginBottom: '4px' }}>
                {status.reachable ? 'Подключение работает' : 'Подключение не работает'}
              </div>
              <div>{status.message}</div>
            </div>
          )}
        </div>

        <div className="modal-foot" style={{ borderTop: '1px solid var(--border)', padding: '16px 20px' }}>
          <ActionButton icon={<ActionRefreshCwIcon size={18} />} type="button" className="btn btn-light" onClick={load} disabled={loading}>
            Обновить
          </ActionButton>
          <div style={{ display: 'flex', gap: '12px' }}>
            <ActionButton icon={<ActionShieldCheckIcon size={18} />}
              type="button"
              className="btn btn-success"
              onClick={handleTest}
              disabled={testing || saving || scanning}
            >
              {testing ? 'Проверка...' : 'Проверить связь'}
            </ActionButton>
            <ActionButton icon={<ActionRefreshCwIcon size={18} />}
              type="button"
              className="btn btn-warning"
              onClick={handleScanNow}
              disabled={testing || saving || scanning}
            >
              {scanning ? 'Сканирование...' : 'Сканировать CSV сейчас'}
            </ActionButton>
            <ActionButton icon={<ActionSaveIcon size={18} />}
              type="button"
              className="btn btn-primary"
              onClick={handleSave}
              disabled={testing || saving || scanning}
            >
              {saving ? 'Сохранение...' : 'Сохранить'}
            </ActionButton>
          </div>
        </div>
      </div>
    </div>
  );
}
