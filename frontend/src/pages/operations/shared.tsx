import { RefreshCw as ActionRefreshCwIcon } from '../../icons';
import { ActionButton } from '../../components/ActionButton';

export function QueryState({
  pending,
  error,
  retry,
}: {
  pending: boolean;
  error: boolean;
  retry: () => unknown;
}) {
  return pending ? (
    <div className="empty" role="status">
      Загрузка…
    </div>
  ) : error ? (
    <div className="notice" role="alert">
      Данные не загрузились.{" "}
      <ActionButton icon={<ActionRefreshCwIcon size={18} />} className="btn btn-light" onClick={() => void retry()}>
        Повторить
      </ActionButton>
    </div>
  ) : null;
}
