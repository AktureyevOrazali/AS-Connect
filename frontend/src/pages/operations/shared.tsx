import { LoadingSkeleton, type SkeletonVariant } from '../../components/LoadingSkeleton';
import { RefreshCw as ActionRefreshCwIcon } from '../../icons';
import { ActionButton } from '../../components/ActionButton';

export function QueryState({
  pending,
  error,
  retry,
  variant,
}: {
  pending: boolean;
  error: boolean;
  retry: () => unknown;
  variant?: SkeletonVariant;
}) {
  return pending ? (
    <LoadingSkeleton variant={variant} />
  ) : error ? (
    <div className="notice" role="alert">
      Данные не загрузились.{" "}
      <ActionButton icon={<ActionRefreshCwIcon size={18} />} className="btn btn-light" onClick={() => void retry()}>
        Повторить
      </ActionButton>
    </div>
  ) : null;
}
