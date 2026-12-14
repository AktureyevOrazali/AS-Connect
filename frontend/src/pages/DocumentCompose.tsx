import { useNavigate, useSearchParams } from 'react-router-dom';
import { useEffect, useRef } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { DocumentRequestModal } from '../components/DocumentRequestModal';
import type { DocumentType } from '../api/documents';

export function DocumentComposePage() {
  const navigate = useNavigate();
  const [params] = useSearchParams();
  const cache = useQueryClient();
  const active = useRef(false);
  const savedDocumentId = useRef<string | null>(null);
  useEffect(() => {
    active.current = true;
    return () => { active.current = false; };
  }, []);
  const type = params.get('type');
  const documentType: DocumentType | undefined = type === 'LETTER' || type === 'ADVANCE' || type === 'LEAVE' ? type : undefined;
  const close = () => {
    // A completed request may call this after the user has left the form.
    // The URL check also covers a route change still waiting to commit.
    if (!active.current || window.location.pathname !== '/documents/new') return;
    navigate(`/service-docs?scope=mine${savedDocumentId.current ? `&document=${encodeURIComponent(savedDocumentId.current)}` : ''}${documentType ? `&type=${documentType}` : ''}`);
  };
  return <DocumentRequestModal isOpen initialType={documentType} onClose={close} onSaved={document => { savedDocumentId.current = document.id; void cache.invalidateQueries({ predicate: query => ['document-register', 'documents', 'dashboard', 'reports'].includes(String(query.queryKey[0])) }); }} />;
}
