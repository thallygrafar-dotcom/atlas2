export const SESSION_COOKIE = 'click_tracker_session';

async function sha256(value: string) {
  const bytes = new TextEncoder().encode(value);
  const digest = await crypto.subtle.digest('SHA-256', bytes);
  return Array.from(new Uint8Array(digest), (byte) =>
    byte.toString(16).padStart(2, '0'),
  ).join('');
}

export async function sessionValue() {
  const secret = process.env.ADMIN_SECRET;
  if (!secret) return '';
  return sha256(secret);
}

export async function isValidSecret(candidate: string) {
  const secret = process.env.ADMIN_SECRET;
  if (!secret || !candidate) return false;
  const [actual, expected] = await Promise.all([
    sha256(candidate),
    sha256(secret),
  ]);

  if (actual.length !== expected.length) return false;
  let difference = 0;
  for (let index = 0; index < actual.length; index += 1) {
    difference |= actual.charCodeAt(index) ^ expected.charCodeAt(index);
  }
  return difference === 0;
}

export async function isValidSession(value?: string) {
  if (!value) return false;
  return value === (await sessionValue());
}
