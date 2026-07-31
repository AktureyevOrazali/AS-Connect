import { useEffect, useMemo, useState } from 'react';
import { documentsApi, type Document } from '../api/documents';
import { branchesApi } from '../api/branches';
import type { Branch } from '../types';
import { TripModal } from '../components/TripModal';
import { formatDate, formatCurrency } from '../utils/format';

const statuses = ['Создано', 'На согласовании', 'Завершено', 'Отклонено'];

export function TripsPage() {
  const [documents, setDocuments] = useState<Document[]>([]);
  const [branches, setBranches] = useState<Branch[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [branchFilter, setBranchFilter] = useState('');
  const [statusFilter, setStatusFilter] = useState('');
  const [modalOpen, setModalOpen] = useState(false);

  const load = () => {
    setLoading(true);
    Promise.all([
      documentsApi.getAll({ type: 'TRIP' }),
      branchesApi.getAll(),
    ]).then(([docs, b]) => {
      setDocuments(docs);
      setBranches(b);
      setLoading(false);
    }).catch(() => setLoading(false));
  };

  useEffect(() => {
    load();
  }, []);

  const filtered = useMemo(() => {
    return documents.filter((d) => {
      const matchesSearch = !search ||
        d.subject?.toLowerCase().includes(search.toLowerCase()) ||
        d.destination?.toLowerCase().includes(search.toLowerCase()) ||
        d.number?.toLowerCase().includes(search.toLowerCase());
      const matchesBranch = !branchFilter || d.branchId === branchFilter;
      const matchesStatus = !statusFilter || d.status === statusFilter;
      return matchesSearch && matchesBranch && matchesStatus;
    });
  }, [documents, search, branchFilter, statusFilter]);

  return (
    <>
      <div className="page-head">
        <div>
          <h2>Командировочные документы</h2>
          <p>Создание командировки, сотрудники, статьи расходов и подписи согласующих лиц</p>
        </div>
        <button type="button" className="btn btn-primary create-actions" onClick={() => setModalOpen(true)}>＋ Создать командировочное</button>
      </div>
      <div className="notice" style={{ marginBottom: '15px' }}>
        В карточке командировки указываются место назначения, цель, период, сотрудники и суммы по каждой статье. При просмотре отображается полная расшифровка и маршрут подписей.
      </div>
      <div className="card">
        <div className="toolbar">
          <input placeholder="Номер, цель, место назначения" value={search} onChange={(e) => setSearch(e.target.value)} />
          <select value={branchFilter} onChange={(e) => setBranchFilter(e.target.value)}>
            <option value="">Все филиалы</option>
            {branches.map((b) => <option key={b.id} value={b.id}>{b.name}</option>)}
          </select>
          <select value={statusFilter} onChange={(e) => setStatusFilter(e.target.value)}>
            <option value="">Все статусы</option>
            {statuses.map((s) => <option key={s} value={s}>{s}</option>)}
          </select>
        </div>
        <div className="table-wrap">
          <table>
            <thead>
              <tr><th>№</th><th>Филиал</th><th>Место назначения</th><th>Цель</th><th>Период</th><th>Сотрудников</th><th>Сумма</th><th>Статус</th><th>Действия</th></tr>
            </thead>
            <tbody>
              {loading ? (
                <tr><td colSpan={9}><div className="empty">Загрузка...</div></td></tr>
              ) : filtered.length === 0 ? (
                <tr><td colSpan={9}><div className="empty">Нет командировок</div></td></tr>
              ) : (
                filtered.map((d) => {
                  const employees = (d.data?.employees as Array<{ personId: string }>) || [];
                  return (
                    <tr key={d.id}>
                      <td>{d.number || d.id.slice(0, 6)}</td>
                      <td>{d.branch?.name}</td>
                      <td>{d.destination || '—'}</td>
                      <td>{d.subject || '—'}</td>
                      <td>{d.startDate && d.endDate ? `${formatDate(d.startDate)} – ${formatDate(d.endDate)}` : '—'}</td>
                      <td>{employees.length}</td>
                      <td className="amount">{formatCurrency(d.amount)}</td>
                      <td><span className={`status ${d.rejected ? 'status-red' : d.status === 'Завершено' ? 'status-green' : 'status-blue'}`}>{d.status}</span></td>
                      <td><button type="button" className="link">Открыть</button></td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </div>

      <TripModal isOpen={modalOpen} onClose={() => setModalOpen(false)} onSaved={load} />
    </>
  );
}
