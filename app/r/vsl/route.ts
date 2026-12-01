import { NextRequest, NextResponse } from 'next/server';
import { getProfileBySubid, recordEvent } from '@/db';
import {
  appendTrackingParams,
  countryFromRequest,
  isLikelyBot,
  newClickId,
  normalizeSlug,
  shouldUseWorldwideDestination,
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
  const country = await countryFromRequest(request);
  const useWorldwide = shouldUseWorldwideDestination(
    country,
    profile.geoRedirectEnabled,
  );
  const producerLink =
    !useWorldwide && profile.destinationType === 'producer'
      ? selectProducerLink(profile, clickId)
      : null;

  await recordEvent({
    profileId: profile.id,
    clickId,
    eventType: 'bridge_to_vsl',
    country,
    isBot: isLikelyBot(request),
    metadata: {
      source: 'bridge_link',
      destination: useWorldwide ? 'worldwide' : 'tier1',
      variant: producerLink?.label || '',
      productName: producerLink?.productName || '',
    },
  });

  const response = NextResponse.redirect(
    appendTrackingParams(
      useWorldwide
        ? profile.worldwideUrl
        : profile.destinationType === 'producer'
          ? producerLink!.url
          : profile.vslUrl,
      { subid: profile.subid, clickId },
    ),
    302,
  );
  response.headers.set(
    'Cache-Control',
    'no-store, no-cache, must-revalidate, max-age=0',
  );
  return response;
}
