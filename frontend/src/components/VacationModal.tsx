import { useEffect, useMemo, useState } from 'react';
import { branchesApi } from '../api/branches';
import { peopleApi } from '../api/people';
import { vacationsApi, type CreateVacationDto } from '../api/vacations';
import type { Branch, Person } from '../types';

interface VacationModalProps {
  isOpen: boolean;
  onClose: () => void;
  onSaved: () => void;
}

const statuses = ['Запланирован', 'В отпуске', 'Завершен', 'Отозван'];

export function VacationModal({ isOpen, onClose, onSaved }: VacationModalProps) {
  const [branches, setBranches] = useState<Branch[]>([]);
  const [people, setPeople] = useState<Person[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  const [branchId, setBranchId] = useState('');
  const [personId, setPersonId] = useState('');
  const [status, setStatus] = useState('Запланирован');
  const [startDate, setStartDate] = useState('');
  const [endDate, setEndDate] = useState('');

  useEffect(() => {
    if (!isOpen) return;
    setError('');
    branchesApi.getAll().then(setBranches);
    peopleApi.getAll().then(setPeople);
  }, [isOpen]);

  const filteredPeople = useMemo(() => {
    if (!branchId) return people;
    return people.filter((p) => p.branchId === branchId);
  }, [people, branchId]);

  useEffect(() => {
    if (branchId && filteredPeople.length > 0 && !filteredPeople.find((p) => p.id === personId)) {
      setPersonId(filteredPeople[0].id);
    }
  }, [branchId, filteredPeople, personId]);

  const handleSubmit = async () => {
    if (!branchId || !personId || !startDate || !endDate) {
      setError('Заполните обязательные поля');
      return;
    }
    const dto: CreateVacationDto = {
      branchId,
      personId,
      startDate,
      endDate,
      status,
    };
    setLoading(true);
    try {
      await vacationsApi.create(dto);
      onSaved();
      onClose();
      setBranchId('');
      setPersonId('');
      setStatus('Запланирован');
      setStartDate('');
      setEndDate('');
    } catch (err: any) {
      setError(err.response?.data?.message || 'Ошибка создания отпуска');
    } finally {
      setLoading(false);
    }
  };

  if (!isOpen) return null;

  return (
    <div className="modal-backdrop show" onClick={onClose}>
      <div className="modal" onClick={(e) => e.stopPropagation()}>
        <div className="modal-head">
          <h3>Новый отпуск</h3>
          <button type="button" className="close" onClick={onClose}>✕</button>
        </div>
        <div className="modal-body">
          {error && <div className="notice" style={{ marginBottom: '14px', background: 'var(--danger-soft)', color: 'var(--danger)' }}>{error}</div>}
          <div className="form-grid">
            <div className="form-group">
              <label>Сотрудник</label>
              <select value={personId} onChange={(e) => {
                setPersonId(e.target.value);
                const p = people.find((x) => x.id === e.target.value);
                if (p) setBranchId(p.branchId);
              }}>
                <option value="">Выберите сотрудника</option>
                {filteredPeople.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
              </select>
            </div>
            <div className="form-group">
              <label>Филиал</label>
              <select value={branchId} onChange={(e) => setBranchId(e.target.value)}>
                <option value="">Выберите филиал</option>
                {branches.map((b) => <option key={b.id} value={b.id}>{b.name}</option>)}
              </select>
            </div>
            <div className="form-group">
              <label>Дата начала</label>
              <input type="date" value={startDate} onChange={(e) => setStartDate(e.target.value)} />
            </div>
            <div className="form-group">
              <label>Дата окончания</label>
              <input type="date" value={endDate} onChange={(e) => setEndDate(e.target.value)} />
            </div>
            <div className="form-group">
              <label>Статус</label>
              <select value={status} onChange={(e) => setStatus(e.target.value)}>
                {statuses.map((s) => <option key={s} value={s}>{s}</option>)}
              </select>
            </div>
          </div>
        </div>
        <div className="modal-foot">
          <button type="button" className="btn btn-light" onClick={onClose}>Отмена</button>
          <button type="button" className="btn btn-primary" onClick={handleSubmit} disabled={loading}>
            {loading ? 'Создание...' : 'Сохранить'}
          </button>
        </div>
      </div>
    </div>
  );
}
