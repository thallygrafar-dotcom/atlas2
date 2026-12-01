import type { OperationState } from './operations-model';
const brDay = new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Sao_Paulo', year: 'numeric', month: '2-digit', day: '2-digit' });
export function applyReactivationDates(state: OperationState, rows: { id: string; reactivated_at: string }[]) {
  for (const row of rows) {
    const plan = state.plans[row.id];
    const instant = new Date(row.reactivated_at);
    if (plan && !Number.isNaN(instant.getTime())) plan.resumedOn = brDay.format(instant);
  }
}
