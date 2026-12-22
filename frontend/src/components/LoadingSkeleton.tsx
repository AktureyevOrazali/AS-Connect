import './LoadingSkeleton.css';

export type SkeletonVariant = 'table' | 'list' | 'cards' | 'calendar' | 'form' | 'chat';
type SkeletonProps = { rows?: number; variant?: SkeletonVariant; label?: string; toolbar?: boolean };

export function LoadingSkeleton({ rows = 5, variant = 'list', label = 'Загрузка данных', toolbar = false }: SkeletonProps) {
  const items = variant === 'calendar' ? rows * 7 : rows;
  return <div className="loading-skeleton" data-variant={variant} role="status" aria-label={label}>
    {toolbar && <div className="loading-skeleton-toolbar" aria-hidden="true"><span /><span /><span /></div>}
    <div className="loading-skeleton-body" aria-hidden="true">
      {Array.from({ length: items }, (_, index) => <div className="loading-skeleton-row" key={index}>
        <span /><span />{variant === 'table' && <span />}
      </div>)}
    </div>
  </div>;
}

export function TableSkeleton({ columns, rows = 5, label = 'Загрузка данных' }: Pick<SkeletonProps, 'rows' | 'label'> & { columns: number }) {
  return <>
    {Array.from({ length: rows }, (_, row) => <tr key={row} className="loading-table-row" aria-hidden={row > 0 || undefined}>
      {Array.from({ length: columns }, (_, column) => <td key={column}>
        {row === 0 && column === 0 && <span role="status" aria-label={label} />}
        <span className="loading-table-cell" aria-hidden="true" />
      </td>)}
    </tr>)}
  </>;
}
