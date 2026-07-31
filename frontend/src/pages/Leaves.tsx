export function LeavesPage() {
  return (
    <div>
      <div className="page-head">
        <div>
          <h2>Заявления</h2>
          <p>Отпуск, отгул, больничный и другие виды отсутствия</p>
        </div>
        <button type="button" className="btn btn-primary create-actions">＋ Создать</button>
      </div>
      <div className="tabs">
        <button type="button" className="tab">HR и оплата труда</button>
        <button type="button" className="tab active">Заявления</button>
      </div>
      <div className="card">
        <div className="toolbar">
          <input placeholder="Сотрудник, номер" />
          <select><option value="">Все статусы</option></select>
          <select><option value="">Все филиалы</option></select>
        </div>
        <div className="table-wrap">
          <table>
            <thead>
              <tr><th>№</th><th>Сотрудник</th><th>Филиал</th><th>Вид</th><th>Период</th><th>Дней</th><th>Статус</th><th>Действия</th></tr>
            </thead>
            <tbody>
              <tr><td colSpan={8}><div className="empty">Нет заявлений</div></td></tr>
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
