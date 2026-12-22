import type { Document, DocumentType } from "../api/documents";
import type { User } from "../types";

export const documentTypes: Record<DocumentType, string> = {
  LETTER: "Служебные письма",
  ADVANCE: "Авансы",
  LEAVE: "Заявления",
  TRIP: "Командировки",
  HR_CHANGE: "Кадровые приказы",
};
export type DocumentScope = "all" | "mine" | "queue" | "drafts";
export const canManageHrDocuments = (
  user: Pick<User, "permissions"> | null | undefined,
) => user?.permissions?.includes("documents:hr") === true;
export const isDocumentDraft = (doc: Document) =>
  !doc.rejected && ["Создано", "Черновик"].includes(doc.status);
export const isDocumentPending = (doc: Document) =>
  !doc.rejected &&
  ["На подпись автора", "На подпись", "На согласовании", "Подготовка приказа"].includes(doc.status);
export const isDocumentComplete = (doc: Document) =>
  !doc.rejected && ["Подписан", "Завершено"].includes(doc.status);
export const canSignDocument = (doc: Document, userId?: string) =>
  !doc.rejected &&
  (doc.approvalAccess?.canAct ?? (!!userId && doc.approverId === userId)) &&
  ["На подпись автора", "На подпись"].includes(doc.status);
export function inDocumentScope(
  doc: Document,
  scope: DocumentScope,
  user: Pick<User, "id" | "personId"> | null,
) {
  const own =
    !!user &&
    (doc.authorId === user.id ||
      (!!user.personId && doc.personId === user.personId));
  if (scope === "mine") return own;
  if (scope === "queue") {
    if (doc.sourceDocument && doc.status === 'На подпись' && doc.sourceDocument.status === 'На подпись') return false;
    return canSignDocument(doc, user?.id) || (doc.status === 'Подготовка приказа' && !!user && !!doc.approvalSteps?.some((step, _, steps) => step.position === steps.length - 1 && step.state === 'signed' && step.user.role === 'HR' && [step.userId, step.actedById].includes(user.id)));
  }
  if (scope === "drafts")
    return (
      doc.authorId === user?.id &&
      doc.status !== 'Отказано' &&
      (isDocumentDraft(doc) || doc.rejected || doc.status === "Отклонено")
    );
  return true;
}

export function documentAccessDescription(role?: string) {
  if (role === "DIRECTOR")
    return "Все документы компании. Создание кадровых приказов и управление маршрутами согласования.";
  if (role === "HR")
    return "Кадровые документы компании после отправки, ваши черновики и назначенные вам согласования. Создание кадровых приказов.";
  if (["MANAGER", "BRANCH_DIRECTOR"].includes(role || ""))
    return "Ваши документы, документы вашего подразделения и назначенные вам согласования.";
  return "Ваши документы и назначенные вам согласования. Доступ к документам проверяется сервером.";
}

export function legacyDocumentUrl(type: DocumentType, search: string) {
  const params = new URLSearchParams(search);
  params.set("type", type);
  if (!params.has("scope")) params.set("scope", "all");
  return `/service-docs?${params}`;
}
