import { Link } from 'react-router-dom';
import { useEffect, useMemo, useState } from 'react';
import { documentsApi, type Document } from '../api/documents';
import { LetterModal } from '../components/LetterModal';
import { AdvanceModal } from '../components/AdvanceModal';
import { formatDate } from '../utils/format';

export function ServiceDocsPage() {
  const [documents, setDocuments] = useState<Document[]>([]);
  const [loading, setLoading] = useState(true);
  const [letterOpen, setLetterOpen] = useState(false);
  const [advanceOpen, setAdvanceOpen] = useState(false);

  const load = () => {
    setLoading(true);
    documentsApi.getAll().then((data) => {
      setDocuments(data);
      setLoading(false);
    }).catch(() => setLoading(false));
  };

  useEffect(() => {
    load();
  }, []);

  const letters = useMemo(() => documents.filter((d) => d.type === 'LETTER'), [documents]);
  const advances = useMemo(() => documents.filter((d) => d.type === 'ADVANCE'), [documents]);

  const lettersWork = letters.filter((d) => d.status !== 'Завершено' && d.status !== 'Отклонено').length;
  const advancesRest = advances.reduce((sum, d) => sum + ((d.amount || 0) - (d.used || 0)), 0);

  const latest = useMemo(() => [...documents].sort((a, b) =>
    new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime()
  ).slice(0, 10), [documents]);

  return (
    <>
      <div className="service-layout">
        <div className="service-main-card">
          <div className="service-main-head">
            <div>
              <h2>Служебные документы</h2>
              <p>Письма и авансы</p>
            </div>
            <div className="actions create-actions">
              <button type="button" className="btn btn-primary" onClick={() => setLetterOpen(true)}>＋ Письмо</button>
              <button type="button" className="btn btn-success" onClick={() => setAdvanceOpen(true)}>＋ Аванс</button>
            </div>
          </div>
          <div className="grid service-grid">
            <div className="module-card compact">
              <div className="module-top">
                <div>
                  <h3>Служебные письма</h3>
                  <p>Исходящие, отклоненные, подписанные и в работе.</p>
                </div>
                <div className="module-icon">✉</div>
              </div>
              <div className="module-metrics">
                <div className="module-metric"><b>{letters.length}</b><span>всего</span></div>
                <div className="module-metric"><b>{lettersWork}</b><span>в работе</span></div>
              </div>
              <Link to="/letters" className="btn btn-light">Открыть</Link>
            </div>
            <div className="module-card compact">
              <div className="module-top">
                <div>
                  <h3>Авансы</h3>
                  <p>Выданные, согласованные и закрытые суммы.</p>
                </div>
                <div className="module-icon">₸</div>
              </div>
              <div className="module-metrics">
                <div className="module-metric"><b>{advances.length}</b><span>заявок</span></div>
                <div className="module-metric"><b>{advancesRest.toLocaleString('ru-RU')} ₸</b><span>с учетом трат</span></div>
              </div>
              <Link to="/advances" className="btn btn-light">Открыть</Link>
            </div>
          </div>
        </div>
        <div className="service-history">
          <div className="card">
            <div className="card-head"><h3>Последние документы</h3></div>
            <div className="table-wrap">
              <table>
                <thead>
                  <tr><th>Документ</th><th>Раздел</th><th>Сотрудник</th><th>Дата</th><th>Статус</th><th></th></tr>
                </thead>
                <tbody>
                  {loading ? (
                    <tr><td colSpan={6}><div className="empty">Загрузка...</div></td></tr>
                  ) : latest.length === 0 ? (
                    <tr><td colSpan={6}><div className="empty">Нет документов</div></td></tr>
                  ) : (
                    latest.map((d) => (
                      <tr key={d.id}>
                        <td>{d.type === 'LETTER' ? `Письмо №${d.number || d.id.slice(0, 6)}` : `Аванс №${d.number || d.id.slice(0, 6)}`}</td>
                        <td>{d.type === 'LETTER' ? 'Служебные письма' : 'Авансы'}</td>
                        <td>{d.person?.name}</td>
                        <td>{formatDate(d.createdAt)}</td>
                        <td><span className={`status ${d.rejected ? 'status-red' : d.status === 'Завершено' ? 'status-green' : 'status-blue'}`}>{d.status}</span></td>
                        <td><Link to={d.type === 'LETTER' ? '/letters' : '/advances'} className="link">Открыть</Link></td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      </div>

      <LetterModal isOpen={letterOpen} onClose={() => setLetterOpen(false)} onSaved={load} />
      <AdvanceModal isOpen={advanceOpen} onClose={() => setAdvanceOpen(false)} onSaved={load} />
    </>
  );
}
