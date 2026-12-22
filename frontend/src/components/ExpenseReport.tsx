import { LoadingSkeleton } from './LoadingSkeleton';
import { Check as ActionCheckIcon, RefreshCw as ActionRefreshCwIcon, Send as ActionSendIcon, Trash2 as ActionTrash2Icon, X as ActionXIcon } from '../icons';
import { ActionButton } from './ActionButton';
import { useState } from "react";
import { useQueryClient, type UseQueryResult } from "@tanstack/react-query";
import { isAxiosError } from "axios";
import { planningApi, type Receipt } from "../api/planning";
import { uploadApi } from "../api/upload";
import { formatCurrency, formatDate } from "../utils/format";
import { portalDate } from "../utils/analytics";
import { TableExportButton } from "./TableExportButton";
import { downloadBase64, signWithNCALayer } from "../utils/ncalayer";
const categories: Record<string, string> = {
  TRANSPORT: "Транспорт",
  STAY: "Проживание",
  FOOD: "Питание",
  PURCHASE: "Закупка",
  OTHER: "Другое",
};
const statusLabel = (expense: { state: string; signature?: { simulated?: boolean } | null }) => {
  if (expense.state === "rejected") return "Отклонён";
  if (expense.state !== "accepted") return "На проверке";
  if (expense.signature?.simulated) return "Проведён в учебном режиме";
  return expense.signature ? "Подписан ЭЦП и проведён" : "Проведён ранее";
};
export function ExpenseReport({ documentId, query }: {
  documentId: string;
  query: UseQueryResult<Awaited<ReturnType<typeof planningApi.expenses>>>;
}) {
  const cache = useQueryClient();
  const [amount, setAmount] = useState(""),
    [date, setDate] = useState(portalDate()),
    [category, setCategory] = useState("OTHER"),
    [note, setNote] = useState(""),
    [files, setFiles] = useState<Receipt[]>([]),
    [reason, setReason] = useState<Record<string, string>>({}),
    [error, setError] = useState(""),
    [pending, setPending] = useState(false),
    [requestId, setRequestId] = useState(() => crypto.randomUUID());
  const failure = (e: unknown) =>
    setError(
      isAxiosError(e)
        ? String(e.response?.data?.message || "Действие не выполнено")
        : e instanceof Error ? e.message : "Действие не выполнено",
    );
  const refresh = () =>
    Promise.all(
      [
        "expense-report",
        "advance-ledger",
        "notifications",
        "attention",
        "employee-work",
      ].map((key) => cache.invalidateQueries({ queryKey: [key] })),
    );
  const upload = async (list: FileList | null) => {
    if (!list) return;
    setError("");
    if (files.length + list.length > 5) {
      setError("Можно приложить до пяти чеков");
      return;
    }
    setPending(true);
    try {
      const uploaded: Receipt[] = [];
      for (const file of Array.from(list)) {
        if (!/\.(pdf|jpe?g|png|webp)$/i.test(file.name))
          throw new Error("Чек должен быть изображением или PDF");
        uploaded.push(await uploadApi.upload(file));
      }
      setFiles([...files, ...uploaded]);
      setRequestId(crypto.randomUUID());
    } catch (e) {
      failure(e);
    } finally {
      setPending(false);
    }
  };
  const submit = async () => {
    setPending(true);
    setError("");
    try {
      await planningApi.submitExpense(documentId, {
        requestId,
        amount: Number(amount),
        date,
        category,
        note: note.trim(),
        files,
      });
      setAmount("");
      setNote("");
      setFiles([]);
      setRequestId(crypto.randomUUID());
      await refresh();
    } catch (e) {
      failure(e);
    } finally {
      setPending(false);
    }
  };
  const decide = async (id: string, sign: boolean) => {
    const decision = (reason[id] || "").trim();
    setPending(true);
    setError("");
    try {
      if (sign) {
        const { content, hash, testSigningAvailable } = await planningApi.expenseSigning(id, decision);
        if (testSigningAvailable) {
          await planningApi.testSignExpense(id, { reason: decision, hash });
        } else {
          const cms = await signWithNCALayer(content);
          await planningApi.signExpense(id, { reason: decision, hash, cms });
        }
      } else {
        await planningApi.rejectExpense(id, decision);
      }
      await refresh();
    } catch (e) {
      failure(e);
      if (isAxiosError(e)) await refresh();
    } finally {
      setPending(false);
    }
  };
  const download = async (id: string, format: "cms" | "json") => {
    setError("");
    try {
      const signature = await planningApi.expenseSignature(id);
      downloadBase64(
        format === "cms" ? signature.cms : signature.content,
        `advance-expense-${id}.${format}`,
        format === "cms" ? "application/pkcs7-mime" : "application/json",
      );
    } catch (e) {
      failure(e);
    }
  };
  return (
    <section className="operation-expenses" aria-labelledby="ledger-receipts-title">
      <h4 id="ledger-receipts-title">
        Расходов: {query.data?.items.length ?? "…"}
      </h4>
      {query.isPending && <LoadingSkeleton variant="table" rows={3} label="Загрузка расходов" />}
      {query.isError && (
        <p role="alert">
          Расходы не загрузились.{" "}
          <ActionButton icon={<ActionRefreshCwIcon size={18} />}
            className="btn btn-light"
            onClick={() => void query.refetch()}
          >
            Повторить
          </ActionButton>
        </p>
      )}
      {error && (
        <p className="notice" role="alert">
          {error}
        </p>
      )}
      {query.data && (
        <TableExportButton
          name={`Авансовый отчёт-${documentId}`}
          sheets={[
            {
              name: "Расходы",
              description: `Авансовый отчёт · Документ ${documentId} · Суммы в тенге.`,
              columns: [
                "Дата",
                "Категория",
                "Сумма",
                "Описание",
                "Статус",
                "Подал",
                "Проверил",
                "Решение",
                "Чеки",
              ],
              rows: query.data.items.map((e) => [
                e.date,
                categories[e.category],
                Number(e.amount),
                e.note,
                statusLabel(e),
                e.claimantName,
                e.reviewerName,
                e.reason,
                e.files.map((f) => f.originalName).join("; "),
              ]),
            },
          ]}
        />
      )}
      {query.data?.items.map((e) => (
        <article className="card operation-detail" key={e.id}>
          <div className="page-head">
            <h4>
              {formatCurrency(Number(e.amount))} · {categories[e.category]}
            </h4>
            <span
              className={`status ${e.state === "accepted" ? "status-green" : e.state === "rejected" ? "status-red" : "status-yellow"}`}
            >
              {statusLabel(e)}
            </span>
          </div>
          <p>
            {formatDate(e.date)} · подал: {e.claimantName}
            <br />
            {e.note}
          </p>
          <ul>
            {e.files.map((f) => (
              <li key={f.fileName}>
                <a href={f.path} target="_blank" rel="noreferrer">
                  {f.originalName}
                </a>
              </li>
            ))}
          </ul>
          {e.reason && (
            <p>
              Проверил: {e.reviewerName} ·{" "}
              {e.reviewedAt && new Date(e.reviewedAt).toLocaleString("ru")}
              <br />
              {e.reason}
            </p>
          )}
          {e.signature && (
            <>
              <p>{e.signature.simulated ? "Учебная отметка" : "Подписал ЭЦП"}: {e.signature.signerName} · {new Date(e.signature.verifiedAt).toLocaleString("ru", { timeZone: "Asia/Qyzylorda" })}</p>
              <div className="actions">
                {!e.signature.simulated && <ActionButton className="btn btn-light" onClick={() => void download(e.id, "cms")}>Скачать подпись</ActionButton>}
                <ActionButton className="btn btn-light" onClick={() => void download(e.id, "json")}>{e.signature.simulated ? "Скачать учебный отчёт" : "Скачать подписанный отчёт"}</ActionButton>
              </div>
            </>
          )}
          {query.data?.canReview && e.state === "pending" && (
            <div className="operation-form">
              <label>
                Основание решения
                <textarea
                  aria-label={"Решение по расходу " + e.id}
                  value={reason[e.id] || ""}
                  minLength={5}
                  maxLength={2000}
                  onChange={(v) =>
                    setReason({ ...reason, [e.id]: v.target.value })
                  }
                />
              </label>
              <div className="actions">
                {query.data.canSign && <ActionButton icon={<ActionCheckIcon size={18} />}
                  className="btn btn-primary"
                  disabled={pending || (reason[e.id] || "").trim().length < 5}
                  onClick={() => void decide(e.id, true)}
                >
                  {query.data.testSigningAvailable ? "Подписать и провести (тест)" : "Подписать ЭЦП и провести"}
                </ActionButton>}
                <ActionButton icon={<ActionXIcon size={18} />}
                  className="btn btn-light"
                  disabled={pending || (reason[e.id] || "").trim().length < 5}
                  onClick={() => void decide(e.id, false)}
                >
                  Отклонить расход
                </ActionButton>
              </div>
            </div>
          )}
        </article>
      ))}
      {query.data?.items.length === 0 && <p>Расходы ещё не поданы.</p>}
      {query.data?.canSubmit && (
        <details className="ledger-expense-submit">
          <summary>Подать расход с чеками</summary>
          <div className="operation-form">
          <label>
            Сумма, ₸
            <input
              type="number"
              min={0.01}
              step={0.01}
              value={amount}
              onChange={(e) => {
                setAmount(e.target.value);
                setRequestId(crypto.randomUUID());
              }}
            />
          </label>
          <label>
            Дата расхода
            <input
              type="date"
              max={portalDate()}
              value={date}
              onChange={(e) => {
                setDate(e.target.value);
                setRequestId(crypto.randomUUID());
              }}
            />
          </label>
          <label>
            Категория
            <select
              aria-label="Категория расхода"
              value={category}
              onChange={(e) => {
                setCategory(e.target.value);
                setRequestId(crypto.randomUUID());
              }}
            >
              {Object.entries(categories).map(([key, label]) => (
                <option key={key} value={key}>
                  {label}
                </option>
              ))}
            </select>
          </label>
          <label>
            Описание расхода
            <textarea
              minLength={5}
              maxLength={2000}
              value={note}
              onChange={(e) => {
                setNote(e.target.value);
                setRequestId(crypto.randomUUID());
              }}
            />
          </label>
          <label>
            Чеки: изображения или PDF, до 5 файлов
            <input
              type="file"
              accept=".pdf,.jpg,.jpeg,.png,.webp"
              multiple
              disabled={pending}
              onChange={(e) => {
                void upload(e.target.files);
                e.target.value = "";
              }}
            />
          </label>
          <ul>
            {files.map((f) => (
              <li key={f.fileName}>
                {f.originalName}{" "}
                <ActionButton icon={<ActionTrash2Icon size={18} />}
                  className="btn btn-light"
                  onClick={() => {
                    setFiles(files.filter((x) => x.fileName !== f.fileName));
                    setRequestId(crypto.randomUUID());
                  }}
                >
                  Убрать
                </ActionButton>
              </li>
            ))}
          </ul>
          <ActionButton icon={<ActionSendIcon size={18} />}
            className="btn btn-primary"
            disabled={
              pending ||
              !files.length ||
              Number(amount) <= 0 ||
              !date ||
              note.trim().length < 5
            }
            onClick={() => void submit()}
          >
            Отправить расход на проверку
          </ActionButton>
          </div>
        </details>
      )}
    </section>
  );
}
