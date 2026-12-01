import { type NextRequest, NextResponse } from 'next/server';
import { isValidSession, SESSION_COOKIE } from '@/lib/auth';

export async function requireAdmin(request: NextRequest) {
  const valid = await isValidSession(
    request.cookies.get(SESSION_COOKIE)?.value,
  );
  return valid
    ? null
    : NextResponse.json({ error: 'Não autorizado.' }, { status: 401 });
}
