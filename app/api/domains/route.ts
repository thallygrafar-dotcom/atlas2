import { NextRequest, NextResponse } from 'next/server';
import { createLinkDomain, listLinkDomains } from '@/db';
import { requireAdmin } from '@/lib/api-auth';
import { normalizeLinkHostname } from '@/lib/link-domain';

export async function GET(request: NextRequest) {
  const unauthorized = await requireAdmin(request);
  if (unauthorized) return unauthorized;
  return NextResponse.json({ domains: await listLinkDomains() });
}

export async function POST(request: NextRequest) {
  const unauthorized = await requireAdmin(request);
  if (unauthorized) return unauthorized;
  try {
    const body = (await request.json()) as { hostname?: unknown };
    const domain = await createLinkDomain(
      normalizeLinkHostname(
        typeof body.hostname === 'string' ? body.hostname : '',
      ),
    );
    return NextResponse.json({ domain }, { status: 201 });
  } catch (error) {
    const message =
      error instanceof Error
        ? error.message
        : 'Não foi possível cadastrar o domínio.';
    const duplicate = /unique|constraint|duplicate/i.test(message);
    return NextResponse.json(
      { error: duplicate ? 'Este domínio já está cadastrado.' : message },
      { status: duplicate ? 409 : 400 },
    );
  }
}
