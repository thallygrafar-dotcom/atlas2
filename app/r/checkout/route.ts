import { NextRequest, NextResponse } from 'next/server';
import { getProfileBySubid, recordEvent } from '@/db';
import {
  appendTrackingParams,
  validHttpUrl,
  countryFromRequest,
  isLikelyBot,
  newClickId,
  normalizeSlug,
} from '@/lib/config';
import { selectProducerLink } from '@/lib/producer-links';

export async function GET(request: NextRequest) {
  const subid = normalizeSlug(
    request.nextUrl.searchParams.get('subid') ?? '',
    '',
  );
  const profile = await getProfileBySubid(subid);
  if (!profile) return new Response('Página não encontrada.', { status: 404 });
  const clickId = request.nextUrl.searchParams.get('subid2') || newClickId();
  const producerLink = selectProducerLink(profile, clickId);
  if (!validHttpUrl(producerLink.url)) return new Response('Link de checkout não configurado para esta página.', { status: 400 });

  await recordEvent({
    profileId: profile.id,
    clickId,
    eventType: 'vsl_to_checkout',
    country: await countryFromRequest(request),
    isBot: isLikelyBot(request),
    metadata: {
      source: 'vsl_link',
      variant: producerLink.label,
      productName: producerLink.productName,
    },
  });

  const response = NextResponse.redirect(
    appendTrackingParams(producerLink.url, {
      subid: profile.subid,
      clickId,
    }),
    302,
  );
  response.headers.set(
    'Cache-Control',
    'no-store, no-cache, must-revalidate, max-age=0',
  );
  return response;
}
