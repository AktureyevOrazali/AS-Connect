import { Link } from 'react-router-dom';

export function HrPage() {
  return (
    <div>
      <div className="page-head">
        <div>
          <h2>HR и изменение оплаты труда</h2>
          <p>Сравнение старого и нового оклада и бонуса с последовательным утверждением</p>
        </div>
        <button type="button" className="btn btn-primary hr-create">＋ Создать изменение</button>
      </div>
      <div className="grid stats">
        <div className="card stat"><div className="stat-value">0</div><div className="stat-label">Всего заявок</div></div>
        <div className="card stat"><div className="stat-value">0</div><div className="stat-label">В согласовании</div></div>
        <div className="card stat"><div className="stat-value">0</div><div className="stat-label">На рассмотрении HR</div></div>
        <div className="card stat"><div className="stat-value">0</div><div className="stat-label">Исполнено</div></div>
      </div>
      <div className="card" style={{ marginTop: '17px' }}>
        <div className="card-head">
          <h3>Заявления на отпуск / отгул / больничный</h3>
          <div className="actions">
            <Link to="/leaves" className="btn btn-light">Перейти к заявлениям</Link>
          </div>
        </div>
        <div className="card-body">
          <div className="grid stats">
            <div className="card stat"><div className="stat-value">0</div><div className="stat-label">Всего</div></div>
            <div className="card stat"><div className="stat-value">0</div><div className="stat-label">В работе</div></div>
            <div className="card stat"><div className="stat-value">0</div><div className="stat-label">Одобрено</div></div>
            <div className="card stat"><div className="stat-value">0</div><div className="stat-label">Отклонено</div></div>
          </div>
        </div>
      </div>
      <div className="card" style={{ marginTop: '17px' }}>
        <div className="toolbar">
          <input placeholder="Сотрудник, номер, основание" />
          <select><option value="">Все филиалы</option></select>
          <select><option value="">Все статусы</option></select>
        </div>
        <div className="table-wrap">
          <table>
            <thead>
              <tr><th>№</th><th>Сотрудник</th><th>Филиал</th><th>Старое итого</th><th>Новое итого</th><th>Изменение</th><th>Дата действия</th><th>Статус</th><th>Действия</th></tr>
            </thead>
            <tbody>
              <tr><td colSpan={9}><div className="empty">Нет заявок</div></td></tr>
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
