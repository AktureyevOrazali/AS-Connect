import { Save as ActionSaveIcon, X as ActionXIcon } from '../icons';
import { ActionButton } from './ActionButton';
import { EmployeeOptions } from './EmployeeDirectory';
import { DialogShell } from './DialogShell';
import { useEffect, useMemo, useState } from 'react';
import { departmentsApi } from '../api/departments';
import { peopleApi } from '../api/people';
import { vacationsApi, type CreateVacationDto, type Vacation } from '../api/vacations';
import type { Department, Person } from '../types';
import { Link } from 'react-router-dom';
import { formatDate } from '../utils/format';

interface VacationModalProps {
  isOpen: boolean;
  onClose: () => void;
  onSaved: () => void;
  vacation?: Vacation;
}

const statuses = ['Запланирован', 'Отозван'];

export function VacationModal({ isOpen, onClose, onSaved, vacation }: VacationModalProps) {
  const [departments, setDepartments] = useState<Department[]>([]);
  const [people, setPeople] = useState<Person[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  const [departmentId, setDepartmentId] = useState('');
  const [personId, setPersonId] = useState('');
  const [status, setStatus] = useState('Запланирован');
  const [startDate, setStartDate] = useState('');
  const [endDate, setEndDate] = useState('');

  useEffect(() => {
    if (!isOpen || vacation?.readOnly) return;
    setError('');
    setDepartmentId(vacation?.departmentId || '');
    setPersonId(vacation?.personId || '');
    setStatus(vacation?.status || 'Запланирован');
    setStartDate(vacation?.startDate.slice(0, 10) || '');
    setEndDate(vacation?.endDate.slice(0, 10) || '');
    let active = true;
    Promise.all([departmentsApi.getAll(), peopleApi.getAll()]).then(([d, p]) => {
      if (!active) return;
      setDepartments(d);
      setPeople(p);
    }).catch(() => { if (active) setError('Не удалось загрузить сотрудников и подразделения'); });
    return () => { active = false; };
  }, [isOpen, vacation]);

  const filteredPeople = useMemo(() => {
    if (!departmentId) return people;
    return people.filter((p) => p.departmentId === departmentId);
  }, [people, departmentId]);

  const handleSubmit = async () => {
    if (!departmentId || !personId || !startDate || !endDate) {
      setError('Заполните обязательные поля');
      return;
    }
    if (endDate < startDate) {
      setError('Дата окончания не может быть раньше даты начала');
      return;
    }
    const dto: CreateVacationDto = {
      departmentId,
      personId,
      startDate,
      endDate,
      status,
    };
    setLoading(true);
    try {
      if (vacation) await vacationsApi.update(vacation.id, dto);
      else await vacationsApi.create(dto);
      onSaved();
      onClose();
      setDepartmentId('');
      setPersonId('');
      setStatus('Запланирован');
      setStartDate('');
      setEndDate('');
    } catch (err: any) {
      setError(err.response?.data?.message || 'Не удалось сохранить отпуск');
    } finally {
      setLoading(false);
    }
  };

  if (!isOpen) return null;

  if (vacation?.readOnly) return (
    <DialogShell isOpen={isOpen} onClose={onClose} title={<h3>Отпуск</h3>} className="modal">
      <div className="modal-body">
        <dl>
          <dt>Сотрудник</dt><dd>{vacation.person.name}</dd>
          <dt>Подразделение</dt><dd>{vacation.department.name}</dd>
          <dt>Период</dt><dd>{formatDate(vacation.startDate)} — {formatDate(vacation.endDate)}</dd>
          <dt>Статус</dt><dd>{vacation.status}</dd>
        </dl>
        <p>{vacation.orderId ? 'Отпуск подтверждён приказом, подписанным ЭЦП.' : 'Отпуск внесён в календарь до перехода на приказы с ЭЦП.'}</p>
      </div>
      <div className="modal-foot">
        {vacation.orderId && <Link className="btn btn-primary" to={`/service-docs?document=${vacation.orderId}`}>Открыть приказ</Link>}
        <ActionButton type="button" className="btn btn-light" onClick={onClose}>Закрыть</ActionButton>
      </div>
    </DialogShell>
  );

  return (
    <DialogShell isOpen={isOpen} onClose={loading ? () => {} : onClose} title={<h3>{vacation ? 'План отпуска' : 'Запланировать отпуск'}</h3>} className="modal">
      <form onSubmit={event => { event.preventDefault(); if (!loading) void handleSubmit(); }}>
        <div className="modal-body">
          {error && <div className="notice" style={{ marginBottom: '14px', background: 'var(--danger-soft)', color: 'var(--danger)' }}>{error}</div>}
          <div className="form-grid">
            <div className="form-group">
              <label htmlFor="vac-person">Сотрудник</label>
              <select id="vac-person" required value={personId} onChange={(e) => {
                setPersonId(e.target.value);
                const p = people.find((x) => x.id === e.target.value);
                if (p) setDepartmentId(p.departmentId || '');
              }}>
                <option value="">Выберите сотрудника</option>
                {vacation?.person.id === personId && !filteredPeople.some(person => person.id === personId) && <option value={personId}>{vacation.person.name}</option>}
                {<EmployeeOptions people={filteredPeople} />}
              </select>
            </div>
            <div className="form-group">
              <label htmlFor="vac-department">Подразделение</label>
              <select id="vac-department" required value={departmentId} onChange={(e) => { setDepartmentId(e.target.value); setPersonId(''); }}>
                <option value="">Выберите подразделение</option>
                {departments.map((d) => <option key={d.id} value={d.id}>{d.name}</option>)}
              </select>
            </div>
            <div className="form-group">
              <label htmlFor="vac-start">Дата начала</label>
              <input id="vac-start" required type="date" value={startDate} onInput={e => setStartDate(e.currentTarget.value)} onChange={(e) => setStartDate(e.target.value)} />
            </div>
            <div className="form-group">
              <label htmlFor="vac-end">Дата окончания</label>
              <input id="vac-end" required min={startDate || undefined} type="date" value={endDate} onInput={e => setEndDate(e.currentTarget.value)} onChange={(e) => setEndDate(e.target.value)} />
            </div>
            <div className="form-group">
              <label htmlFor="vac-status">Статус</label>
              <select id="vac-status" value={status} onChange={(e) => setStatus(e.target.value)}>
                {statuses.map((s) => <option key={s} value={s}>{s}</option>)}
              </select>
            </div>
          </div>
          <p className="notice">Подтверждённый отпуск появится автоматически после подписания приказа ЭЦП.</p>
        </div>
        <div className="modal-foot">
          <ActionButton icon={<ActionXIcon size={18} />} type="button" className="btn btn-light" disabled={loading} onClick={onClose}>Отмена</ActionButton>
          <ActionButton icon={<ActionSaveIcon size={18} />} type="submit" className="btn btn-primary" disabled={loading}>
            {loading ? 'Сохранение…' : 'Сохранить'}
          </ActionButton>
        </div>
      </form>
      </DialogShell>
  );
}
