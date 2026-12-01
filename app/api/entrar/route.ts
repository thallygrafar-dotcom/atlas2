import { NextRequest, NextResponse } from 'next/server';
import { isValidSecret, SESSION_COOKIE, sessionValue } from '@/lib/auth';

export async function POST(request: NextRequest) {
  const siteUrl = new URL(process.env.NEXT_PUBLIC_SITE_URL || request.url);
  const form = await request.formData();
  const secretValue = form.get('secret');
  const secret = typeof secretValue === 'string' ? secretValue : '';

  if (!(await isValidSecret(secret))) {
    return NextResponse.redirect(new URL('/entrar?erro=1', siteUrl), 303);
  }

  const response = NextResponse.redirect(new URL('/painel', siteUrl), 303);
  response.cookies.set(SESSION_COOKIE, await sessionValue(), {
    httpOnly: true,
    secure: siteUrl.protocol === 'https:',
    sameSite: 'strict',
    path: '/',
    maxAge: 60 * 60 * 24 * 30,
  });
  return response;
}
