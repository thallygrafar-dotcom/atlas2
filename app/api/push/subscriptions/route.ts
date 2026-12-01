import { NextRequest, NextResponse } from 'next/server';
import { deletePushSubscription, upsertPushSubscription } from '@/db';
import { requireAdmin } from '@/lib/api-auth';

type SubscriptionBody = {
  endpoint?: unknown;
  keys?: { p256dh?: unknown; auth?: unknown };
};

export async function POST(request: NextRequest) {
  const unauthorized = await requireAdmin(request);
  if (unauthorized) return unauthorized;
  const body = (await request.json()) as SubscriptionBody;
  const endpoint = typeof body.endpoint === 'string' ? body.endpoint : '';
  const p256dh = typeof body.keys?.p256dh === 'string' ? body.keys.p256dh : '';
  const auth = typeof body.keys?.auth === 'string' ? body.keys.auth : '';
  if (!endpoint.startsWith('https://') || !p256dh || !auth) {
    return NextResponse.json(
      { error: 'Assinatura de notificação inválida.' },
      { status: 400 },
    );
  }
  await upsertPushSubscription({ endpoint, p256dh, auth });
  return NextResponse.json({ ok: true });
}

export async function DELETE(request: NextRequest) {
  const unauthorized = await requireAdmin(request);
  if (unauthorized) return unauthorized;
  const body = (await request.json()) as { endpoint?: unknown };
  const endpoint = typeof body.endpoint === 'string' ? body.endpoint : '';
  if (endpoint) await deletePushSubscription(endpoint);
  return NextResponse.json({ ok: true });
}
