import { LoadingSkeleton } from './LoadingSkeleton';
import { useEffect, useRef, useState } from "react";
import { isAxiosError } from "axios";
import { documentsApi, type Document } from "../api/documents";
import { peopleApi } from "../api/people";
import { departmentsApi } from "../api/departments";
import type { Department, Person } from "../types";
import { useAuthStore } from "../store/auth";
import {
  calendarDays,
  hrKinds,
  hrKind,
  hrTitle,
  hrOrderText,
  personnelOrderTexts,
  type HrKind,
} from "../utils/hrDocuments";
import { canManageHrDocuments } from "../utils/documentRegister";
import { Modal } from "./Modal";
import { DocumentPaper } from "./DocumentPaper";
import { ActionButton } from "./ActionButton";
import { Save, X } from "../icons";

export function HrOrderModal({
  document: existing,
  initialKind = "HIRE",
  initialPersonId = "",
  onClose,
  onSaved,
}: {
  document?: Document;
  initialKind?: HrKind;
  initialPersonId?: string;
  onClose: () => void;
  onSaved: (doc: Document) => void;
}) {
  const user = useAuthStore((state) => state.user);
  const [kind, setKind] = useState<HrKind>(
    existing ? hrKind(existing) : initialKind,
  );
  const [people, setPeople] = useState<Person[]>([]);
  const [departments, setDepartments] = useState<Department[]>([]);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [loaded, setLoaded] = useState(false);
  const [previewOpen, setPreviewOpen] = useState(false);
  const [newEmployeeMode, setNewEmployeeMode] = useState(false);
  const [profileLoading, setProfileLoading] = useState(false);
  const clientDraftKey = useRef(crypto.randomUUID());
  const savedId = useRef(existing?.id);
  const savedVersion = useRef(existing?.updatedAt);
  const [form, setForm] = useState<Record<string, string>>(() => ({
    templateVersion: "2",
    language: "both",
    salaryMode: "schedule",
    number: existing?.number || "",
    date:
      existing?.date?.slice(0, 10) ||
      new Date().toLocaleDateString("en-CA", { timeZone: "Asia/Qyzylorda" }),
    ...Object.fromEntries(
      Object.entries(existing?.data || {}).map(([key, value]) => [
        key,
        String(value ?? ""),
      ]),
    ),
    employeeIin:
      typeof existing?.data?.employeeIin === "string" && existing.data.employeeIin
        ? existing.data.employeeIin
        : existing?.person?.iin || "",
    personId: existing?.personId || initialPersonId,
    startDate: existing?.startDate?.slice(0, 10) || "",
    endDate: existing?.endDate?.slice(0, 10) || "",
  }));
  useEffect(() => {
    let active = true;
    Promise.all([peopleApi.getAll(), departmentsApi.getAll()])
      .then(([p, d]) => {
        if (active) {
          setPeople(p);
          setDepartments(d);
          setLoaded(true);
        }
      })
      .catch(() => {
        if (active)
          setError(
            "Не удалось загрузить сотрудников и подразделения. Откройте форму повторно.",
          );
      });
    return () => {
      active = false;
    };
  }, []);
  useEffect(() => {
    if (!form.personId || kind !== "HIRE" || existing || savedId.current) {
      setProfileLoading(false);
      return;
    }
    let active = true;
    setProfileLoading(true);
    documentsApi
      .hireProfile(form.personId)
      .then((profile) => {
        if (active)
          setForm((prev) => ({
            ...prev,
            ...Object.fromEntries(
              [
                "birthDate",
                "phone",
                "email",
                "address",
                "birthPlace",
                "citizenship",
                "marital",
              ].map((key) => [key, profile?.[key] || ""]),
            ),
          }));
      })
      .catch(() => {
        if (active)
          setError(
            "Не удалось загрузить кадровые данные сотрудника. Выберите сотрудника повторно.",
          );
      })
      .finally(() => {
        if (active) setProfileLoading(false);
      });
    return () => {
      active = false;
    };
  }, [form.personId, kind, existing]);
  const selectedPerson =
    people.find((p) => p.id === form.personId) || existing?.person;
  const person = newEmployeeMode
    ? {
        id: "",
        name: form.employeeName || "",
        departmentId: form.departmentId,
        position: form.position,
        portal: false,
        createdAt: "",
        updatedAt: "",
      }
    : selectedPerson
      ? {
          ...selectedPerson,
          departmentId:
            selectedPerson.departmentId ||
            form.departmentId ||
            existing?.departmentId,
        }
      : undefined;
  useEffect(() => {
    if (!initialPersonId || !selectedPerson || existing || savedId.current)
      return;
    setForm((previous) => ({
      ...previous,
      employeeName: previous.employeeName || selectedPerson.name,
      employeeIin: previous.employeeIin || selectedPerson.iin || "",
      position: previous.position || selectedPerson.position || "",
    }));
  }, [initialPersonId, selectedPerson, existing]);
  const selectedIin = selectedPerson?.iin;
  useEffect(() => {
    if (!existing || !selectedIin) return;
    setForm((previous) =>
      previous.employeeIin ? previous : { ...previous, employeeIin: selectedIin },
    );
  }, [existing, selectedIin]);
  const department = departments.find(
    (d) => d.id === (existing?.departmentId || person?.departmentId),
  );
  const values = {
    ...form,
    employeeName: form.employeeName || person?.name || "",
    departmentName: department?.name || existing?.department?.name || "",
    organizationName:
      form.organizationName ||
      department?.organization?.name ||
      existing?.department?.organization?.name ||
      "",
  };
  const text = hrOrderText(kind, values);
  const modern = ["HIRE", "VACATION", "DISMISSAL"].includes(kind);
  const preview = {
    ...existing,
    number: form.number,
    date: form.date,
    signing: undefined,
    type: "HR_CHANGE",
    subject: hrTitle(kind),
    comment: text,
    person,
    department: department || existing?.department,
    startDate: form.startDate,
    endDate: kind === "VACATION" ? form.endDate : undefined,
    data: {
      ...values,
      hrKind: kind,
      ...(modern
        ? {
            textRu: personnelOrderTexts(kind, values).ru,
            textKk: personnelOrderTexts(kind, values).kk,
            titleRu: personnelOrderTexts(kind, values).titleRu,
            titleKk: personnelOrderTexts(kind, values).titleKk,
          }
        : {}),
    },
    author: existing?.author || user,
    createdAt: existing?.createdAt || new Date().toISOString(),
  } as Document;
  const update = (key: string, value: string) =>
    setForm((prev) => ({ ...prev, [key]: value }));
  const field = (
    key: string,
    label: string,
    type = "text",
    required = false,
  ) => (
    <div className="form-group">
      <label htmlFor={`hr-${key}`}>{label}</label>
      <input
        id={`hr-${key}`}
        type={type}
        value={form[key] || ""}
        onChange={(e) => update(key, e.target.value)}
        required={required}
        {...(type === "number"
          ? { min: 0, step: key === "probation" ? 1 : "0.01" }
          : {})}
      />
    </div>
  );
  const save = async (event: React.FormEvent) => {
    event.preventDefault();
    const continueToSignature =
      (event.nativeEvent as SubmitEvent).submitter?.getAttribute(
        "data-action",
      ) === "sign";
    if (!canManageHrDocuments(user)) {
      setError(
        "Создавать и редактировать кадровые приказы могут кадровик и генеральный директор.",
      );
      return;
    }
    if (!person?.departmentId || !form.startDate) {
      setError("Укажите сотрудника, подразделение и дату действия.");
      return;
    }
    if (
      newEmployeeMode &&
      (!form.employeeName?.trim() || !/^\d{12}$/.test(form.employeeIin || ""))
    ) {
      setError("Укажите ФИО и ИИН из 12 цифр.");
      return;
    }
    if (
      kind === "VACATION" &&
      (!form.endDate || form.endDate < form.startDate)
    ) {
      setError("Окончание отпуска должно быть не раньше начала.");
      return;
    }
    setBusy(true);
    setError("");
    try {
      const employeeProfile = Object.fromEntries(
        [
          "birthDate",
          "phone",
          "email",
          "address",
          "birthPlace",
          "citizenship",
          "marital",
        ]
          .filter((key) => !!form[key])
          .map((key) => [key, form[key]]),
      );
      const data = {
        ...existing?.data,
        ...values,
        ...(kind === "HIRE" ? { employeeProfile } : {}),
        hrKind: kind,
        ...(["HIRE", "VACATION", "DISMISSAL"].includes(kind)
          ? {
              textRu: personnelOrderTexts(kind, values).ru,
              textKk: personnelOrderTexts(kind, values).kk,
              titleRu: personnelOrderTexts(kind, values).titleRu,
              titleKk: personnelOrderTexts(kind, values).titleKk,
            }
          : {}),
        ...Object.fromEntries(
          ["oldSalary", "newSalary", "oldBonus", "newBonus"].map((key) => [
            key,
            Number(form[key] || 0),
          ]),
        ),
      };
      const changes = {
        number: form.number.trim(),
        date: form.date,
        subject: hrTitle(kind),
        comment: text,
        startDate: form.startDate,
        endDate: kind === "VACATION" ? form.endDate : null,
        data,
      };
      const saved = savedId.current
        ? await documentsApi.update(savedId.current, {
            ...changes,
            expectedUpdatedAt: savedVersion.current,
          })
        : await documentsApi.create({
            ...changes,
            clientDraftKey: clientDraftKey.current,
            type: "HR_CHANGE",
            personId: person.id,
            departmentId: person.departmentId,
            ...(newEmployeeMode
              ? {
                  newEmployee: {
                    name: form.employeeName.trim(),
                    iin: form.employeeIin,
                    ...employeeProfile,
                  },
                }
              : {}),
          });
      savedId.current = saved.id;
      savedVersion.current = saved.updatedAt;
      setNewEmployeeMode(false);
      setPeople((previous) => [
        saved.person,
        ...previous.filter((p) => p.id !== saved.personId),
      ]);
      setForm((previous) => ({ ...previous, personId: saved.personId }));
      if (continueToSignature) {
        const check = await documentsApi.preflight(saved.id);
        if (!check.ready) {
          setError(check.issues.map((issue) => issue.message).join(" "));
          return;
        }
        onSaved(await documentsApi.submit(saved.id));
      } else onSaved(saved);
    } catch (err) {
      setError(
        isAxiosError(err)
          ? String(
              err.response?.data?.message || "Не удалось сохранить приказ.",
            )
          : "Не удалось сохранить приказ.",
      );
    } finally {
      setBusy(false);
    }
  };
  return (
    <Modal
      isOpen
      onClose={() => {
        if (!busy) onClose();
      }}
      title={existing ? "Редактирование приказа" : "Новый кадровый приказ"}
      className="modal-lg hr-order-dialog"
    >
      <form onSubmit={save}>
        {error && (
          <div role="alert" className="notice">
            {error}
          </div>
        )}
        {existing?.status === "Отклонено" &&
          !!existing.data?.rejectionReason && (
            <p className="notice" role="status">
              На исправление: {String(existing.data.rejectionReason)}
            </p>
          )}
        <div className="hr-editor-layout">
          <section aria-label="Параметры приказа">
            <div className="form-grid">
              {field("number", "Номер приказа")}
              {field("date", "Дата приказа", "date", true)}
            </div>
            <div className="form-grid">
              <div className="form-group">
                <label htmlFor="hr-kind">Вид приказа</label>
                <select
                  id="hr-kind"
                  value={kind}
                  disabled={!!savedId.current}
                  onChange={(e) => {
                    setKind(e.target.value as HrKind);
                    setNewEmployeeMode(false);
                  }}
                >
                  {Object.entries(hrKinds)
                    .filter(
                      ([key]) =>
                        !!existing ||
                        ["HIRE", "VACATION", "DISMISSAL"].includes(key),
                    )
                    .map(([key, label]) => (
                      <option key={key} value={key}>
                        {label}
                      </option>
                    ))}
                </select>
              </div>
              <div className="form-group">
                <label htmlFor="hr-language">Язык документа</label>
                <select
                  id="hr-language"
                  value={form.language}
                  onChange={(e) => update("language", e.target.value)}
                >
                  <option value="both">Русский и қазақша</option>
                  <option value="ru">Русский</option>
                  <option value="kk">Қазақша</option>
                </select>
              </div>
            </div>
            {kind === "HIRE" && !savedId.current && (
              <div className="form-group">
                <label htmlFor="hr-employee-mode">Оформление сотрудника</label>
                <select
                  id="hr-employee-mode"
                  value={newEmployeeMode ? "new" : "existing"}
                  onChange={(e) => {
                    setNewEmployeeMode(e.target.value === "new");
                    setForm((previous) => ({
                      ...previous,
                      personId: "",
                      employeeName: "",
                      employeeIin: "",
                      position: "",
                      birthDate: "",
                      phone: "",
                      email: "",
                      address: "",
                      birthPlace: "",
                      citizenship: "",
                      marital: "",
                    }));
                  }}
                >
                  <option value="existing">
                    Выбрать из системы или загрузки
                  </option>
                  <option value="new">Создать нового сотрудника</option>
                </select>
              </div>
            )}
            {newEmployeeMode ? (
              <>
                {field("employeeName", "ФИО нового сотрудника", "text", true)}
                <div className="form-group">
                  <label htmlFor="hr-department">Подразделение</label>
                  <select
                    id="hr-department"
                    required
                    value={form.departmentId || ""}
                    onChange={(e) => update("departmentId", e.target.value)}
                  >
                    <option value="">Выберите подразделение</option>
                    {departments.map((d) => (
                      <option key={d.id} value={d.id}>
                        {d.organization?.name
                          ? `${d.organization.name} · `
                          : ""}
                        {d.name}
                      </option>
                    ))}
                  </select>
                </div>
                <p className="hr-compact-note">
                  Карточка сохранится вместе с черновиком. Приём завершится
                  после всех подписей.
                </p>
              </>
            ) : (
              <div className="form-group">
                <label htmlFor="hr-person">Сотрудник</label>
                <select
                  id="hr-person"
                  required
                  value={form.personId}
                  disabled={!!savedId.current || !loaded}
                  onChange={(e) => {
                    const p = people.find(
                      (person) => person.id === e.target.value,
                    );
                    setForm((prev) => ({
                      ...prev,
                      personId: e.target.value,
                      employeeName: p?.name || "",
                      employeeIin: p?.iin || "",
                      position: p?.position || "",
                    }));
                  }}
                >
                  <option value="">Выберите сотрудника</option>
                  {people
                    .filter(
                      (p) =>
                        p.status !== "fired" &&
                        (p.departmentId || kind === "HIRE"),
                    )
                    .map((p) => (
                      <option key={p.id} value={p.id}>
                        {p.name}
                        {p.hireRequired ? " · ожидает приёма" : ""}
                      </option>
                    ))}
                </select>
              </div>
            )}
            {kind === "HIRE" && (
              <>
                <div className="form-grid">
                  {field("employeeIin", "ИИН", "text", newEmployeeMode)}
                  {field("birthDate", "Дата рождения", "date")}
                </div>
                <details className="hr-additional-fields">
                  <summary>Личные и контактные данные</summary>
                  {profileLoading && (
                    <LoadingSkeleton rows={3} label="Загрузка кадровых данных" />
                  )}
                  <div className="form-grid">
                    {field("phone", "Телефон", "tel")}
                    {field("email", "Электронная почта", "email")}
                  </div>
                  {field("address", "Адрес проживания")}
                  <div className="form-grid">
                    {field("birthPlace", "Место рождения")}
                    {field("citizenship", "Гражданство")}
                  </div>
                  {field("marital", "Семейное положение")}
                </details>
              </>
            )}
            {kind === "HIRE" &&
              !newEmployeeMode &&
              selectedPerson &&
              !selectedPerson.departmentId &&
              !existing && (
                <div className="form-group">
                  <label htmlFor="hr-assigned-department">
                    Подразделение сотрудника
                  </label>
                  <select
                    id="hr-assigned-department"
                    required
                    disabled={!!savedId.current}
                    value={form.departmentId || ""}
                    onChange={(event) =>
                      update("departmentId", event.target.value)
                    }
                  >
                    <option value="">Выберите подразделение</option>
                    {departments.map((d) => (
                      <option key={d.id} value={d.id}>
                        {d.name}
                      </option>
                    ))}
                  </select>
                </div>
              )}
            <div className="form-grid">
              {field(
                "startDate",
                kind === "VACATION"
                  ? "Начало отпуска"
                  : kind === "DISMISSAL"
                    ? "Дата увольнения"
                    : "Дата приёма",
                "date",
                true,
              )}
              {kind === "VACATION" &&
                field("endDate", "Окончание отпуска", "date", true)}
            </div>
            {kind === "VACATION" && (
              <>
                <div className="form-group">
                  <label htmlFor="hr-leaveKind">Вид отпуска</label>
                  <select
                    id="hr-leaveKind"
                    value={form.leaveKind || "отпуск"}
                    onChange={(e) => update("leaveKind", e.target.value)}
                  >
                    <option value="отпуск">Ежегодный оплачиваемый</option>
                    <option value="без содержания">
                      Без сохранения зарплаты
                    </option>
                  </select>
                </div>
                {calendarDays(form.startDate, form.endDate) > 0 && (
                  <p className="hr-compact-note">
                    {calendarDays(form.startDate, form.endDate)} календарных
                    дней
                  </p>
                )}
                {form.leaveKind !== "без содержания" && (
                  <div className="form-grid">
                    {field("workPeriodStart", "Рабочий период с", "date", true)}
                    {field("workPeriodEnd", "Рабочий период по", "date", true)}
                  </div>
                )}
              </>
            )}
            {["HIRE", "VACATION", "DISMISSAL"].includes(kind) && (
              <div className="form-grid">
                {field("position", "Должность · РУС", "text", true)}
                {form.language !== "ru" &&
                  field("positionKk", "Лауазымы · ҚАЗ", "text", true)}
              </div>
            )}
            {kind === "TRANSFER" && (
              <>
                {field("position", "Должность", "text", true)}
                {field("targetDepartment", "Новое подразделение", "text", true)}
                {field("schedule", "Условия и график работы", "text", true)}
              </>
            )}
            {kind === "HIRE" && (
              <div className="form-group">
                <label htmlFor="hr-salaryMode">Оплата труда</label>
                <select
                  id="hr-salaryMode"
                  value={form.salaryMode}
                  onChange={(e) => update("salaryMode", e.target.value)}
                >
                  <option value="schedule">По штатному расписанию</option>
                  <option value="amount">Указать оклад</option>
                </select>
              </div>
            )}
            {kind === "SALARY" && (
              <div className="form-grid">
                {field("oldSalary", "Прежний оклад, ₸", "number")}
                {field("oldBonus", "Прежний бонус, ₸", "number")}
              </div>
            )}
            {(["TRANSFER", "SALARY"].includes(kind) ||
              (kind === "HIRE" && form.salaryMode === "amount")) &&
              field("newSalary", "Оклад, ₸", "number", true)}
            {kind === "SALARY" && field("newBonus", "Новый бонус, ₸", "number")}
            {["HIRE", "DISMISSAL"].includes(kind) && (
              <div className="form-grid">
                {field("contractNumber", "Номер договора", "text", true)}
                {field("contractDate", "Дата договора", "date", true)}
              </div>
            )}
            {kind === "DISMISSAL" && (
              <>
                {field(
                  "dismissalBasis",
                  "Основание увольнения · РУС",
                  "text",
                  true,
                )}
                {form.language !== "ru" &&
                  field("dismissalBasisKk", "Бұзу негізі · ҚАЗ", "text", true)}
              </>
            )}
            {form.language !== "kk" &&
              field("reason", "Основание приказа · РУС", "text", true)}
            {form.language !== "ru" &&
              field("reasonKk", "Негіздеме · ҚАЗ", "text", true)}
            <details className="hr-additional-fields">
              <summary>Дополнительные реквизиты</summary>
              {field("employeeName", "ФИО в тексте приказа")}
              {field("organizationName", "Организация")}
              {field("city", "Город")}
              {kind === "HIRE" && (
                <>
                  {field("schedule", "Условия и график работы")}
                  {field("probation", "Испытательный срок")}
                </>
              )}
              <div className="form-group">
                <label htmlFor="hr-additional">
                  Дополнительный текст · РУС
                </label>
                <textarea
                  id="hr-additional"
                  value={form.additional || ""}
                  onChange={(e) => update("additional", e.target.value)}
                />
              </div>
              {form.language !== "ru" && (
                <div className="form-group">
                  <label htmlFor="hr-additionalKk">Қосымша мәтін · ҚАЗ</label>
                  <textarea
                    id="hr-additionalKk"
                    value={form.additionalKk || ""}
                    onChange={(e) => update("additionalKk", e.target.value)}
                  />
                </div>
              )}
            </details>
          </section>
          <aside
            className={`hr-preview${previewOpen ? " is-open" : ""}`}
            aria-label="Предпросмотр приказа"
          >
            <button
              type="button"
              className="btn btn-light hr-preview-toggle"
              onClick={() => setPreviewOpen((value) => !value)}
            >
              {previewOpen ? "Скрыть предпросмотр" : "Предпросмотр приказа"}
            </button>
            <div className="hr-preview-content">
              <DocumentPaper document={preview} />
            </div>
          </aside>
        </div>
        <div className="modal-foot">
          <ActionButton
            icon={<X size={18} />}
            type="button"
            className="btn btn-light"
            disabled={busy}
            onClick={onClose}
          >
            Отмена
          </ActionButton>
          <ActionButton
            type="submit"
            formNoValidate
            className="btn btn-light"
            disabled={busy || !loaded || profileLoading}
          >
            Сохранить черновик
          </ActionButton>
          <ActionButton
            icon={<Save size={18} />}
            type="submit"
            data-action="sign"
            className="btn btn-primary"
            disabled={busy || !loaded || profileLoading}
          >
            {busy ? "Сохраняем…" : "Сохранить и подписать"}
          </ActionButton>
        </div>
      </form>
    </Modal>
  );
}
