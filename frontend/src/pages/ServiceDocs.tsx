import { contentLayout } from '../utils/contentLayout';
import { useState } from "react";
import { Link, useSearchParams } from "react-router-dom";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import {
  documentsApi,
  type Document,
  type DocumentType,
} from "../api/documents";
import { useAuthStore } from "../store/auth";
import { ActionButton } from "../components/ActionButton";
import { FilterBar } from "../components/FilterBar";
import { EmptyState } from "../components/EmptyState";
import { Modal } from "../components/Modal";
import { DocumentDetailModal } from "../components/DocumentDetailModal";
import { DocumentRequestModal } from "../components/DocumentRequestModal";
import { HrOrderModal } from "../components/HrOrderModal";
import { TripModal } from "../components/TripModal";
import { TableExportButton } from "../components/TableExportButton";
import { EmployeeName } from "../components/EmployeeDirectory";
import { documentSheets } from "../utils/documentExport";
import { documentTitle } from "../utils/documentSubjects";
import { hrKinds, hrKind, personnelRequestKinds } from "../utils/hrDocuments";
import { letterTemplates } from "../utils/documentTemplates";
import {
  documentTypes,
  canManageHrDocuments,
  canSignDocument,
  inDocumentScope,
  isDocumentDraft,
  isDocumentPending,
  isDocumentComplete,
  type DocumentScope,
} from "../utils/documentRegister";
import { formatDate, formatCurrency } from "../utils/format";
import { Eye, Send, Plus, Search, CalendarDays } from "../icons";
import "../components/DocumentWorkflow.css";

const labels: Record<DocumentType, string> = {
  LETTER: "Служебное письмо",
  ADVANCE: "Аванс",
  LEAVE: "Заявление",
  TRIP: "Командировка",
  HR_CHANGE: "Кадровый приказ",
};
const scopeLabels: Record<DocumentScope, string> = {
  all: "Все доступные",
  mine: "Мои документы",
  queue: "Требуют действий",
  drafts: "Черновики и возвраты",
};
const statusClass = (doc: Document) =>
  doc.rejected || doc.status === "Отклонено"
    ? "status-red"
    : isDocumentComplete(doc)
      ? "status-green"
      : isDocumentPending(doc)
        ? "status-yellow"
        : "status-blue";

export function ServiceDocsPage() {
  const user = useAuthStore((state) => state.user);
  const client = useQueryClient();
  const [params, setParams] = useSearchParams();
  const [search, setSearch] = useState("");
  const [createType, setCreateType] = useState<DocumentType | null>(null);
  const [hirePersonId, setHirePersonId] = useState('');
  const [chooseType, setChooseType] = useState(false);
  const [selectedType, setSelectedType] = useState<DocumentType>("LETTER");
  const manageHr = canManageHrDocuments(user);
  const scopeParam = params.get("scope") || "all";
  const scope: DocumentScope = Object.hasOwn(scopeLabels, scopeParam)
    ? (scopeParam as DocumentScope)
    : "all";
  const typeParam = params.get("type") || "";
  const type: DocumentType | "" = Object.hasOwn(documentTypes, typeParam)
    ? (typeParam as DocumentType)
    : "";
  const status = params.get("status") || "";
  const category = params.get("category") || "";
  const department = params.get("department") || "";
  const hasFilters = Boolean(search || department || category || (status && status !== 'all'));
  const updateParams = (changes: Record<string, string | null>) =>
    setParams((previous) => {
      const next = new URLSearchParams(previous);
      for (const [key, value] of Object.entries(changes)) {
        if (value) next.set(key, value);
        else next.delete(key);
      }
      return next;
    });
  const resetFilters = () => {
    setSearch('');
    updateParams({ status: null, category: null, department: null });
  };
  const query = useQuery({
    queryKey: ["document-register", user?.id],
    queryFn: () => documentsApi.getAll(),
    refetchInterval: 15000,
  });
  const candidates = useQuery({ queryKey: ['hire-candidates', user?.id], queryFn: documentsApi.hireCandidates, enabled: manageHr, refetchInterval: 30000 });
  const all = query.data || [];
  const scoped = all.filter((doc) => inDocumentScope(doc, scope, user));
  const typed = scoped.filter((doc) => !type || doc.type === type);
  const rows = typed.filter(
    (doc) =>
      (!department || doc.departmentId === department) &&
      (!status ||
        status === "all" ||
        (status === "inwork"
          ? !isDocumentComplete(doc) &&
            !doc.rejected &&
            doc.status !== "Отклонено"
          : status === "Черновик"
            ? isDocumentDraft(doc)
            : status === "На согласовании"
              ? isDocumentPending(doc)
              : status === "Подписан"
                ? isDocumentComplete(doc)
                : doc.status === status)) &&
      (!category ||
        (doc.type === "HR_CHANGE"
          ? hrKind(doc) === category
          : doc.type === "LETTER"
            ? doc.data?.template === category
            : doc.data?.kind === category)) &&
      [
        documentTitle(doc),
        doc.person?.name,
        doc.number,
        doc.department?.name,
        labels[doc.type],
      ]
        .join(" ")
        .toLocaleLowerCase("ru")
        .includes(search.toLocaleLowerCase("ru")),
  );
  const detail = all.find((doc) => doc.id === params.get("document"));
  const refresh = () => {
    void client.invalidateQueries({
      predicate: (query) =>
        ["document-register", "documents", "dashboard", "reports", "attention", "notifications", "hire-candidates", "community"].includes(
          String(query.queryKey[0]),
        ),
    });
  };
  const openCreated = (doc: Document) => {
    setCreateType(null);
    client.setQueryData<Document[]>(
      ["document-register", user?.id],
      (previous) => [doc, ...(previous || []).filter((d) => d.id !== doc.id)],
    );
    updateParams({ document: doc.id });
    refresh();
  };
  const startCreate = (kind?: DocumentType) => {
    setHirePersonId('');
    if (!kind) {
      setChooseType(true);
      return;
    }
    if (kind === "HR_CHANGE" && !manageHr) return;
    setCreateType(kind);
  };
  const categories =
    type === "HR_CHANGE"
      ? Object.entries(hrKinds).map(([value, label]) => ({ value, label }))
      : type === "LETTER"
        ? letterTemplates.map((t) => ({ value: t.id, label: t.title }))
        : type === "LEAVE"
          ? Object.entries(personnelRequestKinds).map(
              ([value, label]) => ({ value, label }),
            )
          : [];
  const departments = [
    ...new Map(
      all
        .filter((doc) => doc.department)
        .map((doc) => [doc.departmentId, doc.department.name]),
    ).entries(),
  ];
  return (
    <section className="document-register" aria-label="Все документы" {...contentLayout(rows.length, 'table')}>
      <div className="document-register-toolbar">
        <nav className="document-tabs" aria-label="Виды документов">
          <button
            type="button"
            aria-current={!type ? "page" : undefined}
            onClick={() =>
              updateParams({
                type: null,
                category: null,
                document: null,
                status: null,
              })
            }
          >
            Все виды<span>{scoped.length}</span>
          </button>
          {Object.entries(documentTypes)
            .sort(([a], [b]) =>
              a === "HR_CHANGE" ? -1 : b === "HR_CHANGE" ? 1 : 0,
            )
            .map(([key, label]) => (
              <button
                type="button"
                key={key}
                aria-current={type === key ? "page" : undefined}
                onClick={() =>
                  updateParams({
                    type: key,
                    category: null,
                    document: null,
                    status: null,
                  })
                }
              >
                {key === "HR_CHANGE" ? "Кадровые документы" : label}
                <span>{scoped.filter((doc) => doc.type === key).length}</span>
              </button>
            ))}
        </nav>
        <div className="actions">
          {type === "TRIP" && (
            <Link className="btn btn-light" to="/trip-calendar" title="Календарь поездок" aria-label="Календарь поездок">
              <CalendarDays size={16} />
              Календарь поездок
            </Link>
          )}
          <TableExportButton
            name="Документы"
            disabled={query.isPending || query.isError || !rows.length}
            sheets={documentSheets(rows)}
          />
          {manageHr && (
            <button
              type="button"
              className="btn btn-light"
              title="Создать приказ"
              aria-label="Создать приказ"
              onClick={() => startCreate("HR_CHANGE")}
            >
              <Plus size={16} />
              Создать приказ
            </button>
          )}
          {(!type || type !== "HR_CHANGE" || manageHr) && (
            <ActionButton
              icon={<Plus size={18} />}
              className="btn btn-primary"
              data-tour="new-document"
              onClick={() => startCreate(type || undefined)}
            >
              Новый документ
            </ActionButton>
          )}
        </div>
      </div>
      {manageHr && type === 'HR_CHANGE' && <section className="notice" aria-label="Сотрудники, ожидающие оформления">
        <strong>Ожидают оформления приёма</strong>
        {candidates.isPending ? <p>Загрузка…</p> : candidates.isError ? <p>Не удалось загрузить очередь. <button type="button" className="btn btn-light" onClick={() => void candidates.refetch()}>Повторить</button></p> : candidates.data?.length ? <div className="hire-candidate-list">{candidates.data.map(person => <div className="hire-candidate" key={person.id}><span><strong>{person.name}</strong><small>{person.department?.name || 'Подразделение не указано'}{person.documents[0] ? ` · ${person.documents[0].status}` : ' · требуется приказ о приёме'}</small></span><button type="button" className="btn btn-light" onClick={() => {
          if (person.documents[0]) updateParams({ document: person.documents[0].id });
          else { setHirePersonId(person.id); setCreateType('HR_CHANGE'); }
        }}>{person.documents[0] ? 'Открыть приказ' : 'Оформить приём'}</button></div>)}</div> : <p>Все загруженные сотрудники оформлены. Новые сотрудники появятся здесь после загрузки.</p>}
      </section>}
      <div className="tabs document-scope-tabs" role="group" aria-label="Списки документов">
        {Object.entries(scopeLabels).map(([value, label]) => (
          <button key={value} type="button" className={`tab${scope === value ? ' active' : ''}`} aria-pressed={scope === value}
            onClick={() => { if (scope !== value) updateParams({ scope: value, document: null, status: null }); }}>
            {label}
          </button>
        ))}
      </div>
      <FilterBar
        title="Фильтры документов"
        activeCount={
          [status && status !== "all", category, department].filter(Boolean)
            .length
        }
        onReset={resetFilters}
        search={
          <div className="document-search">
            <Search size={16} />
            <input
              aria-label="Поиск документов"
              placeholder="Тема, сотрудник, номер"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
            />
          </div>
        }
      >
        <select
          aria-label="Статус документа"
          value={status}
          onChange={(e) => updateParams({ status: e.target.value })}
        >
          <option value="">Все статусы</option>
          {[
            "Черновик",
            "На подпись автора",
            "На подпись",
            "На согласовании",
            "Подготовка приказа",
            "Подписан",
            "Отклонено",
            "Отказано",
            "Завершено",
          ].map((value) => (
            <option key={value}>{value}</option>
          ))}
        </select>
        <select
          aria-label="Подразделение документа"
          value={department}
          onChange={(e) => updateParams({ department: e.target.value })}
        >
          <option value="">Все подразделения</option>
          {departments.map(([id, name]) => (
            <option key={id} value={id}>
              {name}
            </option>
          ))}
        </select>
        {categories.length > 0 && (
          <select
            aria-label="Вид документа"
            value={category}
            onChange={(e) => updateParams({ category: e.target.value })}
          >
            <option value="">Все виды</option>
            {categories.map((item) => (
              <option key={item.value} value={item.value}>
                {item.label}
              </option>
            ))}
          </select>
        )}
      </FilterBar>
      {query.isError ? (
        <div className="empty" role="alert">
          Не удалось загрузить документы.{" "}
          <button
            type="button"
            className="link"
            onClick={() => void query.refetch()}
          >
            Повторить
          </button>
        </div>
      ) : query.isPending ? (
        <div className="empty" role="status">
          Загрузка…
        </div>
      ) : !rows.length ? (
        <EmptyState
          title={hasFilters ? 'Документы не найдены' : scope === 'queue' ? 'Нет документов, ожидающих ваших действий' : scope === 'drafts' ? 'Черновиков и возвратов пока нет' : 'Документов пока нет'}
          description={hasFilters ? 'Измените поиск или сбросьте фильтры.' : undefined}
          action={hasFilters ? <button className="btn btn-light" type="button" onClick={resetFilters}>Сбросить фильтры</button> : undefined}
        />
      ) : (
        <div
          className="table-wrap document-register-table"
          tabIndex={0}
          role="region"
          aria-label="Список документов"
        >
          <table>
            <thead>
              <tr>
                <th>Документ</th>
                <th>Сотрудник</th>
                <th>Подписант</th>
                <th>Статус</th>
                <th>Дата</th>
                <th aria-label="Действие" />
              </tr>
            </thead>
            <tbody>
              {rows.map((doc) => (
                <tr key={doc.id}>
                  <td>
                    <button
                      type="button"
                      className="document-title"
                      onClick={() => updateParams({ document: doc.id })}
                    >
                      {documentTitle(doc)}
                    </button>
                    <small>
                      {labels[doc.type]} · № {doc.number || doc.id.slice(0, 6)}
                      {doc.amount ? ` · ${formatCurrency(doc.amount)}` : ""}
                    </small>
                  </td>
                  <td>
                    <EmployeeName
                      personId={doc.personId}
                      name={doc.person?.name}
                    />
                  </td>
                  <td>{doc.approver?.name || "—"}</td>
                  <td>
                    <span className={`status ${statusClass(doc)}`}>
                      {doc.status === "Создано" ? "Черновик" : doc.status}
                    </span>
                  </td>
                  <td>{formatDate(doc.submittedAt || doc.createdAt)}</td>
                  <td>
                    <ActionButton
                      icon={
                        canSignDocument(doc, user?.id) ? (
                          <Send size={18} />
                        ) : (
                          <Eye size={18} />
                        )
                      }
                      className="btn btn-light btn-sm"
                      onClick={() => updateParams({ document: doc.id })}
                    >
                      {canSignDocument(doc, user?.id) ? "Подписать" : "Открыть"}
                    </ActionButton>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      {detail && (
        <DocumentDetailModal
          key={detail.id}
          document={detail}
          isOpen
          onClose={() => updateParams({ document: null })}
          onSaved={refresh}
        />
      )}
      <Modal
        isOpen={chooseType}
        onClose={() => setChooseType(false)}
        title="Новый документ"
      >
        <form
          onSubmit={(e) => {
            e.preventDefault();
            setChooseType(false);
            startCreate(selectedType);
          }}
        >
          <div className="form-group">
            <label htmlFor="new-document-type">Тип документа</label>
            <select
              id="new-document-type"
              value={selectedType}
              onChange={(e) => setSelectedType(e.target.value as DocumentType)}
            >
              {Object.entries(labels)
                .filter(([key]) => key !== "HR_CHANGE" || manageHr)
                .map(([key, label]) => (
                  <option key={key} value={key}>
                    {label}
                  </option>
                ))}
            </select>
          </div>
          <div className="modal-foot">
            <button
              type="button"
              className="btn btn-light"
              onClick={() => setChooseType(false)}
            >
              Отмена
            </button>
            <button type="submit" className="btn btn-primary">
              Продолжить
            </button>
          </div>
        </form>
      </Modal>
      {createType === "HR_CHANGE" && manageHr ? (
        <HrOrderModal
          initialKind="HIRE"
          initialPersonId={hirePersonId}
          onClose={() => setCreateType(null)}
          onSaved={openCreated}
        />
      ) : createType === "TRIP" ? (
        <TripModal
          isOpen
          onClose={() => setCreateType(null)}
          onSaved={openCreated}
        />
      ) : (
        createType && (
          <DocumentRequestModal
            isOpen
            initialType={createType}
            onClose={() => setCreateType(null)}
            onSaved={openCreated}
          />
        )
      )}
    </section>
  );
}
