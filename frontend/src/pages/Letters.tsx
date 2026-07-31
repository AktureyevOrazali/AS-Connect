import { useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { documentsApi, type Document } from '../api/documents';
import { branchesApi } from '../api/branches';
import type { Branch } from '../types';
import { LetterModal } from '../components/LetterModal';
import { formatDate, formatCurrency } from '../utils/format';

const statuses = ['Создано', 'На согласовании', 'Завершено', 'Отклонено'];

export function LettersPage() {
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
      documentsApi.getAll({ type: 'LETTER' }),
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
          <h2>Служебные письма</h2>
          <p>Доступ определяется ролью и филиалом пользователя</p>
        </div>
        <button type="button" className="btn btn-primary create-actions" onClick={() => setModalOpen(true)}>＋ Создать</button>
      </div>
      <div className="tabs">
        <Link to="/service-docs" className="tab">Все документы</Link>
        <span className="tab active">Письма</span>
        <Link to="/advances" className="tab">Авансы</Link>
      </div>
      <div className="card">
        <div className="toolbar">
          <input placeholder="Номер, автор, тема" value={search} onChange={(e) => setSearch(e.target.value)} />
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
              <tr><th>№</th><th>Дата</th><th>Автор</th><th>Филиал</th><th>Вид расхода</th><th>Сумма</th><th>Статус</th><th>Действия</th></tr>
            </thead>
            <tbody>
              {loading ? (
                <tr><td colSpan={8}><div className="empty">Загрузка...</div></td></tr>
              ) : filtered.length === 0 ? (
                <tr><td colSpan={8}><div className="empty">Нет писем</div></td></tr>
              ) : (
                filtered.map((d) => (
                  <tr key={d.id}>
                    <td>{d.number || d.id.slice(0, 6)}</td>
                    <td>{formatDate(d.createdAt)}</td>
                    <td>{d.person?.name}</td>
                    <td>{d.branch?.name}</td>
                    <td>{(d.data?.catalogName as string) || '—'}</td>
                    <td className="amount">{formatCurrency(d.amount)}</td>
                    <td><span className={`status ${d.rejected ? 'status-red' : d.status === 'Завершено' ? 'status-green' : 'status-blue'}`}>{d.status}</span></td>
                    <td><button type="button" className="link">Открыть</button></td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>

      <LetterModal isOpen={modalOpen} onClose={() => setModalOpen(false)} onSaved={load} />
    </>
  );
}
