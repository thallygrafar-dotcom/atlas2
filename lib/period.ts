export const PERIOD_KEYS = [
  'today',
  'yesterday',
  '7d',
  '30d',
  'custom',
  'all',
] as const;

export type PeriodKey = (typeof PERIOD_KEYS)[number];

export function parsePeriod(value: string | null): PeriodKey {
  return PERIOD_KEYS.includes(value as PeriodKey)
    ? (value as PeriodKey)
    : 'today';
}

function midnightInSaoPaulo(date: Date) {
  const parts = new Intl.DateTimeFormat('en-CA', {
    timeZone: 'America/Sao_Paulo',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).formatToParts(date);
  const values = Object.fromEntries(
    parts.map((part) => [part.type, part.value]),
  );
  return new Date(
    `${values.year}-${values.month}-${values.day}T00:00:00-03:00`,
  );
}

export type CustomPeriod = { from?: string; to?: string };

function validDate(value?: string) {
  return value && /^\d{4}-\d{2}-\d{2}$/.test(value) ? value : null;
}

export function periodRange(period: PeriodKey, custom: CustomPeriod = {}) {
  if (period === 'all') return { start: null, end: null };

  const today = midnightInSaoPaulo(new Date());
  const day = 86_400_000;

  if (period === 'custom') {
    const from = validDate(custom.from);
    const to = validDate(custom.to);
    if (from && to) {
      const start = new Date(`${from}T00:00:00-03:00`);
      const endDay = new Date(`${to}T00:00:00-03:00`);
      if (
        !Number.isNaN(start.getTime()) &&
        !Number.isNaN(endDay.getTime()) &&
        start <= endDay
      ) {
        return {
          start: start.toISOString(),
          end: new Date(endDay.getTime() + day).toISOString(),
        };
      }
    }
    return { start: today.toISOString(), end: null };
  }

  if (period === 'yesterday') {
    return {
      start: new Date(today.getTime() - day).toISOString(),
      end: today.toISOString(),
    };
  }

  const days = period === 'today' ? 1 : Number.parseInt(period, 10);
  return {
    start: new Date(today.getTime() - (days - 1) * day).toISOString(),
    end: null,
  };
}
