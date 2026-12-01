import { NextRequest } from 'next/server';
import {
  countryForClick,
  getProfileByClickId,
  getProfileById,
  getProfileBySubid,
  recordEvent,
  UNATTRIBUTED_PROFILE_ID,
} from '@/db';
import { normalizeSlug } from '@/lib/config';
import {
  hwDate,
  hwFingerprint,
  hwValue,
  normalizeHwCountry,
  readHwPostback,
} from '@/lib/hw-affiliate';
import { notifyPushCheckout } from '@/lib/push';
import { notifyCheckout } from '@/lib/telegram';

async function handle(request: NextRequest) {
  try {
    const data = await readHwPostback(request);
    const atlas = hwValue(data, 'atlas', 'atlas_id').slice(0, 160);
    const rawSubid = hwValue(data, 'subid');
    const profile =
      (atlas ? await getProfileByClickId(atlas) : null) ??
      (rawSubid ? await getProfileBySubid(normalizeSlug(rawSubid, '')) : null);
    const trackingProfile =
      profile ?? (await getProfileById(UNATTRIBUTED_PROFILE_ID));
    if (!trackingProfile) {
      return new Response('Página de rastreamento indisponível.', {
        status: 503,
      });
    }

    const fingerprint = await hwFingerprint('checkout', data);
    const clickId = atlas || `hw-${fingerprint.slice(0, 32)}`;
    let country = normalizeHwCountry(
      hwValue(data, 'customer_country', 'event_country', 'country'),
    );
    if (country === 'XX' && atlas && profile) {
      country = await countryForClick(profile.id, atlas);
    }
    const productName = hwValue(
      data,
      'offer_title',
      'buy_link_title',
      'product_name',
      'product',
    ).slice(0, 240);
    const productCode = hwValue(
      data,
      'offer_code',
      'buy_link_code',
      'product_code',
    ).slice(0, 160);
    const inserted = await recordEvent({
      profileId: trackingProfile.id,
      clickId,
      eventType: 'checkout',
      country,
      dedupeKey: `hw-checkout:${atlas || fingerprint}`,
      metadata: {
        source: 'hw_affiliate',
        productName,
        productCode,
        eventType: hwValue(data, 'event_type') || 'INITIATED_CHECKOUT',
      },
      createdAt: hwDate(hwValue(data, 'event_created_at', 'created_at')),
    });

    if (inserted) {
      await Promise.all([
        notifyCheckout(trackingProfile, clickId, country),
        notifyPushCheckout(trackingProfile, clickId, country),
      ]);
    }
    return new Response('OK', {
      headers: { 'content-type': 'text/plain; charset=utf-8' },
    });
  } catch (error) {
    return new Response(
      error instanceof Error ? error.message : 'POSTBACK INVÁLIDO',
      { status: 400 },
    );
  }
}

export function GET(request: NextRequest) {
  return handle(request);
}

export function POST(request: NextRequest) {
  return handle(request);
}
