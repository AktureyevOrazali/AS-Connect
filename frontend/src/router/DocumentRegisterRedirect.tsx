import { Navigate, useLocation } from "react-router-dom";
import type { DocumentType } from "../api/documents";
import { legacyDocumentUrl } from "../utils/documentRegister";

export function DocumentRegisterRedirect({ type }: { type: DocumentType }) {
  const { search } = useLocation();
  return <Navigate to={legacyDocumentUrl(type, search)} replace />;
}
