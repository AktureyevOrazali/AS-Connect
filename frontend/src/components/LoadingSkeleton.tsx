import './LoadingSkeleton.css';

export function LoadingSkeleton({ rows = 6 }: { rows?: number }) {
  return <div className="loading-skeleton" role="status" aria-label="Загрузка данных" aria-busy="true">
    <div className="loading-skeleton-heading" />
    {Array.from({ length: rows }, (_, index) => <div className="loading-skeleton-row" key={index}><span /><span /><span /></div>)}
  </div>;
}
