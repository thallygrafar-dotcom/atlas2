import { NextRequest, NextResponse } from 'next/server';
import { requireAdmin } from '@/lib/api-auth';
import { restoreOwnerPages } from '@/db';

export async function POST(request: NextRequest) {
  const unauthorized = await requireAdmin(request);
  if (unauthorized) return unauthorized;
  const origin = request.headers.get('origin');
  if (origin && new URL(origin).host !== request.headers.get('host'))
    return NextResponse.json({ error: 'Origem inválida.' }, { status: 403 });
  try {
    const body = await request.json();
    if (typeof body.owner !== 'string' || !body.owner.trim() || body.owner.length > 160 || !Number.isInteger(body.expectedCount) || body.expectedCount < 1)
      return NextResponse.json({ error: 'Selecione um perfil válido.' }, { status: 400 });
    const count = await restoreOwnerPages(body.owner, body.expectedCount);
    return NextResponse.json({ count });
  } catch (error) {
    return NextResponse.json({ error: error instanceof Error ? error.message : 'Não foi possível reativar o perfil.' }, { status: 400 });
  }
}
