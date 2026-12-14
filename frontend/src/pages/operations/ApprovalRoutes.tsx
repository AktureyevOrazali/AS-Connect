import { contentLayout } from '../../utils/contentLayout';
import { Plug as ActionPlugIcon, Save as ActionSaveIcon } from '../../icons';
import { ActionButton } from '../../components/ActionButton';
import { ApprovalDelegations } from '../../components/ApprovalDelegations';
import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { operationsApi } from '../../api/operations';
import { departmentsApi } from '../../api/departments';
import { documentsApi, type DocumentType } from '../../api/documents';
import { useAuthStore } from '../../store/auth';
import { formatCurrency } from '../../utils/format';
import { authRoles } from '../../utils/auth';
import "../../styles/operations.css";
import { QueryState } from './shared';
import { errorText } from './messages';

export function ApprovalRoutesPage() {
  const user = useAuthStore((s) => s.user);
  const canManage = user?.role === "DIRECTOR";
  const query = useQuery({
    queryKey: ["approval-rules", user?.id],
    queryFn: operationsApi.rules,
  });
  const people = useQuery({
    queryKey: ["route-people", user?.id],
    queryFn: documentsApi.approvers,
  });
  const departments = useQuery({
    queryKey: ["route-departments", user?.id],
    queryFn: departmentsApi.getAll,
  });
  const [editingId, setEditingId] = useState<string>();
  const [name, setName] = useState(""),
    [type, setType] = useState<DocumentType>("LETTER"),
    [minAmount, setMinAmount] = useState("0"),
    [departmentId, setDepartmentId] = useState(""),
    [steps, setSteps] = useState(["", "", ""]),
    [stepDays, setStepDays] = useState([3, 3, 3]),
    [error, setError] = useState(""),
    [pending, setPending] = useState(false);
  const labels: Record<DocumentType, string> = {
    LETTER: "Письмо",
    ADVANCE: "Аванс",
    LEAVE: "Заявление",
    TRIP: "Командировка",
    HR_CHANGE: "Кадровое изменение",
  };
  const save = async () => {
    setPending(true);
    setError("");
    try {
      await operationsApi.saveRule({
        id: editingId,
        name: name.trim(),
        documentType: type,
        departmentId: departmentId || undefined,
        minAmount: Number(minAmount),
        approverIds: steps,
        stepDays: stepDays.slice(0, steps.length),
        active: true,
      });
      setEditingId(undefined);
      setName("");
      setSteps(["", "", ""]);
      await query.refetch();
    } catch (e) {
      setError(errorText(e));
    } finally {
      setPending(false);
    }
  };
  const disable = async (id: string) => {
    try {
      await operationsApi.disableRule(id);
      await query.refetch();
    } catch (e) {
      setError(errorText(e));
    }
  };
  return (
    <div className="operations-page" {...contentLayout(query.data?.length || 0, 'cards')}>
      
      <ApprovalDelegations />
      <QueryState
        pending={query.isPending}
        error={query.isError}
        retry={query.refetch}
      />
      {error && (
        <p className="notice" role="alert">
          {error}
        </p>
      )}
      <div className="action-list">
        {query.data?.map((rule) => (
          <section className="card operation-detail" key={rule.id}>
            <div className="page-head">
              <h3>{rule.name}</h3>
              <span
                className={`status ${rule.active ? "status-green" : "status-blue"}`}
              >
                {rule.approverIds.length !== 3 ? "Требует обновления" : rule.active ? "Действует" : "Отключён"}
              </span>
            </div>
            <p>
              {labels[rule.documentType]} · сумма от{" "}
              {formatCurrency(Number(rule.minAmount))} ·{" "}
              {departments.data?.find((d) => d.id === rule.departmentId)
                ?.name || "Все подразделения"}
            </p>
            <ol className="approval-route">
              {rule.approverIds.map((id, index) => (
                <li key={id}>
                  {people.data?.find((p) => p.id === id)?.name ||
                    (id === user?.id ? user.name : "Согласующий " + id)}
                  {rule.stepDays?.[index]
                    ? ` · ${rule.stepDays[index]} календ. дн.`
                    : " · срок не задан"}
                </li>
              ))}
            </ol>
            {canManage && <button className="btn btn-light" onClick={() => {
              setEditingId(rule.id); setName(rule.name); setType(rule.documentType);
              setDepartmentId(rule.departmentId || ''); setMinAmount(String(rule.minAmount));
              setSteps(rule.approverIds.length === 3 ? rule.approverIds : ['', '', '']);
              setStepDays(rule.stepDays?.length === 3 ? rule.stepDays : [3, 3, 3]);
            }}>Редактировать</button>}
            {canManage && rule.active && (
              <ActionButton icon={<ActionPlugIcon size={18} />}
                className="btn btn-light"
                onClick={() => void disable(rule.id)}
              >
                Отключить правило
              </ActionButton>
            )}
          </section>
        ))}
      </div>
      {canManage && (
        <section className="card operation-detail">
          <h3>{editingId ? "Редактирование маршрута" : "Новый маршрут"}</h3><details className="ui-inline-help"><summary>Как применяется маршрут</summary><p>Заявления: руководитель отдела → кадровик или бухгалтер → директор филиала. Приказы: кадровик → директор филиала. Изменения действуют для новых отправок.</p></details>
          <div className="operation-form">
            <label>
              Название
              <input
                maxLength={200}
                value={name}
                onChange={(e) => setName(e.target.value)}
              />
            </label>
            <label>
              Тип документа
              <select
                value={type}
                onChange={(e) => setType(e.target.value as DocumentType)}
              >
                {Object.entries(labels).map(([value, title]) => (
                  <option key={value} value={value}>
                    {title}
                  </option>
                ))}
              </select>
            </label>
            <label>
              Подразделение
              <select
                value={departmentId}
                onChange={(e) => setDepartmentId(e.target.value)}
              >
                <option value="">Выберите отдел</option>
                {departments.data?.map((d) => (
                  <option key={d.id} value={d.id}>
                    {d.name}
                  </option>
                ))}
              </select>
            </label>
            <label>
              Сумма от, ₸
              <input
                type="number"
                min={0}
                step={0.01}
                value={minAmount}
                onChange={(e) => setMinAmount(e.target.value)}
              />
            </label>
            {steps.map((id, index) => (
              <label key={index}>
                {['Руководитель отдела', 'Бухгалтер / кадровик', 'Директор филиала'][index]}
                <select
                  aria-label={`Этап ${index + 1}`}
                  value={id}
                  onChange={(e) =>
                    setSteps(
                      steps.map((value, i) =>
                        i === index ? e.target.value : value,
                      ),
                    )
                  }
                >
                  <option value="">Выберите согласующего</option>
                  {[
                    { id: user!.id, name: user!.name, role: user!.role, managedOrganization: null },
                    ...(people.data || []).filter(person => person.id !== user?.id),
                  ]
                    .filter(
                      (p) =>
                        !steps.some((step, i) => i !== index && step === p.id) &&
                        (index === 0 ? p.role === 'MANAGER' : index === 2 ? p.role === 'BRANCH_DIRECTOR' : ['HR', 'ACCOUNTING'].includes(p.role)),
                    )
                    .map((p) => (
                      <option key={p.id} value={p.id}>
                        {p.name} ·{" "}
                        {p.managedOrganization
                          ? `Директор · ${p.managedOrganization.name}`
                          : authRoles.find((r) => r.value === p.role)?.label || p.role}
                      </option>
                    ))}
                </select>
                <span>Срок этапа, календарных дней</span>
                <input
                  aria-label={`Срок этапа ${index + 1}`}
                  type="number"
                  min={1}
                  max={90}
                  value={stepDays[index]}
                  onChange={(e) =>
                    setStepDays(
                      stepDays.map((value, i) =>
                        i === index ? Number(e.target.value) : value,
                      ),
                    )
                  }
                />
              </label>
            ))}
            <div className="actions">
              <ActionButton icon={<ActionSaveIcon size={18} />}
                className="btn btn-primary"
                disabled={
                  pending || !departmentId ||
                  name.trim().length < 3 ||
                  steps.some((s) => !s) ||
                  stepDays
                    .slice(0, steps.length)
                    .some((d) => !Number.isInteger(d) || d < 1 || d > 90) ||
                  minAmount === "" ||
                  Number(minAmount) < 0
                }
                onClick={() => void save()}
              >
                {editingId ? "Сохранить изменения" : "Создать маршрут"}
              </ActionButton>
            </div>
          </div>
        </section>
      )}
    </div>
  );
}
