import type { TimesheetSummaryNode } from '../types';

export function sumTimesheet(children: TimesheetSummaryNode[], name = 'Итого по выборке'): TimesheetSummaryNode {
  const days: TimesheetSummaryNode['days'] = {};
  for (const child of children) for (const [date, info] of Object.entries(child.days)) {
    if (!days[date]) days[date] = { ...info, hours: 0, actualHours: 0 };
    days[date].hours += info.hours;
    days[date].actualHours += info.actualHours;
  }
  return { id: 'total', name, type: 'organization', children, days,
    totalDays: children.reduce((sum, c) => sum + c.totalDays, 0),
    totalHours: children.reduce((sum, c) => sum + c.totalHours, 0),
    normHours: children.reduce((sum, c) => sum + c.normHours, 0) };
}

/** Prune employee rows and recompute every group so filters and totals agree. */
export function filterTimesheet(nodes: TimesheetSummaryNode[], search = '', personId = ''): TimesheetSummaryNode[] {
  const term = search.trim().toLocaleLowerCase('ru');
  return nodes.flatMap(node => {
    if (node.type === 'person') return (!personId || node.id === personId) && (!term || node.name.toLocaleLowerCase('ru').includes(term)) ? [node] : [];
    const children = filterTimesheet(node.children, node.name.toLocaleLowerCase('ru').includes(term) ? '' : term, personId);
    if (!children.length) return [];
    return [{ ...node, ...sumTimesheet(children, node.name), id: node.id, type: node.type }];
  });
}
