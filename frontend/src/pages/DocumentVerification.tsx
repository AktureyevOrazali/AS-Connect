import { useQuery } from '@tanstack/react-query';
import { LoaderCircle, ShieldAlert, ShieldCheck } from '../icons';
import { useLocation, useParams } from 'react-router-dom';
import { isVerificationTarget } from '../utils/documentVerification';
import './DocumentVerification.css';

const signatureStatus = {
  simulated: 'Имитация подписи',
  confirmed: 'Подпись подтверждена',
  not_confirmed: 'Подлинность не подтверждена',
  unavailable: 'Сервис проверки недоступен',
  missing: 'Недостаточно данных для проверки',
};

type VerifiedSigner = {
  name: string;
  verifiedAt: string;
  status: keyof typeof signatureStatus;
  signedAt?: string;
  recheckedAt?: string;
};

const signingTime = new Intl.DateTimeFormat('ru-RU', {
  timeZone: 'Asia/Qyzylorda',
  dateStyle: 'long',
  timeStyle: 'medium',
});

export function DocumentVerificationPage() {
  const { id = '', legacyHash } = useParams();
  const token = useLocation().hash.slice(1);

  return (
    <main className="verification-page">
      <section className="verification-sheet" aria-labelledby="verification-heading">
        <h1 id="verification-heading">Проверка электронной подписи</h1>
        {legacyHash ? (
          <Notice title="Ссылка устарела" detail="Запросите у отправителя копию с актуальным QR-кодом." />
        ) : isVerificationTarget(id, token) ? (
          <VerificationResult id={id} token={token} />
        ) : (
          <Notice title="Некорректная ссылка" detail="Отсканируйте QR-код на документе ещё раз." />
        )}
      </section>
    </main>
  );
}

async function checkSigners(id: string, token: string, signal: AbortSignal): Promise<VerifiedSigner[] | null> {
  const response = await fetch(`/api/document-verification/${id}/recheck`, {
    method: 'POST',
    headers: { Authorization: `Bearer ${token}` },
    credentials: 'omit',
    cache: 'no-store',
    signal,
  });
  if (response.status === 404) return null;
  if (!response.ok) throw new Error('Не удалось проверить ЭЦП');
  return response.json();
}

function Notice({ title, detail, tone = 'neutral' }: {
  title: string;
  detail: string;
  tone?: 'neutral' | 'loading' | 'success';
}) {
  const Icon = tone === 'loading' ? LoaderCircle : tone === 'success' ? ShieldCheck : ShieldAlert;
  return (
    <div className={`verification-notice verification-notice--${tone}`} role="status">
      <Icon className="verification-notice-icon" aria-hidden="true" />
      <div>
        <h2>{title}</h2>
        <p>{detail}</p>
      </div>
    </div>
  );
}

function VerificationResult({ id, token }: { id: string; token: string }) {
  const check = useQuery({
    queryKey: ['document-verification', id, token],
    queryFn: ({ signal }) => checkSigners(id, token, signal),
    gcTime: 0,
    networkMode: 'always',
    retry: false,
    refetchOnReconnect: false,
    refetchOnWindowFocus: false,
  });

  if (check.isPending) {
    return <Notice tone="loading" title="Проверяем подписи" detail="Сверяем подписи и сертификаты электронного оригинала. Это может занять несколько секунд." />;
  }
  if (check.isError) {
    return <Notice title="Проверка недоступна" detail="Обновите страницу немного позже." />;
  }
  if (!check.data?.length) {
    return <Notice title="Подписи недоступны" detail="Запросите у отправителя копию с актуальным QR-кодом." />;
  }

  const signers = check.data;
  const confirmed = signers.every(signer => signer.status === 'confirmed');
  const simulated = signers.every(signer => signer.status === 'simulated');
  const unavailable = signers.every(signer => signer.status === 'unavailable');
  const checkedAt = signers.reduce<string | undefined>(
    (latest, signer) => signer.recheckedAt && (!latest || Date.parse(signer.recheckedAt) > Date.parse(latest))
      ? signer.recheckedAt : latest,
    undefined,
  );

  return (
    <>
      {confirmed ? (
        <Notice tone="success" title={signers.length === 1 ? 'Подпись подтверждена' : 'Подписи подтверждены'} detail="Проверен электронный оригинал документа." />
      ) : simulated ? (
        <Notice title="Тестовый документ" detail="В документе есть только учебные отметки о подписи." />
      ) : unavailable ? (
        <Notice title="Сервис проверки недоступен" detail="Ниже приведены данные из портала. Обновите страницу немного позже." />
      ) : (
        <Notice title="Есть неподтверждённые подписи" detail="Результат указан рядом с именем каждого подписанта." />
      )}
      <ol className="verification-signers" role="list">
        {signers.map((signer, index) => (
          <li key={`${signer.name}-${signer.verifiedAt}-${index}`}>
            <dl className="verification-details">
              <div>
                <dt>Подписант</dt>
                <dd className="verification-name">{signer.name}</dd>
              </div>
              <div>
                <dt>{signer.signedAt ? 'Подтверждённое время подписания' : signer.status === 'simulated' ? 'Время учебной отметки' : 'Время регистрации в портале'}</dt>
                <dd><time dateTime={signer.signedAt ?? signer.verifiedAt}>{signingTime.format(new Date(signer.signedAt ?? signer.verifiedAt))}</time></dd>
                {!signer.signedAt && signer.status !== 'simulated' && <dd className="verification-note">Время подписания по доверенной метке не подтверждено.</dd>}
              </div>
              {!confirmed && !simulated && !unavailable && (
                <div>
                  <dt>Результат проверки</dt>
                  <dd>{signatureStatus[signer.status]}</dd>
                </div>
              )}
            </dl>
          </li>
        ))}
      </ol>
      <footer className="verification-footer">
        <p>Время указано по Казахстану (UTC+5).</p>
        {checkedAt && <p>Проверено <time dateTime={checkedAt}>{signingTime.format(new Date(checkedAt))}</time>.</p>}
      </footer>
    </>
  );
}
