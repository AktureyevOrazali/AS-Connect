export function AuditPage() {
  return (
    <div>
      <div className="page-head">
        <div>
          <h2>Журнал действий</h2>
          <p>История действий согласно области доступа</p>
        </div>
      </div>
      <div className="card">
        <div className="toolbar">
          <input placeholder="Пользователь, документ, действие" />
        </div>
        <div className="table-wrap">
          <table>
            <thead>
              <tr><th>Дата</th><th>Пользователь</th><th>Роль</th><th>Филиал</th><th>Раздел</th><th>Объект</th><th>Действие</th></tr>
            </thead>
            <tbody>
              <tr><td colSpan={7}><div className="empty">Нет записей</div></td></tr>
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
