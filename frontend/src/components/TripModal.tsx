import { EmployeeOptions } from './EmployeeDirectory';
import { formatCurrency } from '../utils/format';
import { tripCosts } from '../utils/spending';
import '../styles/spending.css';
import { Trash2 } from '../icons';
import { DialogShell } from './DialogShell';
import { useEffect, useMemo, useRef, useState } from 'react';
import { departmentsApi } from '../api/departments';
import { peopleApi } from '../api/people';
import { documentsApi, type CreateDocumentDto, type Document } from '../api/documents';
import type { Department, Person } from '../types';
import { useAuthStore } from '../store/auth';
import { useFormDraft } from '../hooks/useFormDraft';
import { FormDraftBanner } from './FormDraftBanner';
import { isTripDraft, type TripDraft } from '../utils/formDrafts';
import { DraftVersionConflict, verifyDraftRecovery } from '../utils/draftRecovery';
import { isAxiosError } from 'axios';

interface TripModalProps {
  document?: Document;
  isOpen: boolean;
  onClose: () => void;
  onSaved: (document: Document) => void;
}

interface TripEmployee {
  personId: string;
  daily: number;
  stay: number;
  transport: number;
  taxi: number;
  fuel: number;
  office: number;
}

export function TripModal({ isOpen, onClose, onSaved, document: existing }: TripModalProps) {
  const user = useAuthStore(state => state.user);
  const identity = useRef({ owner: user?.id || '', scope: existing ? `trip:edit:${existing.id}` : 'trip:new' });
  const [clientDraftKey, setClientDraftKey] = useState(existing?.clientDraftKey || crypto.randomUUID());
  const [createdId, setCreatedId] = useState(existing?.id || '');
  const [baseVersion, setBaseVersion] = useState(existing?.updatedAt);
  const [serverConflict, setServerConflict] = useState<{ id: string; message: string } | null>(null);
  const [departments, setDepartments] = useState<Department[]>([]);
  const [people, setPeople] = useState<Person[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  const [departmentId, setDepartmentId] = useState(existing?.departmentId || '');
  const [destination, setDestination] = useState(existing?.destination || '');
  const [region, setRegion] = useState(String(existing?.data?.region || ''));
  const [activePerson, setActivePerson] = useState('');
  const [directoryLoading, setDirectoryLoading] = useState(false);
  const [purpose, setPurpose] = useState(existing?.subject || '');
  const [startDate, setStartDate] = useState(existing?.startDate?.slice(0, 10) || '');
  const [endDate, setEndDate] = useState(existing?.endDate?.slice(0, 10) || '');
  const [comment, setComment] = useState(existing?.comment || '');
  const legacyBudget = !!existing && !Array.isArray(existing.data?.employees);
  const [legacyAmount, setLegacyAmount] = useState(existing?.amount || 0);
  const [employees, setEmployees] = useState<TripEmployee[]>(() => {
    const source = Array.isArray(existing?.data?.employees) ? existing.data.employees : existing ? [{ personId: existing.personId }] : [];
    return source.filter((value): value is Record<string, unknown> => !!value && typeof value === 'object' && typeof value.personId === 'string').map(value => ({ personId: String(value.personId), daily: Number(value.daily) || 0, stay: Number(value.stay) || 0, transport: Number(value.transport) || 0, taxi: Number(value.taxi) || 0, fuel: Number(value.fuel) || 0, office: Number(value.office) || 0 }));
  });

  useEffect(() => {
    if (!isOpen) return;
    setError('');
    setDirectoryLoading(true);
    Promise.all([departmentsApi.getAll(), peopleApi.getAll()]).then(([d, p]) => { setDepartments(d); setPeople(p); }).catch(() => setError('Не удалось загрузить сотрудников и подразделения. Закройте форму и попробуйте снова.')).finally(() => setDirectoryLoading(false));
  }, [isOpen]);

  const draftValue: TripDraft = { departmentId, destination, region, activePerson, purpose, startDate, endDate, comment, legacyAmount, employees };
  const draft = useFormDraft({ owner: identity.current.owner, scope: identity.current.scope, enabled: isOpen && !directoryLoading && !!user?.id && identity.current.owner === user.id, value: draftValue, clientKey: clientDraftKey, serverId: createdId || undefined, baseVersion, validate: isTripDraft, onRestore: async record => {
    try { await verifyDraftRecovery(record, identity.current.owner); }
    catch (error) { if (error instanceof DraftVersionConflict) setServerConflict({ id: error.documentId, message: error.message }); throw error; }
    const value = record.data;
    setDepartmentId(value.departmentId); setDestination(value.destination); setRegion(value.region); setActivePerson(value.activePerson); setPurpose(value.purpose); setStartDate(value.startDate); setEndDate(value.endDate); setComment(value.comment); setLegacyAmount(value.legacyAmount); setEmployees(value.employees);
    setClientDraftKey(record.clientKey); setCreatedId(record.serverId || ''); setBaseVersion(record.baseVersion); setServerConflict(null);
  } });
  useEffect(() => { if (user?.id && user.id !== identity.current.owner) onClose(); }, [user?.id, onClose]);

  const filteredPeople = useMemo(() => {
    if (!departmentId) return people;
    return people.filter((p) => p.departmentId === departmentId);
  }, [people, departmentId]);

  const addEmployee = (personId: string) => {
    if (employees.find((e) => e.personId === personId)) return;
    setActivePerson(personId);
    setEmployees([...employees, {
      personId,
      daily: 0,
      stay: 0,
      transport: 0,
      taxi: 0,
      fuel: 0,
      office: 0,
    }]);
  };

  const removeEmployee = (personId: string) => {
    setEmployees(employees.filter((e) => e.personId !== personId));
  };

  const updateEmployee = (personId: string, field: keyof TripEmployee, value: number) => {
    setEmployees(employees.map((e) => e.personId === personId ? { ...e, [field]: value } : e));
  };

  const totals = useMemo(() => ({
    daily: employees.reduce((s, e) => s + e.daily, 0),
    stay: employees.reduce((s, e) => s + e.stay, 0),
    transport: employees.reduce((s, e) => s + e.transport, 0),
    taxi: employees.reduce((s, e) => s + e.taxi, 0),
    fuel: employees.reduce((s, e) => s + e.fuel, 0),
    office: employees.reduce((s, e) => s + e.office, 0),
    all: employees.reduce((s, e) => s + e.daily + e.stay + e.transport + e.taxi + e.fuel + e.office, 0),
  }), [employees]);

  const selectedEmployee = employees.find(e => e.personId === activePerson) || employees[0];
  const handleSubmit = async () => {
    if (loading || directoryLoading || draft.blocked || serverConflict) return;
    if (legacyBudget && (!Number.isFinite(legacyAmount) || legacyAmount < 0)) { setError('Сумма должна быть неотрицательной'); return; }
    if (employees.some(e => Object.keys(tripCosts).some(key => !Number.isFinite(Number(e[key as keyof TripEmployee])) || Number(e[key as keyof TripEmployee]) < 0))) { setError('Расходы должны быть неотрицательными числами'); return; }
    if (startDate && endDate && endDate < startDate) {
      setError('Дата окончания должна быть не раньше даты начала');
      return;
    }
    if (!departmentId || !destination || !purpose || !startDate || !endDate || employees.length === 0) {
      setError('Заполните обязательные поля и добавьте хотя бы одного сотрудника');
      return;
    }
    const dto: CreateDocumentDto = {
      clientDraftKey,
      type: 'TRIP',
      departmentId,
      personId: employees[0].personId,
      destination,
      subject: purpose,
      startDate,
      endDate,
      comment,
      amount: legacyBudget ? legacyAmount : totals.all,
      data: {
        ...(existing?.data || {}),
        ...(!legacyBudget ? { employees } : {}),
        region: region.trim(),
      },
      status: 'Создано',
      stage: 0,
    };
    setLoading(true);
    try {
      const { type: _type, departmentId: _department, personId: _person, status: _status, stage: _stage, clientDraftKey: _clientKey, ...changes } = dto;
      const saved = createdId ? await documentsApi.update(createdId, { ...changes, expectedUpdatedAt: baseVersion }) : await documentsApi.create(dto);
      if (saved.draftReused) { draft.checkpoint({ serverId: saved.id, baseVersion: baseVersion || '' }); setServerConflict({ id: saved.id, message: 'Эта командировка уже сохранена на сервере. Откройте актуальную версию.' }); draft.pause(); return; }
      setCreatedId(saved.id); setBaseVersion(saved.updatedAt);
      if (draft.checkpoint({ serverId: saved.id, baseVersion: saved.updatedAt }) === 'conflict') return;
      draft.clear();
      onSaved(saved);
      onClose();
      setDepartmentId('');
      setDestination('');
      setRegion('');
      setPurpose('');
      setStartDate('');
      setEndDate('');
      setComment('');
      setEmployees([]);
    } catch (err: any) {
      if (isAxiosError(err) && err.response?.status === 409) { if (createdId && baseVersion) draft.checkpoint({ serverId: createdId, baseVersion }); setServerConflict({ id: createdId, message: String(err.response.data?.message || 'Черновик изменён в другой вкладке.') }); draft.pause(); return; }
      setError(err.response?.data?.message || 'Ошибка создания командировки');
    } finally {
      setLoading(false);
    }
  };

  if (!isOpen || identity.current.owner !== user?.id) return null;

  return (
    <DialogShell isOpen={isOpen} onClose={() => { if (!loading) onClose(); }} title={existing ? 'Редактирование командировки' : 'Новая командировка'} className="modal trip-compose">
      <div className="modal-body"><FormDraftBanner draft={draft} serverConflict={serverConflict} /><fieldset className="draft-fields" disabled={draft.blocked || !!serverConflict || loading || directoryLoading}>
        {error && <div className="notice" role="alert">{error}</div>}
        <section className="trip-route-fields" aria-label="Маршрут командировки">
          <div className="form-group"><label htmlFor="trip-department">Подразделение *</label><select id="trip-department" value={departmentId} disabled={directoryLoading || !!createdId} onChange={e => setDepartmentId(e.target.value)}><option value="">Выберите подразделение</option>{departments.map(d => <option key={d.id} value={d.id}>{d.name}</option>)}</select></div>
          <div className="form-group"><label htmlFor="trip-destination">Место назначения *</label><input id="trip-destination" value={destination} onChange={e => setDestination(e.target.value)} placeholder="Город, организация" /></div>
          <div className="form-group"><label htmlFor="trip-region">Регион</label><input id="trip-region" value={region} onChange={e => setRegion(e.target.value)} placeholder="Область / регион для аналитики" /></div>
          <div className="form-group trip-purpose"><label htmlFor="trip-purpose">Цель поездки *</label><input id="trip-purpose" value={purpose} onChange={e => setPurpose(e.target.value)} placeholder="Что нужно сделать" /></div>
          <div className="form-group"><label htmlFor="trip-start">Начало *</label><input id="trip-start" type="date" value={startDate} onChange={e => setStartDate(e.target.value)} /></div>
          <div className="form-group"><label htmlFor="trip-end">Окончание *</label><input id="trip-end" type="date" min={startDate} value={endDate} onChange={e => setEndDate(e.target.value)} /></div>
        </section>
        <div className="trip-budget-editor">
          <section className="trip-participants">
            <div className="spending-section-title"><h4>Участники</h4><span>{employees.length}</span></div>
            <select aria-label="Добавить сотрудника в командировку" value="" disabled={directoryLoading || legacyBudget} onChange={e => e.target.value && addEmployee(e.target.value)}><option value="">+ Добавить сотрудника</option><EmployeeOptions people={filteredPeople.filter(p => !employees.some(e => e.personId === p.id))} /></select>
            <div className="trip-participant-list">
              {!employees.length && <p className="spending-empty">Выберите сотрудников.<br />Бюджет заполняется для каждого отдельно.</p>}
              {employees.map(e => <div key={e.personId} className={`trip-person-row ${selectedEmployee?.personId === e.personId ? 'selected' : ''}`}><button type="button" className="trip-person-select" aria-pressed={selectedEmployee?.personId === e.personId} onClick={() => setActivePerson(e.personId)}><span>{people.find(p => p.id === e.personId)?.name || 'Сотрудник'}</span><small>{formatCurrency(Object.keys(tripCosts).reduce((sum, key) => sum + Number(e[key as keyof TripEmployee]), 0))}</small></button><button type="button" className="ui-icon-button" aria-label={`Удалить: ${people.find(p => p.id === e.personId)?.name || 'сотрудник'}`} disabled={!!createdId && e.personId === (existing?.personId || employees[0]?.personId)} onClick={() => removeEmployee(e.personId)}><Trash2 size={14} /></button></div>)}
            </div>
          </section>
          <section className="trip-cost-editor">
            <div className="spending-section-title"><h4>Бюджет участника</h4><span>₸ · за всю поездку</span></div>
            {legacyBudget && <div className="form-group"><label htmlFor="trip-legacy-amount">Общая сумма без детализации</label><input id="trip-legacy-amount" type="number" min="0" step="0.01" value={legacyAmount} onChange={event => setLegacyAmount(Number(event.target.value))} /></div>}<div className="trip-cost-fields">{Object.entries(tripCosts).map(([key, label]) => <div className="form-group" key={key}><label htmlFor={`cost-${key}`}>{label}</label><input id={`cost-${key}`} type="number" min="0" step="0.01" disabled={!selectedEmployee || legacyBudget} value={selectedEmployee ? selectedEmployee[key as keyof TripEmployee] : ''} placeholder="0" onChange={e => selectedEmployee && updateEmployee(selectedEmployee.personId, key as keyof TripEmployee, Number(e.target.value))} /></div>)}</div>
          </section>
        </div>
        <div className="form-group trip-comment"><label htmlFor="trip-comment">Комментарий</label><input id="trip-comment" value={comment} onChange={e => setComment(e.target.value)} placeholder="Дополнительная информация, если нужна" /></div>
      </fieldset>
      </div>
      <div className="modal-foot"><div className="trip-budget-total"><span>Бюджет поездки</span><strong>{formatCurrency(legacyBudget ? legacyAmount : totals.all)}</strong></div><button type="button" className="btn btn-light" disabled={loading} onClick={onClose}>Отмена</button><button type="button" className="btn btn-primary" onClick={handleSubmit} disabled={loading || directoryLoading || draft.blocked || !!serverConflict}>{loading ? 'Сохраняем…' : existing ? 'Сохранить изменения' : 'Создать командировку'}</button></div>
    </DialogShell>
  );
}
