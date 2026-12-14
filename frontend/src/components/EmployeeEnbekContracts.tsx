import { useId } from 'react';
import type { EnbekContract } from '../types';

const fields = [
  ['establishedPost', 'Должность'],
  ['beginDate', 'Дата начала работы'],
  ['endDate', 'Дата окончания договора'],
  ['workPlace', 'Место работы'],
] as const;

export function EmployeeEnbekContracts({ contracts }: { contracts: EnbekContract[] }) {
  const headingId = useId();
  return <section className="employee-contracts" aria-labelledby={headingId}>
    <h3 id={headingId}>Действующие договоры Enbek.kz ({contracts.length})</h3>
    {contracts.map(({ contractId, organization, data }) => <details key={`${organization?.id ?? ''}:${contractId}`} className="employee-disclosure" open={contracts.length === 1}>
      <summary>Договор{data.contractNumber && ` № ${data.contractNumber}`}{data.contractDate && ` · ${data.contractDate}`}{organization && ` · ${organization.name}`}</summary>
      <dl className="employee-details employee-contract-details">
        {fields.map(([key, label]) => data[key] && <div key={key} className={key === 'establishedPost' || key === 'workPlace' ? 'employee-contract-text' : undefined}>
          <dt>{label}</dt>
          <dd>{data[key]}</dd>
        </div>)}
      </dl>
    </details>)}
  </section>;
}
