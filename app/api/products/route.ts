import { NextRequest, NextResponse } from 'next/server';
import { listSavedProducts, saveProduct } from '@/db';
import { requireAdmin } from '@/lib/api-auth';
import { validHttpUrl } from '@/lib/config';

export async function GET(request: NextRequest) {
  const unauthorized = await requireAdmin(request);
  if (unauthorized) return unauthorized;
  return NextResponse.json({ products: await listSavedProducts() });
}

export async function POST(request: NextRequest) {
  const unauthorized = await requireAdmin(request);
  if (unauthorized) return unauthorized;

  const body = (await request.json()) as {
    name?: unknown;
    affiliateUrl?: unknown;
  };
  const name = typeof body.name === 'string' ? body.name.trim() : '';
  const affiliateUrl =
    typeof body.affiliateUrl === 'string' ? body.affiliateUrl.trim() : '';

  if (!name) {
    return NextResponse.json(
      { error: 'Informe o nome do produto.' },
      { status: 400 },
    );
  }
  if (!validHttpUrl(affiliateUrl)) {
    return NextResponse.json(
      { error: 'Informe um link de afiliado válido.' },
      { status: 400 },
    );
  }

  const product = await saveProduct(name, affiliateUrl);
  return NextResponse.json({ product }, { status: 201 });
}
