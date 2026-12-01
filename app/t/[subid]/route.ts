import { NextRequest, NextResponse } from 'next/server';
import { getProfileBySubid } from '@/db';
import { appendTrackingParams, newClickId, normalizeSlug } from '@/lib/config';

export const dynamic = 'force-dynamic';

export async function GET(
  request: NextRequest,
  context: { params: Promise<{ subid: string }> },
) {
  const { subid: rawSubid } = await context.params;
  const profile = await getProfileBySubid(
    normalizeSlug(decodeURIComponent(rawSubid)),
  );
  if (!profile) return new Response('Página não encontrada.', { status: 404 });

  if (profile.flowType === 'redirect') {
    const directUrl = new URL('/r/direct', request.url);
    directUrl.searchParams.set('subid', profile.subid);
    return NextResponse.redirect(directUrl, 302);
  }

  const clickId = newClickId();
  return NextResponse.redirect(
    appendTrackingParams(profile.bridgeUrl, { subid: profile.subid, clickId }),
    302,
  );
}
