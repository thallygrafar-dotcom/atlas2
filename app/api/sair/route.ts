import { NextRequest, NextResponse } from 'next/server';
import { SESSION_COOKIE } from '@/lib/auth';

export async function POST(request: NextRequest) {
  const siteUrl = new URL(process.env.NEXT_PUBLIC_SITE_URL || request.url);
  const response = NextResponse.redirect(new URL('/entrar', siteUrl), 303);
  response.cookies.set(SESSION_COOKIE, '', {
    httpOnly: true,
    sameSite: 'strict',
    path: '/',
    maxAge: 0,
  });
  return response;
}
