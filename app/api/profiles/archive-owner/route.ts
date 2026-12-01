import { NextRequest, NextResponse } from 'next/server';
import { requireAdmin } from '@/lib/api-auth';
import { parseArchiveReason } from '@/lib/archive-reasons';
import { archiveOwnerPages } from '@/db';

export async function POST(request: NextRequest) {
  const unauthorized = await requireAdmin(request);
  if (unauthorized) return unauthorized;
  try {
    const body = await request.json();
    if (typeof body.owner !== 'string' || !body.owner.trim() || !Number.isInteger(body.expectedCount) || body.expectedCount < 1)
      return NextResponse.json({ error: 'Selecione um perfil válido.' }, { status: 400 });
    const count = await archiveOwnerPages(body.owner, body.expectedCount, parseArchiveReason(body));
    return NextResponse.json({ count });
  } catch (error) {
    return NextResponse.json({ error: error instanceof Error ? error.message : 'Não foi possível arquivar o perfil.' }, { status: 400 });
  }
}
