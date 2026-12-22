import { ToggleSquash } from '../../components/ToggleSquash';
import { SearchExpand } from "../../components/SearchExpand";
import { contentLayout } from '../../utils/contentLayout';
import { CalendarDays as ActionCalendarDaysIcon, Check as ActionCheckIcon, Download as ActionDownloadIcon, Eye as ActionEyeIcon, X as ActionXIcon } from '../../icons';
import { ActionButton } from '../../components/ActionButton';
import { FilterBar } from '../../components/FilterBar';
import { useState, useEffect } from 'react';
import { useSearchParams } from 'react-router-dom';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { operationsApi, type ReviewDay, type Closure } from '../../api/operations';
import { departmentsApi } from '../../api/departments';
import { useAuthStore } from '../../store/auth';
import { TableExportButton } from '../../components/TableExportButton';
import { portalDate } from '../../utils/analytics';
import { formatDate } from '../../utils/format';
import { exportExcel } from '../../utils/tableExport';
import { timesheetSheets } from '../../utils/timesheetExport';
import "../../styles/operations.css";
import { QueryState } from './shared';
import { errorText } from './messages';

function ClosureCard({
  closure,
  canManage,
  refresh,
}: {
  closure: Closure;
  canManage: boolean;
  refresh: () => unknown;
}) {
  const [reason, setReason] = useState("");
  const [error, setError] = useState("");
  const [pending, setPending] = useState(false);
  const reopen = async () => {
    setPending(true);
    try {
      await operationsApi.reopen(closure.key, reason);
      await refresh();
      setReason("");
    } catch (e) {
      setError(errorText(e));
    } finally {
      setPending(false);
    }
  };
  const download = async (revision = closure.revision) => {
    try {
      const version = await operationsApi.closureVersion(closure.key, revision);
      await exportExcel(
        [
          ...timesheetSheets(version.snapshot.summary.organizations, [], version.year, version.month, `Зафиксированный табель · ${version.key} · Версия ${version.revision}`),
          {
            name: "Проверки",
            columns: [
              "Сотрудник",
              "Дата",
              "Часы",
              "Замечания",
              "Проверил",
              "Причина",
            ],
            rows: version.snapshot.attendance.map((d) => [
              d.personName,
              d.date,
              d.hours,
              d.flags.map((f) => f.label).join("; "),
              d.review?.by,
              d.review?.reason,
            ]),
          },
          {
            name: "Подтверждение",
            columns: ["Месяц", "Версия", "Закрыл", "Дата", "SHA-256"],
            rows: [
              [
                version.key,
                version.revision,
                version.closedByName,
                version.closedAt,
                version.hash,
              ],
            ],
          },
        ],
        `Закрытый-табель-${closure.key.replace(":", "-")}-v${version.revision}`,
      );
    } catch (e) {
      setError(errorText(e));
    }
  };
  return (
    <section className="card operation-detail">
      <h3>
        {closure.status === "closed" ? "Месяц закрыт" : "Открыта корректировка"}{" "}
        · версия {closure.revision}
      </h3>
      <p>
        {new Date(closure.closedAt).toLocaleString("ru")} · ответственный:{" "}
        {closure.closedByName}
      </p>
      <details className="page-secondary-details"><summary>Проверка версии</summary><small className="operation-hash">SHA-256: {closure.hash}</small></details>
      <ActionButton icon={<ActionDownloadIcon size={18} />} className="btn btn-light" onClick={() => void download()}>
        Выгрузить зафиксированную версию
      </ActionButton>
      {closure.status === "closed" && canManage && (
        <div className="operation-form">
          <label>
            Причина корректировки
            <textarea
              value={reason}
              minLength={5}
              maxLength={2000}
              onChange={(e) => setReason(e.target.value)}
            />
          </label>
          <ActionButton icon={<ActionEyeIcon size={18} />}
            className="btn btn-light"
            disabled={reason.trim().length < 5 || pending}
            onClick={() => void reopen()}
          >
            Открыть корректировку
          </ActionButton>
        </div>
      )}
      {closure.versions.length > 1 && (
        <div>
          Сохранённые версии:{" "}
          {closure.versions.map((v) => (
            <ActionButton icon={<ActionDownloadIcon size={18} />}
              key={v.revision}
              className="btn btn-light"
              onClick={() => void download(v.revision)}
            >
              Выгрузить v{v.revision}
            </ActionButton>
          ))}
        </div>
      )}
      {error && (
        <p className="notice" role="alert">
          {error}
        </p>
      )}
    </section>
  );
}

export function AttendanceReviewPage() {
  const [params, setParams] = useSearchParams();
  const user = useAuthStore((s) => s.user);
  const cache = useQueryClient();
  const month = params.get("month") || portalDate().slice(0, 7),
    department = params.get("department") || "";
  const [search, setSearch] = useState(""),
    [status, setStatus] = useState("pending"),
    [selected, setSelected] = useState<ReviewDay | null>(null),
    [reason, setReason] = useState(""),
    [hours, setHours] = useState(""),
    [changeHours, setChangeHours] = useState(false),
    [error, setError] = useState(""),
    [pending, setPending] = useState(false);
  const query = useQuery({
    queryKey: ["review-days", user?.id, month, department],
    queryFn: () => operationsApi.reviews(month, department || undefined),
  });
  const departments = useQuery({
    queryKey: ["review-departments", user?.id],
    queryFn: departmentsApi.getAll,
  });
  const closures = useQuery({
    queryKey: ["closures", user?.id],
    queryFn: operationsApi.closures,
  });
  const actualDepartment = department || query.data?.effectiveDepartmentId;
  const closure =
    closures.data?.find(
      (c) =>
        `${c.year}-${String(c.month).padStart(2, "0")}` === month &&
        !c.departmentId &&
        c.status === "closed",
    ) ||
    closures.data?.find(
      (c) =>
        `${c.year}-${String(c.month).padStart(2, "0")}` === month &&
        c.departmentId === (actualDepartment || null),
    ) ||
    closures.data?.find(
      (c) =>
        `${c.year}-${String(c.month).padStart(2, "0")}` === month &&
        !c.departmentId,
    );
  const focusPerson = params.get("person"),
    focusDate = params.get("date"),
    focusReason = params.get("reason"),
    unassigned = params.get("unassigned") === "1";
  useEffect(() => {
    if (selected && innerWidth < 1000)
      document
        .getElementById("review-day-details")
        ?.scrollIntoView({ behavior: "smooth", block: "start" });
  }, [selected]);
  const rows = (query.data?.days || []).filter(
    (day) =>
      (!focusPerson || day.personId === focusPerson) &&
      (!focusDate || day.date === focusDate) &&
      (!focusReason || day.flags.some((flag) => flag.code === focusReason)) &&
      (!unassigned || !day.departmentId) &&
      (!department || day.departmentId === department) &&
      `${day.personName} ${day.date} ${day.flags.map((f) => f.label).join(" ")}`
        .toLowerCase()
        .includes(search.toLowerCase()) &&
      (status === "all" || status === "reviewed"
        ? status === "all" || day.reviewed
        : day.needsReview && !day.reviewed),
  );
  const updateParams = (key: string, value: string) => {
    if (key === 'month' && (value === month || !/^\d{4}-(0[1-9]|1[0-2])$/.test(value) || value < '1900-01' || value > '2100-12')) return;
    const next = new URLSearchParams(params);
    if (value) next.set(key, value);
    else next.delete(key);
    next.delete("person");
    next.delete("date");
    next.delete("reason");
    next.delete("unassigned");
    setParams(next);
    setSelected(null);
  };
  const refresh = async () => {
    setSelected(null);
    await Promise.all([
      cache.invalidateQueries({ queryKey: ["review-days"] }),
      cache.invalidateQueries({ queryKey: ["closures"] }),
      cache.invalidateQueries({ queryKey: ["attention"] }),
      cache.invalidateQueries({ queryKey: ["dashboard-attendance"] }),
      cache.invalidateQueries({ queryKey: ["report-attendance"] }),
      cache.invalidateQueries({ queryKey: ["previous-attendance"] }),
      cache.invalidateQueries({ queryKey: ["employee-attendance"] }),
    ]);
  };
  const review = async () => {
    if (!selected) return;
    setPending(true);
    setError("");
    try {
      await operationsApi.review({
        personId: selected.personId,
        date: selected.date,
        hash: selected.hash,
        reason: reason.trim(),
        ...(changeHours ? { hours: Number(hours) } : {}),
      });
      await refresh();
    } catch (e) {
      setError(errorText(e));
    } finally {
      setPending(false);
    }
  };
  const close = async () => {
    setPending(true);
    setError("");
    try {
      await operationsApi.close({
        year: Number(month.slice(0, 4)),
        month: Number(month.slice(5, 7)),
        departmentId: actualDepartment || undefined,
      });
      await refresh();
    } catch (e) {
      setError(errorText(e));
    } finally {
      setPending(false);
    }
  };
  return (
    <div className="operations-page" {...contentLayout(rows.length, 'table')}>
      
      <FilterBar title="Фильтры проверки табеля" activeCount={[actualDepartment, status !== 'pending'].filter(Boolean).length} onReset={() => { setSearch(''); setStatus('pending'); updateParams('department', ''); }} search={<SearchExpand aria-label="Поиск спорного дня" placeholder="Сотрудник, дата или замечание" value={search} onValueChange={setSearch} />} trailing={<><span className="page-result-count">{new Date(`${month}-01T12:00:00`).toLocaleDateString('ru-RU', { month: 'long', year: 'numeric' })}</span><TableExportButton
          name={`Проверка-табеля-${month}`}
          disabled={!query.data}
          sheets={[
            {
              name: "Проверка",
              columns: [
                "Сотрудник",
                "Подразделение",
                "Дата",
                "Часы",
                "Замечания",
                "Проверен",
                "Причина",
                "Проверил",
              ],
              rows: rows.map((d) => [
                d.personName,
                d.departmentName,
                d.date,
                d.hours,
                d.flags.map((f) => f.label).join("; "),
                d.reviewed ? "Да" : "Нет",
                d.review?.reason,
                d.review?.by,
              ]),
            },
          ]}
        /></>}>
        <label>
          Месяц
          <input
            type="month"
            min="1900-01"
            max="2100-12"
            value={month}
            onInput={(e) => updateParams("month", e.currentTarget.value)}
            onChange={(e) => updateParams("month", e.currentTarget.value)}
          />
        </label>
        <select
          aria-label="Подразделение проверки"
          value={actualDepartment || ""}
          onChange={(e) => updateParams("department", e.target.value)}
        >
          <option value="">Все подразделения</option>
          {(departments.data || [])
            .filter(
              (d) =>
                !query.data?.effectiveDepartmentId ||
                d.id === query.data.effectiveDepartmentId,
            )
            .map((d) => (
              <option key={d.id} value={d.id}>
                {d.name}
              </option>
            ))}
        </select>
        <select
          aria-label="Статус проверки"
          value={status}
          onChange={(e) => setStatus(e.target.value)}
        >
          <option value="pending">Требуют проверки</option>
          <option value="reviewed">Проверенные</option>
          <option value="all">Все дни с данными</option>
        </select>
        {(focusPerson || focusDate || focusReason || unassigned) && (
          <ActionButton icon={<ActionCalendarDaysIcon size={18} />}
            className="btn btn-light"
            onClick={() => updateParams("person", "")}
          >
            Показать весь месяц
          </ActionButton>
        )}
      </FilterBar>
      <div className="review-results" tabIndex={0} role="region" aria-label="Результаты проверки посещаемости">
      <QueryState variant="table" pending={query.isPending}
        error={query.isError}
        retry={query.refetch}
      />
      {error && (
        <p className="notice" role="alert">
          {error}
        </p>
      )}
      {closure && (
        <ClosureCard
          closure={closure}
          canManage={!!query.data?.canReview}
          refresh={refresh}
        />
      )}
      {query.data && (
        <>
          <div className="review-layout">
            <section className="card">
              <div className="card-head">
                <h3>Дни: {rows.length}</h3>
                {query.data.canReview && closure?.status !== "closed" && (
                  <ActionButton icon={<ActionXIcon size={18} />}
                    className="btn btn-primary"
                    disabled={pending || month >= portalDate().slice(0, 7)}
                    onClick={() => void close()}
                  >
                    Закрыть месяц
                  </ActionButton>
                )}
              </div>
              <div className="table-wrap" tabIndex={0} role="region" aria-label="Список дней с отклонениями">
                <table>
                  <thead>
                    <tr>
                      <th>Сотрудник / дата</th>
                      <th>Замечания</th>
                      <th>Часы</th>
                      <th>Решение</th>
                    </tr>
                  </thead>
                  <tbody>
                    {rows.map((day) => (
                      <tr key={day.personId + day.date}>
                        <td>
                          <button
                            className="document-title"
                            onClick={() => {
                              setSelected(day);
                              setReason(day.review?.reason || "");
                              setHours(
                                day.hours == null
                                  ? ""
                                  : String(Math.round(day.hours * 100) / 100),
                              );
                              setChangeHours(false);
                              setError("");
                            }}
                          >
                            {day.personName}
                          </button>
                          <small>
                            {formatDate(day.date)} · {day.departmentName}
                          </small>
                        </td>
                        <td>
                          {day.flags.map((flag) => flag.label).join("; ") ||
                            "Без замечаний"}
                        </td>
                        <td>
                          {day.hours == null
                            ? "—"
                            : Math.round(day.hours * 100) / 100}
                        </td>
                        <td>
                          {day.reviewed
                            ? "Проверено"
                            : day.status === "in_progress"
                              ? "День продолжается"
                              : "Не проверено"}
                        </td>
                      </tr>
                    ))}
                    {!rows.length && (
                      <tr>
                        <td colSpan={4} className="empty">
                          {query.data.days.length ? 'Дней по выбранным фильтрам нет' : 'За выбранный месяц пока нет данных для проверки'}
                        </td>
                      </tr>
                    )}
                  </tbody>
                </table>
              </div>
            </section>
            {selected && (
              <aside id="review-day-details" className="card operation-detail" tabIndex={0} role="region" aria-label="Детали дня с отклонениями">
                <h3>{selected.personName}</h3>
                <p>
                  {formatDate(selected.date)} · {selected.departmentName}
                </p>
                <ol className="event-timeline">
                  {selected.events.map((event, index) => (
                    <li key={index}>
                      <b>{event.time}</b> ·{" "}
                      {event.direction === "entry"
                        ? "Вход"
                        : event.direction === "exit"
                          ? "Выход"
                          : "Неизвестное направление"}
                      <small>{event.device}</small>
                    </li>
                  ))}
                </ol>
                {!selected.events.length && (
                  <p>Полного журнала проходов нет.</p>
                )}
                {selected.plan && (
                  <p>
                    План:{" "}
                    {selected.plan.isWorking
                      ? `${selected.plan.workStart}–${selected.plan.workEnd}, обед ${selected.plan.lunchStart}–${selected.plan.lunchEnd}, норма ${selected.plan.creditHours} ч`
                      : "Выходной"}
                  </p>
                )}
                {selected.absence && (
                  <p>Подтверждённый период: {selected.absence}</p>
                )}
                <p>
                  Фактическая работа:{" "}
                  {selected.workedMin == null
                    ? "нет полных данных"
                    : Math.round((selected.workedMin / 60) * 100) / 100}{" "}
                  ч · зачтено:{" "}
                  {selected.hours == null
                    ? "не начислено"
                    : Math.round(selected.hours * 100) / 100}
                </p>
                {selected.review && (
                  <p>
                    Проверил: {selected.review.by}
                    <br />
                    {selected.review.reason}
                  </p>
                )}
                {query.data.canReview &&
                  closure?.status !== "closed" &&
                  selected.status !== "in_progress" && (
                    <div className="operation-form">
                      <label>
                        Причина решения
                        <textarea
                          aria-label="Причина проверки"
                          minLength={5}
                          maxLength={2000}
                          value={reason}
                          onChange={(e) => setReason(e.target.value)}
                        />
                      </label>
                      <label className="operation-checkbox">
                        <ToggleSquash
                          checked={changeHours}
                          onChange={(e) => setChangeHours(e.target.checked)}
                        />{" "}
                        Исправить зачётные часы
                      </label>
                      {changeHours && (
                        <label>
                          Часы от 0 до{" "}
                          {selected.plan?.isWorking
                            ? selected.plan.creditHours
                            : 7}
                          <input
                            type="number"
                            min={0}
                            max={
                              selected.plan?.isWorking
                                ? selected.plan.creditHours
                                : 7
                            }
                            step={0.01}
                            value={hours}
                            onChange={(e) => setHours(e.target.value)}
                          />
                        </label>
                      )}
                      <ActionButton icon={<ActionCheckIcon size={18} />}
                        className="btn btn-primary"
                        disabled={
                          pending ||
                          reason.trim().length < 5 ||
                          (changeHours &&
                            (hours === "" ||
                              Number(hours) < 0 ||
                              Number(hours) >
                                (selected.plan?.isWorking
                                  ? selected.plan.creditHours
                                  : 7)))
                        }
                        onClick={() => void review()}
                      >
                        Подтвердить проверку
                      </ActionButton>
                    </div>
                  )}
              </aside>
            )}
          </div>
        </>
      )}
      </div>
    </div>
  );
}
