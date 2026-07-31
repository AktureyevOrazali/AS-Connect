import { useEffect, useMemo, useState } from 'react';
import { branchesApi } from '../api/branches';
import { peopleApi } from '../api/people';
import { documentsApi, type CreateDocumentDto } from '../api/documents';
import type { Branch, Person } from '../types';

interface TripModalProps {
  isOpen: boolean;
  onClose: () => void;
  onSaved: () => void;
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

export function TripModal({ isOpen, onClose, onSaved }: TripModalProps) {
  const [branches, setBranches] = useState<Branch[]>([]);
  const [people, setPeople] = useState<Person[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  const [branchId, setBranchId] = useState('');
  const [destination, setDestination] = useState('');
  const [purpose, setPurpose] = useState('');
  const [startDate, setStartDate] = useState('');
  const [endDate, setEndDate] = useState('');
  const [comment, setComment] = useState('');
  const [employees, setEmployees] = useState<TripEmployee[]>([]);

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

  const addEmployee = (personId: string) => {
    if (employees.find((e) => e.personId === personId)) return;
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

  const handleSubmit = async () => {
    if (!branchId || !destination || !purpose || !startDate || !endDate || employees.length === 0) {
      setError('Заполните обязательные поля и добавьте хотя бы одного сотрудника');
      return;
    }
    const dto: CreateDocumentDto = {
      type: 'TRIP',
      branchId,
      personId: employees[0].personId,
      destination,
      subject: purpose,
      startDate,
      endDate,
      comment,
      amount: totals.all,
      data: {
        employees,
      },
      status: 'Создано',
      stage: 0,
    };
    setLoading(true);
    try {
      await documentsApi.create(dto);
      onSaved();
      onClose();
      setBranchId('');
      setDestination('');
      setPurpose('');
      setStartDate('');
      setEndDate('');
      setComment('');
      setEmployees([]);
    } catch (err: any) {
      setError(err.response?.data?.message || 'Ошибка создания командировки');
    } finally {
      setLoading(false);
    }
  };

  if (!isOpen) return null;

  return (
    <div className="modal-backdrop show" onClick={onClose}>
      <div className="modal wide" onClick={(e) => e.stopPropagation()}>
        <div className="modal-head">
          <h3>Новое командировочное</h3>
          <button type="button" className="close" onClick={onClose}>✕</button>
        </div>
        <div className="modal-body">
          {error && <div className="notice" style={{ marginBottom: '14px', background: 'var(--danger-soft)', color: 'var(--danger)' }}>{error}</div>}
          <div className="form-grid trip-form-grid">
            <div className="form-group">
              <label>Филиал</label>
              <select value={branchId} onChange={(e) => setBranchId(e.target.value)}>
                <option value="">Выберите филиал</option>
                {branches.map((b) => <option key={b.id} value={b.id}>{b.name}</option>)}
              </select>
            </div>
            <div className="form-group">
              <label>Место назначения</label>
              <input value={destination} onChange={(e) => setDestination(e.target.value)} placeholder="Город / организация" />
            </div>
            <div className="form-group full">
              <label>Цель командировки</label>
              <input value={purpose} onChange={(e) => setPurpose(e.target.value)} placeholder="Например: Переговоры с партнерами" />
            </div>
            <div className="form-group">
              <label>Дата начала</label>
              <input type="date" value={startDate} onChange={(e) => setStartDate(e.target.value)} />
            </div>
            <div className="form-group">
              <label>Дата окончания</label>
              <input type="date" value={endDate} onChange={(e) => setEndDate(e.target.value)} />
            </div>
          </div>

          <div className="trip-employees-section">
            <div className="trip-section-header">
              <h4>Командируемые сотрудники и расходы</h4>
              <select
                value=""
                onChange={(e) => e.target.value && addEmployee(e.target.value)}
                style={{ minWidth: '220px' }}
              >
                <option value="">＋ Добавить сотрудника</option>
                {filteredPeople
                  .filter((p) => !employees.find((e) => e.personId === p.id))
                  .map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
              </select>
            </div>
            <div className="trip-employees-table-wrap">
              <table className="trip-employees-table">
                <thead>
                  <tr>
                    <th>ФИО</th>
                    <th className="amount">Суточные</th>
                    <th className="amount">Проживание</th>
                    <th className="amount">Проезд</th>
                    <th className="amount">Такси</th>
                    <th className="amount">ГСМ</th>
                    <th className="amount">Канцтовары</th>
                    <th className="amount">Итого</th>
                    <th></th>
                  </tr>
                </thead>
                <tbody>
                  {employees.length === 0 ? (
                    <tr><td colSpan={9} className="empty-state">Добавьте сотрудников</td></tr>
                  ) : (
                    employees.map((e) => {
                      const p = people.find((x) => x.id === e.personId);
                      const rowTotal = e.daily + e.stay + e.transport + e.taxi + e.fuel + e.office;
                      return (
                        <tr key={e.personId}>
                          <td>
                            <div className="employee-info">
                              <div className="employee-avatar">{p?.name?.slice(0, 2).toUpperCase()}</div>
                              <div>
                                <b>{p?.name}</b>
                                <small>{p?.position}</small>
                              </div>
                            </div>
                          </td>
                          {(['daily', 'stay', 'transport', 'taxi', 'fuel', 'office'] as const).map((field) => (
                            <td key={field} className="amount">
                              <input
                                type="number"
                                min={0}
                                value={e[field]}
                                onChange={(ev) => updateEmployee(e.personId, field, Number(ev.target.value))}
                              />
                            </td>
                          ))}
                          <td className="amount row-total">{rowTotal.toLocaleString('ru-RU')}</td>
                          <td><button type="button" className="btn-icon" onClick={() => removeEmployee(e.personId)}>🗑</button></td>
                        </tr>
                      );
                    })
                  )}
                </tbody>
                {employees.length > 0 && (
                  <tfoot>
                    <tr>
                      <td colSpan={1}><b>Итого по всем сотрудникам</b></td>
                      <td className="amount">{totals.daily.toLocaleString('ru-RU')}</td>
                      <td className="amount">{totals.stay.toLocaleString('ru-RU')}</td>
                      <td className="amount">{totals.transport.toLocaleString('ru-RU')}</td>
                      <td className="amount">{totals.taxi.toLocaleString('ru-RU')}</td>
                      <td className="amount">{totals.fuel.toLocaleString('ru-RU')}</td>
                      <td className="amount">{totals.office.toLocaleString('ru-RU')}</td>
                      <td className="amount">{totals.all.toLocaleString('ru-RU')}</td>
                      <td></td>
                    </tr>
                  </tfoot>
                )}
              </table>
            </div>
          </div>

          <div className="form-group full">
            <label>Комментарий</label>
            <textarea value={comment} onChange={(e) => setComment(e.target.value)} placeholder="Комментарий..." />
          </div>
        </div>
        <div className="modal-foot">
          <button type="button" className="btn btn-light" onClick={onClose}>Отмена</button>
          <button type="button" className="btn btn-primary" onClick={handleSubmit} disabled={loading}>
            {loading ? 'Создание...' : 'Создать'}
          </button>
        </div>
      </div>
    </div>
  );
}
