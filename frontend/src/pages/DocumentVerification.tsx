import { useQuery } from '@tanstack/react-query';
import { useLocation, useParams } from 'react-router-dom';
import { isVerificationTarget } from '../utils/documentVerification';
import { workflowDateTime } from '../utils/documentProgress';
import './DocumentVerification.css';

export function DocumentVerificationPage() {
  const { id = '', legacyHash } = useParams();
  const token = useLocation().hash.slice(1);
  return <main className="verification-page">
    <section aria-labelledby="verification-heading">
      <h1 id="verification-heading">Проверка ЭЦП</h1>
      {legacyHash ? <p role="status">Для проверки по этой ссылке запросите у отправителя новую копию с QR-кодом.</p>
        : isVerificationTarget(id, token) ? <VerificationResult id={id} token={token} />
          : <p role="alert">Некорректная ссылка проверки ЭЦП.</p>}
    </section>
  </main>;
}

type VerifiedSigner = { name: string; verifiedAt: string; status: 'verified' | 'simulated' };

function VerificationResult({ id, token }: { id: string; token: string }) {
  const query = useQuery({
    queryKey: ['document-verification', id, token],
    queryFn: async ({ signal }): Promise<VerifiedSigner[] | null> => {
      const response = await fetch(`/api/document-verification/${id}`, {
        headers: { Authorization: `Bearer ${token}` },
        credentials: 'omit',
        cache: 'no-store',
        signal,
      });
      if (response.status === 404) return null;
      if (!response.ok) throw new Error('Не удалось загрузить сведения о подписях');
      return response.json();
    },
    staleTime: 0,
    gcTime: 0,
    refetchOnWindowFocus: true,
    retry: false,
  });
  if (query.isPending || query.isFetching) return <p role="status">Загружаем сведения о подписях…</p>;
  if (query.isError) {
    return <><p role="alert">Не удалось загрузить сведения о подписях.</p><button type="button" className="btn btn-light" onClick={() => void query.refetch()}>Повторить</button></>;
  }
  if (!query.data?.length) return <p role="status">Подписи по этой ссылке недоступны. Запросите актуальную копию у отправителя.</p>;
  return <>
    {query.data.some(signer => signer.status === 'simulated') && <p role="status"><strong>Тестовый документ.</strong> Записи с пометкой «Имитация подписи» предназначены для проверки маршрута.</p>}
    <ul className="verification-signers">
    {query.data.map((signer, index) => <li key={`${signer.name}-${signer.verifiedAt}-${index}`}>
      <strong>{signer.name}</strong>
      <span>{signer.status === 'simulated' ? 'Тестовая отметка' : 'Проверено'} {workflowDateTime(signer.verifiedAt)}</span>
      <span>{signer.status === 'simulated' ? 'Имитация подписи' : 'ЭЦП проверена'}</span>
    </li>)}
    </ul>
  </>;
}
