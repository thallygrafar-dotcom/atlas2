import { NextRequest, NextResponse } from 'next/server';
import { getProfileBySubid, recordAccessVisit, recordEvent } from '@/db';
import {
  appendTrackingParams,
  newClickId,
  newVisitorId,
  normalizeSlug,
  shouldUseWorldwideDestination,
} from '@/lib/config';
import { selectProducerLink } from '@/lib/producer-links';
import { accessIntelligenceFromRequest } from '@/lib/access-intelligence';

export const dynamic = 'force-dynamic';

export async function GET(request: NextRequest) {
  const subid = normalizeSlug(
    request.nextUrl.searchParams.get('subid') ?? '',
    '',
  );
  const profile = await getProfileBySubid(subid);
  if (!profile) return new Response('Página não encontrada.', { status: 404 });

  if (profile.flowType !== 'redirect') {
    return NextResponse.redirect(
      appendTrackingParams(profile.bridgeUrl, {
        subid: profile.subid,
        clickId: newClickId(),
      }),
      302,
    );
  }

  const clickId = newClickId();
  const storedVisitorId = request.cookies
    .get('clickatlas_visitor')
    ?.value.trim()
    .toUpperCase();
  const visitorId = /^AT-[A-Z0-9]{8,64}$/.test(storedVisitorId || '')
    ? storedVisitorId!
    : newVisitorId();
  const intelligence = await accessIntelligenceFromRequest(request);
  const country = intelligence.country;
  const isBot = intelligence.connectionType === 'bot';
  const useWorldwide = shouldUseWorldwideDestination(
    country,
    profile.geoRedirectEnabled,
  );
  const producerLink = useWorldwide
    ? null
    : selectProducerLink(profile, clickId);
  const destination = useWorldwide ? profile.worldwideUrl : producerLink!.url;

  await Promise.all([
    recordAccessVisit({
      visitId: crypto.randomUUID(),
      profileId: profile.id,
      visitorId,
      clickId,
      country,
      connectionType: intelligence.connectionType,
    }),
    recordEvent({
      profileId: profile.id,
      clickId,
      eventType: 'bridge_view',
      country,
      isBot,
      metadata: {
        source: 'direct_redirect',
        destination: useWorldwide ? 'worldwide' : 'tier1',
        variant: producerLink?.label || '',
        productName: producerLink?.productName || '',
      },
    }),
    recordEvent({
      profileId: profile.id,
      clickId,
      eventType: 'bridge_to_vsl',
      country,
      isBot,
      metadata: {
        source: 'direct_redirect',
        destination: useWorldwide ? 'worldwide' : 'tier1',
        variant: producerLink?.label || '',
        productName: producerLink?.productName || '',
      },
    }),
  ]);

  const response = NextResponse.redirect(
    appendTrackingParams(destination, {
      subid: profile.subid,
      clickId,
    }),
    302,
  );
  response.headers.set(
    'Cache-Control',
    'no-store, no-cache, must-revalidate, max-age=0',
  );
  response.cookies.set('clickatlas_visitor', visitorId, {
    httpOnly: true,
    sameSite: 'lax',
    secure: true,
    maxAge: 60 * 60 * 24 * 365,
    path: '/',
  });
  return response;
}
