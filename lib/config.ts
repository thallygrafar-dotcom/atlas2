export const EVENT_TYPES = [
  'bridge_view',
  'bridge_to_vsl',
  'vsl_view',
  'vsl_to_checkout',
  'checkout',
] as const;

export type FunnelEventType = (typeof EVENT_TYPES)[number];

const TIER_ONE_COUNTRIES = new Set(['US', 'AU', 'CA', 'NZ', 'IE', 'GB']);

export function shouldUseWorldwideDestination(
  country: string,
  enabled: boolean,
) {
  const normalized = country.toUpperCase();
  return (
    enabled &&
    normalized !== 'XX' &&
    /^[A-Z]{2}$/.test(normalized) &&
    !TIER_ONE_COUNTRIES.has(normalized)
  );
}

export function normalizeSlug(value: string, fallback = 'perfil') {
  const normalized = value
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9_-]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 64);
  return normalized || fallback;
}

export function isFunnelEventType(value: string): value is FunnelEventType {
  return EVENT_TYPES.includes(value as FunnelEventType);
}

export function validHttpUrl(value: string) {
  try {
    const url = new URL(value);
    return url.protocol === 'http:' || url.protocol === 'https:';
  } catch {
    return false;
  }
}

export function appendTrackingParams(
  target: string,
  input: { subid: string; clickId?: string },
) {
  const url = new URL(target);
  url.searchParams.set('subid', input.subid);
  if (input.clickId) {
    url.searchParams.set('subid2', input.clickId);
    url.searchParams.set('atlas', input.clickId);
  }
  return url.toString();
}

export function newClickId() {
  return crypto.randomUUID().replaceAll('-', '');
}

export function newVisitorId() {
  return `AT-${crypto.randomUUID().replaceAll('-', '').slice(0, 12).toUpperCase()}`;
}

export function clientIpFromRequest(request: Request) {
  const candidates = [
    request.headers.get('cf-connecting-ip'),
    request.headers.get('true-client-ip'),
    request.headers.get('x-real-ip'),
    request.headers.get('x-client-ip'),
    ...(request.headers.get('x-forwarded-for')?.split(',') ?? []),
  ];

  return (
    candidates
      .map((value) => value?.trim().replace(/^::ffff:/, '') ?? '')
      .find((value) => {
        if (value.includes(':')) return /^[0-9a-f:]+$/i.test(value);
        const parts = value.split('.');
        return (
          parts.length === 4 &&
          parts.every((part) => /^\d{1,3}$/.test(part) && Number(part) <= 255)
        );
      }) ?? ''
  );
}

export async function countryFromRequest(request: Request) {
  const requestWithCf = request as Request & { cf?: { country?: string } };
  const country = [
    requestWithCf.cf?.country,
    request.headers.get('x-hcdn-country'),
    request.headers.get('x-country-code'),
    request.headers.get('x-geo-country'),
    request.headers.get('x-vercel-ip-country'),
    request.headers.get('cf-ipcountry'),
  ]
    .find(Boolean)
    ?.toUpperCase();
  if (country && /^[A-Z]{2}$/.test(country) && country !== 'XX') {
    return country;
  }

  const ip = clientIpFromRequest(request);
  if (!ip) return 'XX';

  try {
    const response = await fetch(
      `https://ipwho.is/${encodeURIComponent(ip)}?fields=success,country_code`,
      {
        cache: 'no-store',
        headers: { 'user-agent': 'ClickAtlas/1.0' },
        signal: AbortSignal.timeout(2000),
      },
    );
    if (!response.ok) return 'XX';

    const data = (await response.json()) as {
      success?: boolean;
      country_code?: string;
    };
    const resolved = String(data.country_code ?? '').toUpperCase();
    return data.success && /^[A-Z]{2}$/.test(resolved) ? resolved : 'XX';
  } catch {
    return 'XX';
  }
}

export function isLikelyBot(request: Request) {
  const userAgent = request.headers.get('user-agent') ?? '';
  return /bot|crawler|spider|preview|facebookexternalhit|headless|curl|wget/i.test(
    userAgent,
  );
}
