import { NextRequest } from 'next/server';
import { countryForClick, getProfileBySubid, recordEvent } from '@/db';
import {
  countryFromRequest,
  isLikelyBot,
  newClickId,
  normalizeSlug,
} from '@/lib/config';
import { notifyCheckout } from '@/lib/telegram';
import { notifyPushCheckout } from '@/lib/push';

function scriptResponse(status = 200) {
  return new Response('/* ClickAtlas: checkout received */', {
    status,
    headers: {
      'content-type': 'application/javascript; charset=utf-8',
      'cache-control': 'no-store, no-cache, must-revalidate',
      'access-control-allow-origin': '*',
    },
  });
}

function isBuyGoodsPlaceholder(value: string) {
  return /^\{[A-Z0-9_]+\}$/i.test(value.trim());
}

export async function GET(request: NextRequest) {
  const params = request.nextUrl.searchParams;
  const rawSubid =
    params.get('subid') ??
    params.get('SUBID') ??
    params.get('cid') ??
    params.get('CID') ??
    '';
  if (isBuyGoodsPlaceholder(rawSubid)) return scriptResponse();

  const subid = normalizeSlug(rawSubid, '');
  const profile = await getProfileBySubid(subid);
  if (!profile) return scriptResponse(404);

  const rawClickId =
    params.get('subid2') ??
    params.get('SUBID2') ??
    params.get('click_id') ??
    params.get('sessionId') ??
    params.get('SESSIONID') ??
    '';
  const clickId =
    rawClickId && !isBuyGoodsPlaceholder(rawClickId)
      ? rawClickId
      : `buygoods-${newClickId()}`;
  const requestCountry = await countryFromRequest(request);
  const country =
    requestCountry === 'XX'
      ? await countryForClick(profile.id, clickId)
      : requestCountry;
  const inserted = await recordEvent({
    profileId: profile.id,
    clickId,
    eventType: 'checkout',
    country,
    isBot: isLikelyBot(request),
    metadata: {
      source: 'platform',
      productName:
        params.get('product') ??
        params.get('PRODUCT') ??
        params.get('PRODUCT_CODENAME') ??
        '',
      productCode:
        params.get('product_code') ?? params.get('PRODUCT_CODE') ?? '',
    },
  });

  if (inserted) {
    await Promise.all([
      notifyCheckout(profile, clickId, country),
      notifyPushCheckout(profile, clickId, country),
    ]);
  }
  return scriptResponse();
}
