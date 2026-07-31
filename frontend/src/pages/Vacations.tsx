export function VacationsPage() {
  return (
    <div>
      <div className="page-head">
        <div>
          <h2>График отпусков</h2>
          <p>План отпусков в пределах доступных филиалов</p>
        </div>
        <button type="button" className="btn btn-primary vacation-create">＋ Создать отпуск</button>
      </div>
      <div className="card">
        <div className="toolbar">
          <select><option value="">Все филиалы</option></select>
          <select>
            <option value="">Все статусы</option>
            <option>Запланирован</option>
            <option>В отпуске</option>
            <option>Завершен</option>
            <option>Отозван</option>
          </select>
        </div>
        <div className="card-body vacation-board">
          <div className="empty">Нет отпусков</div>
        </div>
      </div>
    </div>
  );
}
