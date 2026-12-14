interface BrandProps { compact?: boolean }

export function Brand({ compact = false }: BrandProps) {
  return <span className={`portal-logo${compact ? ' portal-logo-compact' : ''}`} role="img" aria-label="AS-CONNECT">
    <img className="brand-mark" src="/brand/as-connect-mark.svg" alt="" width={32} height={32} />
    <span className="brand-wordmark" aria-hidden="true">AS<span className="brand-hyphen">-</span>Connect</span>
  </span>;
}
