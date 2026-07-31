import { useEffect, useMemo, useState } from 'react';
import { vacationsApi, type Vacation } from '../api/vacations';
import { branchesApi } from '../api/branches';
import type { Branch } from '../types';
import { VacationModal } from '../components/VacationModal';
import { formatDate } from '../utils/format';

const statuses = ['Запланирован', 'В отпуске', 'Завершен', 'Отозван'];

export function VacationsPage() {
  const [vacations, setVacations] = useState<Vacation[]>([]);
  const [branches, setBranches] = useState<Branch[]>([]);
  const [loading, setLoading] = useState(true);
  const [branchFilter, setBranchFilter] = useState('');
  const [statusFilter, setStatusFilter] = useState('');
  const [modalOpen, setModalOpen] = useState(false);

  const load = () => {
    setLoading(true);
    Promise.all([
      vacationsApi.getAll(),
      branchesApi.getAll(),
    ]).then(([v, b]) => {
      setVacations(v);
      setBranches(b);
      setLoading(false);
    }).catch(() => setLoading(false));
  };

  useEffect(() => {
    load();
  }, []);

  const filtered = useMemo(() => {
    return vacations.filter((v) => {
      const matchesBranch = !branchFilter || v.branchId === branchFilter;
      const matchesStatus = !statusFilter || v.status === statusFilter;
      return matchesBranch && matchesStatus;
    });
  }, [vacations, branchFilter, statusFilter]);

  return (
    <>
      <div className="page-head">
        <div>
          <h2>График отпусков</h2>
          <p>План отпусков в пределах доступных филиалов</p>
        </div>
        <button type="button" className="btn btn-primary vacation-create" onClick={() => setModalOpen(true)}>＋ Создать отпуск</button>
      </div>
      <div className="card">
        <div className="toolbar">
          <select value={branchFilter} onChange={(e) => setBranchFilter(e.target.value)}>
            <option value="">Все филиалы</option>
            {branches.map((b) => <option key={b.id} value={b.id}>{b.name}</option>)}
          </select>
          <select value={statusFilter} onChange={(e) => setStatusFilter(e.target.value)}>
            <option value="">Все статусы</option>
            {statuses.map((s) => <option key={s} value={s}>{s}</option>)}
          </select>
        </div>
        <div className="card-body vacation-board">
          {loading ? (
            <div className="empty">Загрузка...</div>
          ) : filtered.length === 0 ? (
            <div className="empty">Нет отпусков</div>
          ) : (
            <>
              <div className="vacation-header">
                <div>Сотрудник</div>
                <div>Период</div>
                <div>Действия</div>
              </div>
              {filtered.map((v) => (
                <div key={v.id} className="vacation-row">
                  <div className="vacation-info">
                    <b>{v.person?.name}</b>
                    <div className="vacation-meta">{v.branch?.name} · {v.person?.position}</div>
                    <div className="vacation-dates">{formatDate(v.startDate)} – {formatDate(v.endDate)}</div>
                  </div>
                  <div className="vacation-track">
                    <div className={`vac-bar status-${
                      v.status === 'Запланирован' ? 'blue' :
                      v.status === 'В отпуске' ? 'green' :
                      v.status === 'Завершен' ? 'yellow' : 'red'
                    }`} style={{ left: '5%', width: '90%' }} title={v.status}></div>
                  </div>
                  <div className="vacation-actions">
                    <span className={`status status-${
                      v.status === 'Запланирован' ? 'blue' :
                      v.status === 'В отпуске' ? 'green' :
                      v.status === 'Завершен' ? 'yellow' : 'red'
                    }`}>{v.status}</span>
                    <button type="button" className="btn btn-light btn-sm">Открыть</button>
                  </div>
                </div>
              ))}
            </>
          )}
        </div>
      </div>

      <VacationModal isOpen={modalOpen} onClose={() => setModalOpen(false)} onSaved={load} />
    </>
  );
}
