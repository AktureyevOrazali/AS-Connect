import { LoadingSkeleton } from '../components/LoadingSkeleton';
import { ToggleSquash } from '../components/ToggleSquash';
import { contentLayout } from '../utils/contentLayout';
import { ArrowRight, RefreshCw as ActionRefreshCwIcon, Save as ActionSaveIcon } from '../icons';
import { ActionButton } from '../components/ActionButton';
import { EmptyState } from '../components/EmptyState';
import { FilterBar } from '../components/FilterBar';
import { useState } from "react";
import { Link } from "react-router-dom";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { isAxiosError } from "axios";
import { planningApi } from "../api/planning";
import { portalDate } from "../utils/analytics";
import { useAuthStore } from "../store/auth";
import { TableExportButton } from "../components/TableExportButton";
import { PageSummary } from "../components/PageSummary";
import { formatDate } from "../utils/format";
const failure = (e: unknown) =>
  isAxiosError(e)
    ? String(e.response?.data?.message || "Действие не выполнено")
    : "Действие не выполнено";
export function WorkSchedulesPage() {
  const user = useAuthStore((s) => s.user),
    cache = useQueryClient();
  const [month, setMonth] = useState(portalDate().slice(0, 7)),
    [person, setPerson] = useState(""),
    [error, setError] = useState(""),
    [pending, setPending] = useState(false),
    [success, setSuccess] = useState("");
  const selectMonth = (value: string) => {
    if (/^\d{4}-(0[1-9]|1[0-2])$/.test(value) && value >= '1900-01' && value <= '2100-12') setMonth(value);
  };
  const [from, setFrom] = useState(portalDate()),
    [to, setTo] = useState(portalDate()),
    [weekdays, setWeekdays] = useState([1, 2, 3, 4, 5]),
    [workStart, setWorkStart] = useState("09:00"),
    [workEnd, setWorkEnd] = useState("18:00"),
    [lunchStart, setLunchStart] = useState("13:00"),
    [lunchEnd, setLunchEnd] = useState("14:00"),
    [credit, setCredit] = useState("7"),
    [holidays, setHolidays] = useState(false),
    [reason, setReason] = useState("");
  const query = useQuery({
    queryKey: ["work-schedules", user?.id, month],
    queryFn: () => planningApi.schedules(month),
  });
  const people = query.data?.people || [];
  const personId = people.find(item => item.id === person)?.id || people[0]?.id || "";
  const plans = (query.data?.plans || []).filter(
      (p) => p.personId === personId,
    ),
    planMap = new Map(plans.map((p) => [p.date.slice(0, 10), p]));
  const dates = Array.from(
    {
      length: new Date(
        Number(month.slice(0, 4)),
        Number(month.slice(5, 7)),
        0,
      ).getDate(),
    },
    (_, i) => month + "-" + String(i + 1).padStart(2, "0"),
  );
  const save = async () => {
    setPending(true);
    setError("");
    setSuccess("");
    try {
      await planningApi.saveSchedule({
        personId,
        from,
        to,
        weekdays,
        workStart,
        workEnd,
        lunchStart,
        lunchEnd,
        creditHours: Number(credit),
        workOnHolidays: holidays,
        reason: reason.trim(),
      });
      await Promise.all(
        [
          "work-schedules",
          "review-days",
          "report-attendance",
          "previous-attendance",
          "dashboard-attendance",
          "employee-attendance",
          "attention",
          "timesheet-summary",
        ].map((key) => cache.invalidateQueries({ queryKey: [key] })),
      );
      setSuccess(
        "План сохранён. Автоматические часы пересчитаны; ручные решения сохранены.",
      );
      setMonth(from.slice(0, 7));
    } catch (e) {
      setError(failure(e));
    } finally {
      setPending(false);
    }
  };
  return (
    <div className="operations-page" {...contentLayout(plans.length, 'table')}>
      
      <FilterBar title="Период рабочего графика" onReset={() => selectMonth(portalDate().slice(0, 7))} search={<select aria-label="Сотрудник графика" value={personId} disabled={!personId} onChange={e => setPerson(e.target.value)}>{!personId && <option value="">{query.isPending ? 'Загрузка…' : query.isError ? 'Список недоступен' : 'Нет сотрудников'}</option>}{people.map(p => <option key={p.id} value={p.id}>{p.name} · {p.department?.name || 'Без отдела'}</option>)}</select>} trailing={<><span className="page-result-count">{new Date(`${month}-01T12:00:00`).toLocaleDateString('ru-RU', { month: 'long', year: 'numeric' })}</span><TableExportButton
          name={`График-${month}`}
          disabled={query.isError || !personId}
          sheets={[
            {
              name: "Индивидуальный план",
              columns: [
                "Сотрудник",
                "Дата",
                "Рабочий",
                "Начало",
                "Конец",
                "Обед с",
                "Обед до",
                "Норма",
                "Основание",
              ],
              rows: plans.map((p) => [
                query.data?.people.find((p) => p.id === personId)?.name,
                p.date,
                p.isWorking,
                p.workStart,
                p.workEnd,
                p.lunchStart,
                p.lunchEnd,
                p.creditHours,
                p.reason,
              ]),
            },
          ]}
        /></>}>
        <label>
          Месяц
          <input
            aria-label="Месяц графика"
            type="month"
            min="1900-01"
            max="2100-12"
            value={month}
            onInput={(e) => selectMonth(e.currentTarget.value)}
            onChange={(e) => selectMonth(e.currentTarget.value)}
          />
        </label>
      </FilterBar>
      <div className="schedule-results" tabIndex={0} role="region" aria-label="План рабочего графика">
      {query.isPending && <LoadingSkeleton variant="calendar" rows={4} />}
      {query.isError && (
        <p role="alert">
          График не загрузился.{" "}
          <ActionButton icon={<ActionRefreshCwIcon size={18} />}
            className="btn btn-light"
            onClick={() => void query.refetch()}
          >
            Повторить
          </ActionButton>
        </p>
      )}
      {query.data && !query.isError && (personId ? (
        <section className="card operation-detail">
          <h3>План на месяц</h3>
          <div className="table-wrap">
            <table>
              <thead>
                <tr>
                  <th>Дата</th>
                  <th>Режим</th>
                  <th>Работа</th>
                  <th>Обед</th>
                  <th>Зачётная норма</th>
                  <th>Основание</th>
                </tr>
              </thead>
              <tbody>
                {dates.map((date) => {
                  const p = planMap.get(date);
                  const working =
                    p?.isWorking ??
                    query.data?.calendar.find(
                      (c) => c.personId === personId && c.date === date,
                    )?.isWorking ??
                    false;
                  const absence = query.data?.absences.find(
                    (a) => a.personId === personId && a.date === date,
                  )?.kind;
                  return (
                    <tr key={date}>
                      <td>{formatDate(date)}</td>
                      <td>
                        {absence ||
                          (p
                            ? p.isWorking
                              ? "Рабочий день"
                              : "Выходной"
                            : working
                              ? "Общий график"
                              : "Выходной по календарю")}
                      </td>
                      <td>
                        {p?.isWorking
                          ? `${p.workStart}–${p.workEnd}`
                          : p
                            ? "—"
                            : working
                              ? "09:00–18:00"
                              : "—"}
                      </td>
                      <td>
                        {p?.isWorking
                          ? `${p.lunchStart}–${p.lunchEnd}`
                          : p
                            ? "—"
                            : working
                              ? "13:00–14:00"
                              : "—"}
                      </td>
                      <td>{p ? p.creditHours : working ? 7 : 0}</td>
                      <td>{p?.reason || "Индивидуальный план не назначен"}</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </section>
      ) : <EmptyState title="Пока нет сотрудников для рабочего графика" />)}
      {query.data?.canManage && personId && (
        <details className="page-secondary-details schedule-editor">
          <summary>Изменить график выбранного сотрудника</summary>
          <div className="operation-form">
            <label>
              С даты
              <input
                type="date"
                value={from}
                onChange={(e) => setFrom(e.target.value)}
              />
            </label>
            <label>
              По дату
              <input
                type="date"
                value={to}
                onChange={(e) => setTo(e.target.value)}
              />
            </label>
            {[
              ["Начало работы", workStart, setWorkStart],
              ["Конец работы", workEnd, setWorkEnd],
              ["Начало обеда", lunchStart, setLunchStart],
              ["Конец обеда", lunchEnd, setLunchEnd],
            ].map(([title, value, set]) => (
              <label key={String(title)}>
                {String(title)}
                <input
                  type="time"
                  value={String(value)}
                  onChange={(e) => (set as (v: string) => void)(e.target.value)}
                />
              </label>
            ))}
            <label>
              Норма часов
              <input
                type="number"
                min={0.01}
                max={16}
                step={0.01}
                value={credit}
                onChange={(e) => setCredit(e.target.value)}
              />
            </label>
            <div>
              <p>Рабочие дни недели</p>
              <div className="actions">
                {["Вс", "Пн", "Вт", "Ср", "Чт", "Пт", "Сб"].map((title, i) => (
                  <label className="operation-checkbox" key={i}>
                    <input
                      type="checkbox"
                      checked={weekdays.includes(i)}
                      onChange={(e) =>
                        setWeekdays(
                          e.target.checked
                            ? [...weekdays, i]
                            : weekdays.filter((d) => d !== i),
                        )
                      }
                    />
                    {title}
                  </label>
                ))}
              </div>
            </div>
            <label className="operation-checkbox">
              <ToggleSquash
                checked={holidays}
                onChange={(e) => setHolidays(e.target.checked)}
              />{" "}
              Работать в официальные праздники
            </label>
            <label>
              Основание изменения
              <textarea
                minLength={5}
                maxLength={2000}
                value={reason}
                onChange={(e) => setReason(e.target.value)}
              />
            </label>
            <ActionButton icon={<ActionSaveIcon size={18} />}
              className="btn btn-primary"
              disabled={
                pending ||
                !personId ||
                !from ||
                !to ||
                !credit ||
                reason.trim().length < 5
              }
              onClick={() => void save()}
            >
              Сохранить план
            </ActionButton>
          </div>
        </details>
      )}
      {error && (
        <p role="alert" className="notice">
          {error}
        </p>
      )}
      {success && <p role="status">{success}</p>}
      </div>
    </div>
  );
}
export function ApprovalMetricsPage() {
  const user = useAuthStore((s) => s.user),
    [overdue, setOverdue] = useState(false);
  const query = useQuery({
    queryKey: ["approval-metrics", user?.id],
    queryFn: planningApi.metrics,
    refetchInterval: 60000,
  });
  const all = query.data?.rows || [],
    rows = all.filter((r) => !overdue || r.overdue),
    groups = [...new Set(all.map((r) => r.userId))]
      .map((id) => {
        const items = all.filter((r) => r.userId === id),
          completed = items.filter(
            (r) => r.state === "signed" && r.elapsedHours != null,
          );
        return {
          id,
          name: items[0].name,
          pending: items.filter((r) => r.current).length,
          overdue: items.filter((r) => r.overdue).length,
          average: completed.length
            ? Math.round(
                (completed.reduce((s, r) => s + r.elapsedHours!, 0) /
                  completed.length) *
                  10,
              ) / 10
            : null,
          sample: completed.length,
        };
      })
      .sort((a, b) => b.overdue - a.overdue || b.pending - a.pending);
  return (
    <div className="operations-page" {...contentLayout(all.length, 'dashboard')}>
      <div className="page-head page-controls">
        
        <TableExportButton
          name="Сроки согласования"
          disabled={!query.data}
          sheets={[
            {
              name: "Этапы",
              columns: [
                "Документ",
                "Подразделение",
                "Согласующий",
                "Этап",
                "Попытка",
                "Статус",
                "Получен",
                "Срок",
                "Подписан",
                "Часов",
                "Просрочен",
              ],
              rows: rows.map((r) => [
                r.subject,
                r.department,
                r.name,
                r.position,
                r.attempt || 1,
                r.state === "signed" ? "Подписан" : r.state === "rejected" ? "Возвращён" : ['cancelled','superseded'].includes(r.state) ? 'Прерван' : r.current ? r.overdue ? "Просрочен" : "Ожидает подписи" : "Ожидает своего этапа",
                r.startedAt,
                r.dueAt,
                r.signedAt,
                r.elapsedHours,
                r.overdue,
              ]),
            },
            {
              name: "Узкие места",
              columns: [
                "Согласующий",
                "Ожидают",
                "Просрочены",
                "Среднее, ч",
                "Подписанных этапов в выборке",
              ],
              rows: groups.map((g) => [
                g.name,
                g.pending,
                g.overdue,
                g.average,
                g.sample,
              ]),
            },
          ]}
        />
      </div>
      <PageSummary label="Состояние согласований" items={[
          [all.filter((r) => r.current).length, "Ожидают подписи"],
          [all.filter((r) => r.overdue).length, "Просроченные этапы"],
          [
            all.filter((r) => r.current && !r.dueAt).length,
            "Без заданного срока",
          ],
        ].map(([value, label]) => ({ label: String(label), value: query.isPending || query.isError ? '—' : value }))} />
      <Link className="link-arrow" to="/approval-routes">Настроить сроки этапов <ArrowRight size={15} aria-hidden="true" /></Link>
      {query.isPending && <LoadingSkeleton variant="table" />}
      {query.isError && (
        <p role="alert">
          Сроки не загрузились.{" "}
          <ActionButton icon={<ActionRefreshCwIcon size={18} />}
            className="btn btn-light"
            onClick={() => void query.refetch()}
          >
            Повторить
          </ActionButton>
        </p>
      )}
      <div className="approval-data-panels"><section className="card operation-detail">
        <h3>Нагрузка и скорость согласующих</h3>
        {groups.length ? <div className="table-wrap">
          <table>
            <thead>
              <tr>
                <th>Участник</th>
                <th>Ожидают</th>
                <th>Просрочены</th>
                <th>Среднее, ч</th>
                <th>Выборка</th>
              </tr>
            </thead>
            <tbody>
              {groups.map((g) => (
                <tr key={g.id}>
                  <td>{g.name}</td>
                  <td><div className="approval-workload"><span>{g.pending}</span><i aria-hidden="true" style={{ width: `${g.pending / Math.max(1, ...groups.map(group => group.pending)) * 100}%` }} /></div></td>
                  <td>{g.overdue}</td>
                  <td>{g.average ?? "Нет данных"}</td>
                  <td>{g.sample}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div> : <p className="ledger-no-entries">По выбранным условиям данных о нагрузке пока нет.</p>}
      </section><section className="card operation-detail"><h3>Этапы согласования</h3><label className="operation-checkbox">
        <ToggleSquash
          checked={overdue}
          onChange={(e) => setOverdue(e.target.checked)}
        />
        Только просроченные
      </label>
        {rows.length ? <div className="table-wrap">
          <table>
            <thead>
              <tr>
                <th>Документ</th>
                <th>Участник</th>
                <th>Этап</th>
                <th>Получен</th>
                <th>Срок</th>
                <th>Статус</th>
              </tr>
            </thead>
            <tbody>
              {rows.map((r) => (
                <tr key={`${r.documentId}:${r.attempt || 1}:${r.position}`}>
                  <td>
                    <Link
                      to={"/service-docs?scope=all&document=" + r.documentId}
                    >
                      {r.subject}
                    </Link>
                  </td>
                  <td>{r.name}</td>
                  <td>{r.position} · попытка {r.attempt || 1}</td>
                  <td>
                    {r.startedAt
                      ? new Date(r.startedAt).toLocaleString("ru", {timeZone:'Asia/Qyzylorda'})
                      : "Не начат"}
                  </td>
                  <td>
                    {r.dueAt
                      ? new Date(r.dueAt).toLocaleString("ru", {timeZone:'Asia/Qyzylorda'})
                      : "Не задан"}
                  </td>
                  <td className={r.overdue ? "operation-overdue" : ""}>
                    {r.state === "signed"
                      ? "Подписан"
                      : r.state === "rejected"
                        ? "Возвращён"
                        : ['cancelled','superseded'].includes(r.state)
                          ? 'Прерван'
                        : r.current
                          ? r.overdue
                            ? "Просрочен"
                            : "Ожидает подписи"
                          : "Ожидает своего этапа"}
                  </td>
                </tr>
              ))}
              
            </tbody>
          </table>
        </div> : <p className="ledger-no-entries">Этапов по выбранным условиям нет.</p>}
      </section></div>
    </div>
  );
}
