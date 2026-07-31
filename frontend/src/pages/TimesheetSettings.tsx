export function TimesheetSettingsPage() {
  return (
    <div>
      <div className="page-head">
        <div>
          <h2>Настройки табеля</h2>
          <p>График работы, выходные дни и праздники</p>
        </div>
        <button type="button" className="btn btn-primary">Сохранить настройки</button>
      </div>
      <div className="card">
        <div className="card-body">
          <div className="form-grid">
            <div className="form-group">
              <label>Рабочая неделя</label>
              <select><option value="5">5-дневная рабочая неделя</option><option value="6">6-дневная рабочая неделя</option></select>
            </div>
            <div className="form-group">
              <label>Начало недели</label>
              <select><option value="Mon">Понедельник</option><option value="Sun">Воскресенье</option></select>
            </div>
            <div className="form-group">
              <label>Начало рабочего дня</label>
              <input type="time" defaultValue="09:00" />
            </div>
            <div className="form-group">
              <label>Конец рабочего дня</label>
              <input type="time" defaultValue="18:00" />
            </div>
            <div className="form-group full">
              <label>График по дням недели</label>
              <div className="ts-schedule-grid">
                <div className="ts-schedule-head">День</div>
                <div className="ts-schedule-head">Рабочий</div>
                <div className="ts-schedule-head">Часы</div>
                {['Понедельник', 'Вторник', 'Среда', 'Четверг', 'Пятница', 'Суббота', 'Воскресенье'].map((day, idx) => (
                  <div key={day} className="ts-schedule-row">
                    <div className="ts-schedule-day">{day}</div>
                    <div className="ts-schedule-check">
                      <input type="checkbox" id={`day-${idx}`} defaultChecked={idx < 5} />
                      <label htmlFor={`day-${idx}`}>Рабочий</label>
                    </div>
                    <div className="ts-schedule-hours">
                      <input type="number" defaultValue={idx < 5 ? 8 : 0} min={0} max={24} step={0.5} />
                    </div>
                  </div>
                ))}
              </div>
              <div className="ts-schedule-total">Итого в неделю: <b>40</b> ч</div>
            </div>
            <div className="form-group full">
              <label>Официальные праздники</label>
              <div className="empty">Нет праздников</div>
              <div style={{ marginTop: 10, display: 'flex', gap: 8 }}>
                <input type="date" />
                <input type="text" placeholder="Название праздника" />
                <button type="button" className="btn btn-light btn-sm">Добавить</button>
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
