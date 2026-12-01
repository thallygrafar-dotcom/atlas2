import type { NextRequest } from 'next/server';

export async function readHwPostback(request: NextRequest) {
  const data = new Map<string, string>();
  for (const [key, value] of request.nextUrl.searchParams) {
    data.set(key.toLowerCase(), value.trim());
  }

  if (request.method === 'POST') {
    const contentType = request.headers.get('content-type') || '';
    if (contentType.includes('application/json')) {
      const json = (await request.json()) as Record<string, unknown>;
      for (const [key, value] of Object.entries(json)) {
        if (
          typeof value === 'string' ||
          typeof value === 'number' ||
          typeof value === 'boolean'
        ) {
          data.set(key.toLowerCase(), String(value).trim());
        }
      }
    } else {
      const form = await request.formData();
      for (const [key, value] of form.entries()) {
        if (typeof value === 'string') {
          data.set(key.toLowerCase(), value.trim());
        }
      }
    }
  }

  return data;
}

export function hwValue(data: Map<string, string>, ...keys: string[]) {
  for (const key of keys) {
    const value = data.get(key.toLowerCase());
    if (value) return value;
  }
  return '';
}

const COUNTRY_NAMES: Record<string, string> = {
  'united states': 'US',
  usa: 'US',
  'estados unidos': 'US',
  australia: 'AU',
  austrália: 'AU',
  canada: 'CA',
  canadá: 'CA',
  'new zealand': 'NZ',
  'nova zelândia': 'NZ',
  ireland: 'IE',
  irlanda: 'IE',
  'united kingdom': 'GB',
  uk: 'GB',
  'reino unido': 'GB',
  brazil: 'BR',
  brasil: 'BR',
};

export function normalizeHwCountry(value: string) {
  const normalized = value.trim();
  if (/^[a-z]{2}$/i.test(normalized)) return normalized.toUpperCase();
  return COUNTRY_NAMES[normalized.toLocaleLowerCase('pt-BR')] || 'XX';
}

export function hwDate(value: string) {
  if (!value) return new Date().toISOString();
  const parsed = new Date(value);
  return Number.isNaN(parsed.getTime())
    ? new Date().toISOString()
    : parsed.toISOString();
}

export function hwAmount(value: string) {
  const normalized = value.trim();
  if (!normalized) return 0;
  const decimal =
    normalized.includes(',') && !normalized.includes('.')
      ? normalized.replace(',', '.')
      : normalized.replaceAll(',', '');
  return Number.parseFloat(decimal) || 0;
}

export async function hwFingerprint(
  kind: 'checkout' | 'sale',
  data: Map<string, string>,
) {
  const serialized = Array.from(data.entries())
    .sort(([first], [second]) => first.localeCompare(second))
    .map(([key, value]) => `${key}=${value}`)
    .join('&');
  const digest = await crypto.subtle.digest(
    'SHA-256',
    new TextEncoder().encode(`${kind}:${serialized}`),
  );
  return Array.from(new Uint8Array(digest), (byte) =>
    byte.toString(16).padStart(2, '0'),
  ).join('');
}
