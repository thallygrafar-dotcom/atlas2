import { NextRequest, NextResponse } from 'next/server';
import { finishCheckoutTest, reserveCheckoutTest } from '@/db';
import { requireAdmin } from '@/lib/api-auth';
import { isValidSecret } from '@/lib/auth';
import { notifyPushCheckoutTest } from '@/lib/push';
import { notifyCheckoutTest } from '@/lib/telegram';

function saoPauloNow() {
  const parts = new Intl.DateTimeFormat('en-CA', {
    timeZone: 'America/Sao_Paulo',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    hourCycle: 'h23',
  }).formatToParts(new Date());
  const value = (type: Intl.DateTimeFormatPartTypes) =>
    parts.find((part) => part.type === type)?.value ?? '';
  return {
    date: `${value('year')}-${value('month')}-${value('day')}`,
    hour: Number(value('hour')),
  };
}

async function runCheckoutTest(source: 'daily' | 'manual', testKey: string) {
  const id = await reserveCheckoutTest(testKey, source);
  if (!id) {
    return NextResponse.json({
      ok: true,
      skipped: true,
      reason: 'already-run',
    });
  }

  const referenceId = `checkout-test:${testKey}`;
  const [telegramSent, pushSent] = await Promise.all([
    notifyCheckoutTest(referenceId),
    notifyPushCheckoutTest(referenceId),
  ]);
  await finishCheckoutTest(id, telegramSent, pushSent);

  return NextResponse.json({
    ok: telegramSent || pushSent,
    telegramSent,
    pushSent,
  });
}

export async function GET(request: NextRequest) {
  const authorization = request.headers.get('authorization') ?? '';
  const secret = authorization.startsWith('Bearer ')
    ? authorization.slice(7).trim()
    : '';
  if (!(await isValidSecret(secret))) {
    return NextResponse.json({ error: 'Não autorizado.' }, { status: 401 });
  }

  const now = saoPauloNow();
  if (now.hour < 9) {
    return NextResponse.json({ ok: true, skipped: true, reason: 'before-9am' });
  }
  return runCheckoutTest('daily', `daily:${now.date}`);
}

export async function POST(request: NextRequest) {
  const unauthorized = await requireAdmin(request);
  if (unauthorized) return unauthorized;
  return runCheckoutTest('manual', `manual:${crypto.randomUUID()}`);
}
