import { LoadingSkeleton } from './LoadingSkeleton';
import { documentTitle } from '../utils/documentSubjects';
import { Link } from "react-router-dom";
import { useId, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { operationsApi } from "../api/operations";
import { useAuthStore } from "../store/auth";
import { formatCurrency, formatDate } from "../utils/format";
export function EmployeeWorkProfile({
  personId,
  onNavigate,
}: {
  personId: string;
  onNavigate: () => void;
}) {
  const userId = useAuthStore((s) => s.user?.id);
  const [active, setActive] = useState<string | null>(null);
  const panelId = useId();
  const query = useQuery({
    queryKey: ["employee-work", userId, personId],
    queryFn: () => operationsApi.employee(personId),
  });
  if (query.isPending) return <LoadingSkeleton rows={3} label="Загрузка документов и задач" />;
  if (query.isError) return <p className="employee-work-message" role="alert">Не удалось загрузить рабочее досье.</p>;
  const data = query.data!;
  return (
    <section className="employee-work-profile">
      <div className="employee-work-switches" role="group" aria-label="Документы и задачи сотрудника">
        {[
          { key: 'documents', label: 'Документы', count: data.documents.length },
          { key: 'vacations', label: 'Отпуска', count: data.vacations.length },
          { key: 'advances', label: 'Авансы', count: data.advances.length },
          { key: 'tasks', label: 'Задачи', count: data.tasks.length },
        ].map(item => <button key={item.key} type="button" aria-expanded={active === item.key} aria-controls={panelId} onClick={() => setActive(active === item.key ? null : item.key)}><span>{item.label}</span><strong>{item.count}</strong></button>)}
      </div>
      <div id={panelId} className="employee-work-panel" hidden={!active}>
      {active === 'documents' && <>
        {data.documents.map((doc) => (
          <p key={doc.id}>
            <Link
              onClick={onNavigate}
              to={`/service-docs?scope=all&document=${doc.id}`}
            >
              {documentTitle(doc)}
            </Link>{" "}
            · {doc.status}
          </p>
        ))}
        {!data.documents.length && <p>Доступных документов нет</p>}
      </>}
      {active === 'vacations' && <>
        {data.vacations.map((v) => (
          <p key={v.id}>
            {formatDate(v.startDate)} — {formatDate(v.endDate)} · {v.status}
          </p>
        ))}
        {!data.vacations.length && <p>Отпусков нет</p>}
      </>}
      {active === 'advances' && <>
        {data.advances.map((a) => (
          <p key={a.document.id}>
            <Link
              onClick={onNavigate}
              to={`/advance-ledger?document=${a.document.id}`}
            >
              {documentTitle(a.document)}
            </Link>
            <br />
            Выдано: {formatCurrency(a.issued)} · остаток:{" "}
            {formatCurrency(a.balance)}
          </p>
        ))}
        {!data.advances.length && <p>Доступных авансов нет</p>}
      </>}
      {active === 'tasks' && <>
        {data.tasks.map((t) => (
          <p key={t.id}>
            <Link onClick={onNavigate} to={`/tasks?task=${t.id}`}>
              {t.title}
            </Link>{" "}
            · {t.status}
            {t.dueDate && ` · ${formatDate(t.dueDate)}`}
          </p>
        ))}
        {!data.tasks.length && <p>Назначенных задач нет</p>}
      </>}
      </div>
    </section>
  );
}
