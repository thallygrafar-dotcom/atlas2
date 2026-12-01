import { NextRequest } from 'next/server';
import {
  countryForClick,
  getProfileBySubid,
  recordSale,
  UNATTRIBUTED_PROFILE_ID,
} from '@/db';
import { normalizeSlug } from '@/lib/config';
import { notifySale } from '@/lib/telegram';
import { notifyPushSale } from '@/lib/push';

function first(data: URLSearchParams, ...keys: string[]) {
  for (const key of keys) {
    const value = data.get(key);
    if (value) return value;
  }
  return '';
}

function isBuyGoodsPlaceholder(value: string) {
  return /^\{[A-Z0-9_]+\}$/i.test(value.trim());
}

async function readParameters(request: NextRequest) {
  const data = new URLSearchParams(request.nextUrl.searchParams);
  if (request.method === 'POST') {
    const contentType = request.headers.get('content-type') ?? '';
    if (contentType.includes('application/json')) {
      const json = (await request.json()) as Record<string, unknown>;
      for (const [key, value] of Object.entries(json)) {
        if (
          typeof value === 'string' ||
          typeof value === 'number' ||
          typeof value === 'boolean'
        ) {
          data.set(key, String(value));
        }
      }
    } else {
      const form = await request.formData();
      for (const [key, value] of form.entries()) {
        if (typeof value === 'string') data.set(key, value);
      }
    }
  }
  return data;
}

async function handle(request: NextRequest) {
  let data: URLSearchParams;
  try {
    data = await readParameters(request);
  } catch {
    return new Response('INVALID BODY', { status: 400 });
  }

  const rawSubid = first(data, 'subid', 'SUBID', 'cid', 'CID');
  const validRawSubid = isBuyGoodsPlaceholder(rawSubid) ? '' : rawSubid;
  const subid = normalizeSlug(validRawSubid, '');
  const profile = subid ? await getProfileBySubid(subid) : null;
  const rawOrderId = first(data, 'order_id', 'orderid', 'orderId', 'ORDERID');
  const isTest = !rawOrderId || isBuyGoodsPlaceholder(rawOrderId);
  if (isTest) {
    return new Response('OK', { headers: { 'content-type': 'text/plain' } });
  }
  const orderId = rawOrderId;
  const commissionRaw = first(
    data,
    'commission',
    'commission_amount',
    'amount',
    'AMOUNT',
    'COMMISSION_AMOUNT',
  ).replace(',', '.');
  const commissionAmount = Number.parseFloat(commissionRaw) || 0;
  const rawConversionType =
    first(
      data,
      'conversion',
      'conv_type',
      'orderType',
      'ORDER_TYPE',
      'CONV_TYPE',
    ) || 'sale';
  const conversionType = isBuyGoodsPlaceholder(rawConversionType)
    ? 'teste'
    : rawConversionType;
  const upsellRaw = first(data, 'upsell', 'flag_upsell', 'FLAG_UPSELL');
  const isUpsell = /^(1|true|yes|sim)$/i.test(upsellRaw);
  const productCode =
    first(
      data,
      'product_code',
      'PRODUCT_CODE',
      'product',
      'PRODUCT',
      'PRODUCT_CODENAME',
    ) || null;

  const clickId = (() => {
    const value = first(
      data,
      'subid2',
      'SUBID2',
      'click_id',
      'sessionId',
      'SESSIONID',
    );
    return value && !isBuyGoodsPlaceholder(value) ? value : null;
  })();
  const country =
    profile && clickId ? await countryForClick(profile.id, clickId) : 'XX';

  const inserted = await recordSale({
    orderId,
    profileId: profile?.id ?? UNATTRIBUTED_PROFILE_ID,
    clickId,
    productCode,
    country,
    currency: first(data, 'currency', 'cy', 'CURRENCY') || 'USD',
    orderStatus:
      first(data, 'status', 'order_status', 'ORDER_STATUS') || 'approved',
    source: 'platform',
    commissionAmount,
    conversionType,
    isUpsell,
    parentOrder:
      first(data, 'parent', 'upsell_parent', 'UPSELL_PARENT') || null,
  });

  if (inserted) {
    await Promise.all([
      notifySale({
        profile,
        rawSubid: validRawSubid,
        orderId,
        commissionAmount,
        conversionType,
        isUpsell,
        country,
      }),
      notifyPushSale({
        profile,
        orderId,
        commissionAmount,
        productCode,
        country,
      }),
    ]);
  }
  return new Response('OK', { headers: { 'content-type': 'text/plain' } });
}

export function GET(request: NextRequest) {
  return handle(request);
}

export function POST(request: NextRequest) {
  return handle(request);
}
