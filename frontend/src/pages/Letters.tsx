export function LettersPage() {
  return (
    <div>
      <div className="page-head">
        <div>
          <h2>Служебные письма</h2>
          <p>Доступ определяется ролью и филиалом пользователя</p>
        </div>
        <button type="button" className="btn btn-primary create-actions">＋ Создать</button>
      </div>
      <div className="tabs">
        <button type="button" className="tab">Все документы</button>
        <button type="button" className="tab active">Письма</button>
        <button type="button" className="tab">Авансы</button>
      </div>
      <div className="card">
        <div className="toolbar">
          <input placeholder="Номер, автор, тема" />
          <select><option value="">Все статусы</option></select>
          <select><option value="">Все филиалы</option></select>
        </div>
        <div className="table-wrap">
          <table>
            <thead>
              <tr><th>№</th><th>Дата</th><th>Автор</th><th>Филиал</th><th>Вид расхода</th><th>Сумма</th><th>Статус</th><th>Действия</th></tr>
            </thead>
            <tbody>
              <tr><td colSpan={8}><div className="empty">Нет писем</div></td></tr>
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
