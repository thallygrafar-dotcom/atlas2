export type UsdBrlQuote = {
  rate: number;
  source: string;
  date: string | null;
  stale: boolean;
};

type RateCache = UsdBrlQuote & {
  expiresAt: number;
};

type FrankfurterResponse = {
  rate?: number;
  date?: string;
};

type ExchangeRateResponse = {
  result?: string;
  rates?: Record<string, number>;
  time_last_update_utc?: string;
};

const RATE_CACHE_MS = 15 * 60 * 1000;

const exchangeRateState = globalThis as typeof globalThis & {
  clickAtlasUsdBrl?: RateCache;
};

function validRate(value: unknown) {
  const rate = Number(value);
  return Number.isFinite(rate) && rate >= 3 && rate <= 8 ? rate : null;
}

async function fetchJson(url: string) {
  const response = await fetch(url, {
    cache: 'no-store',
    headers: { 'user-agent': 'ClickAtlas/2.0' },
    signal: AbortSignal.timeout(5000),
  });

  if (!response.ok)
    throw new Error(`Cotação indisponível (${response.status})`);
  return response.json() as Promise<unknown>;
}

async function fetchFrankfurter(
  url: string,
  source: string,
): Promise<UsdBrlQuote> {
  const data = (await fetchJson(url)) as FrankfurterResponse;
  const rate = validRate(data.rate);
  if (!rate) throw new Error('Cotação inválida');

  return { rate, source, date: data.date ?? null, stale: false };
}

async function fetchExchangeRateApi(): Promise<UsdBrlQuote> {
  const data = (await fetchJson(
    'https://open.er-api.com/v6/latest/USD',
  )) as ExchangeRateResponse;
  const rate = validRate(data.rates?.BRL);
  if (data.result !== 'success' || !rate) throw new Error('Cotação inválida');

  const parsedDate = data.time_last_update_utc
    ? new Date(data.time_last_update_utc)
    : null;

  return {
    rate,
    source: 'ExchangeRate-API',
    date:
      parsedDate && !Number.isNaN(parsedDate.getTime())
        ? parsedDate.toISOString().slice(0, 10)
        : null,
    stale: false,
  };
}

export async function getUsdBrlQuote(): Promise<UsdBrlQuote> {
  const cached = exchangeRateState.clickAtlasUsdBrl;
  if (cached && cached.expiresAt > Date.now()) return cached;

  const providers: Array<() => Promise<UsdBrlQuote>> = [
    () =>
      fetchFrankfurter(
        'https://api.frankfurter.dev/v2/rate/usd/brl',
        'Frankfurter',
      ),
    () =>
      fetchFrankfurter(
        'https://api.frankfurter.dev/v2/providers/bcb/rate/usd/brl',
        'Banco Central do Brasil',
      ),
    fetchExchangeRateApi,
  ];

  for (const provider of providers) {
    try {
      const quote = await provider();
      exchangeRateState.clickAtlasUsdBrl = {
        ...quote,
        expiresAt: Date.now() + RATE_CACHE_MS,
      };
      return quote;
    } catch {
      // Tenta a próxima fonte sem interromper o painel.
    }
  }

  if (cached) return { ...cached, stale: true };
  return { rate: 0, source: 'Indisponível', date: null, stale: true };
}
