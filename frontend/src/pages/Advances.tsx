import { useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { documentsApi, type Document } from '../api/documents';
import { branchesApi } from '../api/branches';
import type { Branch } from '../types';
import { AdvanceModal } from '../components/AdvanceModal';
import { formatCurrency } from '../utils/format';

const statuses = ['Создано', 'На согласовании', 'Завершено', 'Отклонено'];

export function AdvancesPage() {
  const [documents, setDocuments] = useState<Document[]>([]);
  const [branches, setBranches] = useState<Branch[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState('');
  const [branchFilter, setBranchFilter] = useState('');
  const [modalOpen, setModalOpen] = useState(false);

  const load = () => {
    setLoading(true);
    Promise.all([
      documentsApi.getAll({ type: 'ADVANCE' }),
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

  const stats = useMemo(() => {
    const total = documents.reduce((sum, d) => sum + (d.amount || 0), 0);
    const rest = documents.reduce((sum, d) => sum + ((d.amount || 0) - (d.used || 0)), 0);
    const overdue = documents.filter((d) => {
      if (!d.endDate || d.status === 'Завершено' || d.status === 'Отклонено') return false;
      return new Date(d.endDate) < new Date();
    }).length;
    return { total, rest, count: documents.length, overdue };
  }, [documents]);

  const filtered = useMemo(() => {
    return documents.filter((d) => {
      const matchesSearch = !search ||
        d.person?.name?.toLowerCase().includes(search.toLowerCase()) ||
        d.number?.toLowerCase().includes(search.toLowerCase());
      const matchesStatus = !statusFilter || d.status === statusFilter;
      const matchesBranch = !branchFilter || d.branchId === branchFilter;
      return matchesSearch && matchesStatus && matchesBranch;
    });
  }, [documents, search, statusFilter, branchFilter]);

  return (
    <>
      <div className="page-head">
        <div>
          <h2>Авансы</h2>
          <p>Филиальные или общие данные согласно роли</p>
        </div>
        <button type="button" className="btn btn-primary create-actions" onClick={() => setModalOpen(true)}>＋ Создать</button>
      </div>
      <div className="tabs">
        <Link to="/service-docs" className="tab">Все документы</Link>
        <Link to="/letters" className="tab">Письма</Link>
        <span className="tab active">Авансы</span>
      </div>
      <div className="grid stats">
        <div className="card stat"><div className="stat-value">{formatCurrency(stats.total)}</div><div className="stat-label">Выдано</div></div>
        <div className="card stat"><div className="stat-value">{formatCurrency(stats.rest)}</div><div className="stat-label">Остаток</div></div>
        <div className="card stat"><div className="stat-value">{stats.count}</div><div className="stat-label">Заявок</div></div>
        <div className="card stat"><div className="stat-value">{stats.overdue}</div><div className="stat-label">Просрочено</div></div>
      </div>
      <div className="card" style={{ marginTop: '17px' }}>
        <div className="toolbar">
          <input placeholder="Сотрудник, номер" value={search} onChange={(e) => setSearch(e.target.value)} />
          <select value={statusFilter} onChange={(e) => setStatusFilter(e.target.value)}>
            <option value="">Все статусы</option>
            {statuses.map((s) => <option key={s} value={s}>{s}</option>)}
          </select>
          <select value={branchFilter} onChange={(e) => setBranchFilter(e.target.value)}>
            <option value="">Все филиалы</option>
            {branches.map((b) => <option key={b.id} value={b.id}>{b.name}</option>)}
          </select>
        </div>
        <div className="table-wrap">
          <table>
            <thead>
              <tr><th>№</th><th>Сотрудник</th><th>Филиал</th><th>Цель</th><th>Сумма</th><th>Использовано</th><th>Остаток</th><th>Статус</th><th>Действия</th></tr>
            </thead>
            <tbody>
              {loading ? (
                <tr><td colSpan={9}><div className="empty">Загрузка...</div></td></tr>
              ) : filtered.length === 0 ? (
                <tr><td colSpan={9}><div className="empty">Нет авансов</div></td></tr>
              ) : (
                filtered.map((d) => (
                  <tr key={d.id}>
                    <td>{d.number || d.id.slice(0, 6)}</td>
                    <td>{d.person?.name}</td>
                    <td>{d.branch?.name}</td>
                    <td>{(d.data?.catalogName as string) || '—'}</td>
                    <td className="amount">{formatCurrency(d.amount)}</td>
                    <td className="amount">{formatCurrency(d.used)}</td>
                    <td className="amount">{formatCurrency((d.amount || 0) - (d.used || 0))}</td>
                    <td><span className={`status ${d.rejected ? 'status-red' : d.status === 'Завершено' ? 'status-green' : 'status-yellow'}`}>{d.status}</span></td>
                    <td><button type="button" className="link">Открыть</button></td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>

      <AdvanceModal isOpen={modalOpen} onClose={() => setModalOpen(false)} onSaved={load} />
    </>
  );
}
