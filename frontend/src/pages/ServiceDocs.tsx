import { Link } from 'react-router-dom';

export function ServiceDocsPage() {
  return (
    <div className="service-layout">
      <div className="service-main-card">
        <div className="service-main-head">
          <div>
            <h2>Служебные документы</h2>
            <p>Письма и авансы</p>
          </div>
          <div className="actions create-actions">
            <button type="button" className="btn btn-primary">＋ Письмо</button>
            <button type="button" className="btn btn-success">＋ Аванс</button>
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
              <div className="module-metric"><b>0</b><span>всего</span></div>
              <div className="module-metric"><b>0</b><span>в работе</span></div>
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
              <div className="module-metric"><b>0</b><span>заявок</span></div>
              <div className="module-metric"><b>0 ₸</b><span>с учетом трат</span></div>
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
                <tr><td colSpan={6}><div className="empty">Нет документов</div></td></tr>
              </tbody>
            </table>
          </div>
        </div>
      </div>
    </div>
  );
}
