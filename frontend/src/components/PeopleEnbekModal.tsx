import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { isAxiosError } from 'axios';
import { enbekApi } from '../api/enbek';
import { organizationsApi } from '../api/organizations';
import { ShieldCheck, Upload } from '../icons';
import { useAuthStore } from '../store/auth';
import type { Department } from '../types';
import { readOrganizationCertificate, signWithNCALayer } from '../utils/ncalayer';
import { ActionButton } from './ActionButton';
import { DialogShell } from './DialogShell';

interface Props {
  departments: Department[];
  initialOrganizationId: string;
  onClose: () => void;
}

export function PeopleEnbekModal({ departments, initialOrganizationId, onClose }: Props) {
  const user = useAuthStore(state => state.user);
  const isDirector = user?.role === 'DIRECTOR';
  const organizationsQuery = useQuery({
    queryKey: ['enbek-organizations', user?.id],
    queryFn: organizationsApi.getAll,
  });
  const [organizationId, setOrganizationId] = useState(initialOrganizationId);
  const [stage, setStage] = useState('');
  const [error, setError] = useState('');
  const [info, setInfo] = useState('');
  const [certificate, setCertificate] = useState<Awaited<ReturnType<typeof readOrganizationCertificate>>>();
  const ownDepartment = departments.find(department => department.id === user?.departmentId);
  const organizations = (organizationsQuery.data ?? []).filter(item => isDirector || item.id === ownDepartment?.organizationId);
  const organization = organizations.find(item => item.id === organizationId) ??
    (organizations.length === 1 ? organizations[0] : undefined);
  const validEmployer = Boolean(organization?.bin && /^\d{12}$/.test(organization.bin));
  const busy = Boolean(stage);

  const readBin = async () => {
    setError('');
    setInfo('');
    setCertificate(undefined);
    setStage('Выберите файл ключа организации в NCALayer…');
    try {
      setCertificate(await readOrganizationCertificate());
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Не удалось прочитать БИН из сертификата.');
    } finally {
      setStage('');
    }
  };

  const saveBin = async () => {
    if (!organization || !certificate || busy) return;
    setError('');
    setStage('Сохранение БИН…');
    try {
      if ((organizationsQuery.data ?? []).some(item => item.id !== organization.id && item.bin === certificate.bin)) {
        throw new Error('Этот БИН уже указан у другой организации.');
      }
      await organizationsApi.update(organization.id, { bin: certificate.bin });
      await organizationsQuery.refetch();
      setCertificate(undefined);
      setInfo(`БИН сохранён для «${organization.name}».`);
    } catch (err) {
      const message = isAxiosError(err) && err.response?.data?.message;
      setError(typeof message === 'string' ? message : err instanceof Error ? err.message : 'Не удалось сохранить БИН.');
    } finally {
      setStage('');
    }
  };

  const run = async (enrollment: boolean) => {
    if (!organization || !validEmployer || busy) return;
    setError('');
    setInfo('');
    setStage('Подготовка запроса…');
    try {
      const request = enrollment
        ? await enbekApi.prepareEnrollment(organization.id)
        : await enbekApi.prepareImport(organization.id);
      setStage('Подпишите запрос в NCALayer…');
      const signedXml = await signWithNCALayer(request.xml, 'xml');
      setStage(enrollment ? 'Подключение ЭЦП…' : 'Загрузка договоров из Enbek…');
      if (enrollment) {
        await enbekApi.enroll(request.requestId, signedXml);
        setInfo(`ЭЦП подключена для ${organization.name}. Можно загружать договоры.`);
      } else {
        const result = await enbekApi.importContracts(request.requestId, signedXml);
        const skipped = result.skipped ? ` Пропущено сотрудников с дублирующимся ИИН или из недоступных подразделений — ${result.skipped}.` : '';
        const inactive = result.inactive ? ` Недействующих договоров пропущено — ${result.inactive}.` : '';
        setInfo(`${organization.name}. Новых сотрудников — ${result.created}, обновлено — ${result.updated}, сохранено действующих договоров — ${result.contracts}.${inactive}${skipped}`);
      }
    } catch (err) {
      const message = isAxiosError(err) && err.response?.data?.message;
      setError(typeof message === 'string' ? message : Array.isArray(message) ? message.join('. ') :
        isAxiosError(err) ? 'Не удалось получить ответ сервера. Повторите запрос.' :
        err instanceof Error ? err.message : 'Не удалось выполнить запрос Enbek.');
    } finally {
      setStage('');
    }
  };

  return <DialogShell isOpen onClose={() => { if (!busy) onClose(); }} title="Загрузка сотрудников из Enbek.kz" className="modal">
    <div className="modal-body">
      <fieldset className="form-grid" disabled={busy} style={{ border: 0, padding: 0, margin: 0 }}>
        <div className="form-group full">
          <label htmlFor="enbek-organization">Организация</label>
          <select id="enbek-organization" value={organization?.id ?? ''} onChange={event => {
            setOrganizationId(event.target.value);
            setCertificate(undefined);
            setError('');
            setInfo('');
          }}>
            <option value="">{organizationsQuery.isFetching ? 'Загрузка организаций…' : 'Выберите организацию'}</option>
            {organizations.map(item => <option value={item.id} key={item.id}>{item.name}{item.bin ? ` · ${item.bin}` : ''}</option>)}
          </select>
        </div>
      </fieldset>
      <p>При первой загрузке директор подключает ЭЦП выбранной организации. Для подписания откройте NCALayer.</p>
      {organizationsQuery.isError && <p role="alert">Не удалось загрузить список организаций.</p>}
      {!isDirector && !ownDepartment && <p role="alert">Для загрузки к вашей учётной записи нужно привязать подразделение.</p>}
      {organization && !validEmployer && <>
        <p>Укажите БИН организации или ИИН владельца ИП в справочнике.</p>
        {isDirector && (certificate ? <>
          <p>В сертификате указан БИН {certificate.bin}{certificate.name ? ` · ${certificate.name}` : ''}. Сохранить его для «{organization.name}»?</p>
          <ActionButton type="button" className="btn btn-light" disabled={busy} onClick={() => void saveBin()}>Сохранить БИН</ActionButton>
        </> : <ActionButton type="button" className="btn btn-light" disabled={busy} onClick={() => void readBin()}>Прочитать БИН из ЭЦП</ActionButton>)}
      </>}
      {error && <p className="notice" role="alert">{error}</p>}
      {(stage || info) && <p className="notice" role="status">{stage || info}</p>}
    </div>
    <div className="modal-foot">
      <ActionButton type="button" className="btn btn-light" onClick={onClose} disabled={busy}>Закрыть</ActionButton>
      {isDirector && <ActionButton type="button" className="btn btn-light" icon={<ShieldCheck size={18} />} onClick={() => void run(true)} disabled={busy || !validEmployer}>Подключить ЭЦП</ActionButton>}
      <ActionButton type="button" className="btn btn-primary" icon={<Upload size={18} />} onClick={() => void run(false)} disabled={busy || !validEmployer}>Подписать и загрузить</ActionButton>
    </div>
  </DialogShell>;
}
