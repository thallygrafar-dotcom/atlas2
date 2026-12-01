import { NextRequest, NextResponse } from 'next/server';
import {
  getProfileById,
  getProfileBySubid,
  recordAccessVisit,
  recordEvent,
  UNATTRIBUTED_PROFILE_ID,
} from '@/db';
import {
  countryFromRequest,
  isFunnelEventType,
  isLikelyBot,
  newClickId,
  normalizeSlug,
} from '@/lib/config';
import { accessIntelligenceFromRequest } from '@/lib/access-intelligence';

const corsHeaders = {
  'access-control-allow-origin': '*',
  'access-control-allow-methods': 'GET, POST, OPTIONS',
  'access-control-allow-headers': 'content-type',
  'cache-control': 'no-store',
};

function text(value: unknown) {
  return typeof value === 'string' ? value : '';
}

async function track(request: NextRequest, data: Record<string, unknown>) {
  const subid = normalizeSlug(text(data.subid), '');
  const eventType = text(data.event) || text(data.eventType);
  if (!isFunnelEventType(eventType) || eventType === 'checkout') {
    return NextResponse.json(
      { error: 'Evento inválido.' },
      { status: 400, headers: corsHeaders },
    );
  }
  const profile = subid
    ? await getProfileBySubid(subid)
    : await getProfileById(UNATTRIBUTED_PROFILE_ID);
  if (!profile) {
    return NextResponse.json(
      { error: 'Página não encontrada.' },
      { status: 404, headers: corsHeaders },
    );
  }
  if (!subid && eventType !== 'bridge_view') {
    return NextResponse.json(
      { error: 'Evento sem SubID inválido.' },
      { status: 400, headers: corsHeaders },
    );
  }
  const clickId =
    text(data.click_id) ||
    text(data.clickId) ||
    text(data.subid2) ||
    newClickId();
  const clientCountry = text(data.country).trim().toUpperCase();
  const countryHint =
    /^[A-Z]{2}$/.test(clientCountry) && clientCountry !== 'XX'
      ? clientCountry
      : '';
  const intelligence =
    eventType === 'bridge_view'
      ? await accessIntelligenceFromRequest(request, countryHint)
      : {
          country: countryHint || (await countryFromRequest(request)),
          connectionType: isLikelyBot(request)
            ? ('bot' as const)
            : ('unknown' as const),
        };
  const visitorCandidate = text(data.visitor_id).trim().toUpperCase();
  const visitorId = /^AT-[A-Z0-9]{8,64}$/.test(visitorCandidate)
    ? visitorCandidate.slice(0, 67)
    : clickId.slice(0, 80);
  const accessCandidate = text(data.access_id).trim();
  const visitId = /^[A-Za-z0-9_-]{8,64}$/.test(accessCandidate)
    ? accessCandidate
    : crypto.randomUUID();
  const [inserted] = await Promise.all([
    recordEvent({
      profileId: profile.id,
      clickId,
      eventType,
      country: intelligence.country,
      isBot: isLikelyBot(request),
      metadata: {
        source: 'tracker_script',
        visitorId,
        connectionType: intelligence.connectionType,
      },
    }),
    eventType === 'bridge_view'
      ? recordAccessVisit({
          visitId,
          profileId: profile.id,
          visitorId,
          clickId,
          country: intelligence.country,
          connectionType: intelligence.connectionType,
        })
      : Promise.resolve(false),
  ]);
  return NextResponse.json(
    { ok: true, inserted, clickId },
    { headers: corsHeaders },
  );
}

export function OPTIONS() {
  return new Response(null, { status: 204, headers: corsHeaders });
}

export async function GET(request: NextRequest) {
  return track(request, Object.fromEntries(request.nextUrl.searchParams));
}

export async function POST(request: NextRequest) {
  try {
    return track(request, (await request.json()) as Record<string, unknown>);
  } catch {
    return NextResponse.json(
      { error: 'JSON inválido.' },
      { status: 400, headers: corsHeaders },
    );
  }
}
