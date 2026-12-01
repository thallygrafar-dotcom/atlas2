import {
  cacheIpIntelligence,
  getCachedIpIntelligence,
  type AccessConnectionType,
} from '@/db';
import {
  clientIpFromRequest,
  countryFromRequest,
  isLikelyBot,
} from '@/lib/config';

export type AccessIntelligence = {
  country: string;
  connectionType: AccessConnectionType;
};

const CACHE_MAX_AGE = 30 * 24 * 60 * 60 * 1000;

async function ipHash(ip: string) {
  const secret = process.env.ADMIN_SECRET || 'clickatlas';
  const value = new TextEncoder().encode(`${secret}:${ip}`);
  const digest = await crypto.subtle.digest('SHA-256', value);
  return Array.from(new Uint8Array(digest), (byte) =>
    byte.toString(16).padStart(2, '0'),
  ).join('');
}

function validCountry(value: unknown) {
  const country = String(value || '')
    .trim()
    .toUpperCase();
  return /^[A-Z]{2}$/.test(country) ? country : 'XX';
}

export async function accessIntelligenceFromRequest(
  request: Request,
  countryHint = '',
): Promise<AccessIntelligence> {
  if (isLikelyBot(request)) {
    return {
      country:
        validCountry(countryHint) !== 'XX'
          ? validCountry(countryHint)
          : await countryFromRequest(request),
      connectionType: 'bot',
    };
  }

  const ip = clientIpFromRequest(request);
  if (!ip) {
    return {
      country:
        validCountry(countryHint) !== 'XX'
          ? validCountry(countryHint)
          : await countryFromRequest(request),
      connectionType: 'unknown',
    };
  }

  const hash = await ipHash(ip);
  const cached = await getCachedIpIntelligence(hash);
  if (
    cached &&
    Date.now() - new Date(cached.checkedAt).getTime() < CACHE_MAX_AGE
  ) {
    return {
      country:
        cached.country !== 'XX' ? cached.country : validCountry(countryHint),
      connectionType: cached.connectionType,
    };
  }

  try {
    const response = await fetch(
      `https://hackmyip.com/api/lookup?ip=${encodeURIComponent(ip)}`,
      {
        cache: 'no-store',
        headers: { 'user-agent': 'ClickAtlas/1.0' },
        signal: AbortSignal.timeout(2200),
      },
    );
    if (!response.ok) throw new Error(`IP intelligence ${response.status}`);
    const payload = (await response.json()) as {
      success?: boolean;
      data?: {
        location?: { country?: string };
        privacy?: { hosting?: boolean; proxy?: boolean };
      };
    };
    if (!payload.success || !payload.data) {
      throw new Error('IP intelligence unavailable');
    }
    const connectionType: AccessConnectionType = payload.data.privacy?.proxy
      ? 'vpn_proxy'
      : payload.data.privacy?.hosting
        ? 'datacenter'
        : 'normal';
    const resolvedCountry = validCountry(payload.data.location?.country);
    const result = {
      country:
        resolvedCountry !== 'XX' ? resolvedCountry : validCountry(countryHint),
      connectionType,
    };
    await cacheIpIntelligence({
      ipHash: hash,
      country: result.country,
      connectionType,
    });
    return result;
  } catch {
    return {
      country:
        validCountry(countryHint) !== 'XX'
          ? validCountry(countryHint)
          : await countryFromRequest(request),
      connectionType: 'unknown',
    };
  }
}
