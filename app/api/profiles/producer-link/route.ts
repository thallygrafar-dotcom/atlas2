import { NextRequest, NextResponse } from 'next/server';
import { updateProducerAffiliateUrls } from '@/db';
import { requireAdmin } from '@/lib/api-auth';
import { validHttpUrl } from '@/lib/config';

export async function PATCH(request: NextRequest) {
  const unauthorized = await requireAdmin(request);
  if (unauthorized) return unauthorized;

  const body = (await request.json()) as {
    affiliateUrl?: unknown;
    offerName?: unknown;
  };
  const affiliateUrl =
    typeof body.affiliateUrl === 'string' ? body.affiliateUrl.trim() : '';
  const offerName =
    typeof body.offerName === 'string' ? body.offerName.trim() : '';

  if (!validHttpUrl(affiliateUrl)) {
    return NextResponse.json(
      { error: 'Informe um link de afiliado válido.' },
      { status: 400 },
    );
  }

  if (!offerName) {
    return NextResponse.json(
      { error: 'Informe o nome do produto.' },
      { status: 400 },
    );
  }

  const updated = await updateProducerAffiliateUrls(affiliateUrl, offerName);
  return NextResponse.json({ updated });
}
