import { NextRequest } from 'next/server';
import {
  countryForClick,
  getProfileByClickId,
  getProfileBySubid,
  recordSale,
  UNATTRIBUTED_PROFILE_ID,
} from '@/db';
import { normalizeSlug } from '@/lib/config';
import {
  hwAmount,
  hwDate,
  hwValue,
  normalizeHwCountry,
  readHwPostback,
} from '@/lib/hw-affiliate';
import { notifyPushSale } from '@/lib/push';
import { notifySale } from '@/lib/telegram';

async function handle(request: NextRequest) {
  try {
    const data = await readHwPostback(request);
    const orderId = hwValue(data, 'order_number', 'order_id', 'orderid').slice(
      0,
      160,
    );
    if (!orderId) {
      return new Response('OK', {
        headers: { 'content-type': 'text/plain; charset=utf-8' },
      });
    }

    const atlas = hwValue(data, 'atlas', 'atlas_id').slice(0, 160);
    const rawSubid = hwValue(data, 'subid');
    const profile =
      (atlas ? await getProfileByClickId(atlas) : null) ??
      (rawSubid ? await getProfileBySubid(normalizeSlug(rawSubid, '')) : null);
    let country = normalizeHwCountry(
      hwValue(data, 'customer_country', 'event_country', 'country'),
    );
    if (country === 'XX' && atlas && profile) {
      country = await countryForClick(profile.id, atlas);
    }

    const commissionAmount = hwAmount(
      hwValue(
        data,
        'order_payout',
        'commission',
        'commission_amount',
        'amount',
      ),
    );
    const currency = (hwValue(data, 'order_currency', 'currency') || 'USD')
      .toUpperCase()
      .slice(0, 8);
    const orderStatus = (
      hwValue(data, 'order_status', 'status') || 'approved'
    ).slice(0, 80);
    const productName =
      hwValue(
        data,
        'offer_title',
        'buy_link_title',
        'product_name',
        'product',
      ) ||
      profile?.offerName ||
      '';
    const storedProductName = productName.slice(0, 160);
    const inserted = await recordSale({
      orderId,
      profileId: profile?.id ?? UNATTRIBUTED_PROFILE_ID,
      clickId: atlas || null,
      productCode: storedProductName || null,
      country,
      currency,
      orderStatus,
      source: 'hw_affiliate',
      metadata: {
        offerCode: hwValue(data, 'offer_code'),
        buyLinkCode: hwValue(data, 'buy_link_code'),
      },
      commissionAmount,
      conversionType: 'sale',
      isUpsell: false,
      createdAt: hwDate(
        hwValue(data, 'event_created_at', 'sale_created_at', 'created_at'),
      ),
    });

    if (inserted) {
      await Promise.all([
        notifySale({
          profile,
          rawSubid,
          orderId,
          commissionAmount,
          conversionType: 'sale',
          isUpsell: false,
          country,
        }),
        notifyPushSale({
          profile,
          orderId,
          commissionAmount,
          productCode: storedProductName,
          country,
        }),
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
