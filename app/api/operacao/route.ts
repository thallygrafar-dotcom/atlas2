import { NextRequest, NextResponse } from 'next/server';
import { requireAdmin } from '@/lib/api-auth';
import { listProfiles } from '@/db';
import {
  mutateOperation,
  readOperation,
  financeOrders,
} from '@/lib/operations-store';
import { applyOperation } from '@/lib/operations-actions';
import { activateStockInTransaction } from '@/lib/operations-activation';
import type { OpsProfile } from '@/lib/operations-model';
export const dynamic = 'force-dynamic';
export async function GET(request: NextRequest) {
  const unauthorized = await requireAdmin(request);
  if (unauthorized) return unauthorized;
  try {
    const month = request.nextUrl.searchParams.get('month');
    if (month) {
      if (!/^\d{4}-(0[1-9]|1[0-2])$/.test(month))
        throw new Error('Mês inválido.');
      return NextResponse.json(
        { orders: await financeOrders(month) },
        { headers: { 'Cache-Control': 'no-store' } },
      );
    }
    return NextResponse.json(await readOperation(), {
      headers: { 'Cache-Control': 'no-store' },
    });
  } catch (e) {
    return NextResponse.json(
      { error: e instanceof Error ? e.message : 'Erro ao consultar operação.' },
      { status: 400 },
    );
  }
}
export async function POST(request: NextRequest) {
  const unauthorized = await requireAdmin(request);
  if (unauthorized) return unauthorized;
  const origin = request.headers.get('origin');
  if (origin && new URL(origin).host !== request.headers.get('host'))
    return NextResponse.json({ error: 'Origem inválida.' }, { status: 403 });
  try {
    const raw = await request.text();
    if (raw.length > 5_000_000) throw new Error('Arquivo muito grande.');
    const body = JSON.parse(raw);
    if (!Number.isInteger(body.revision)) throw new Error('Versão inválida.');
    if (body.action === 'activate-stock') {
      let activated: OpsProfile | undefined;
      const result = await mutateOperation(
        body.revision,
        async (state, conn) => {
          activated = await activateStockInTransaction(
            state,
            String(body.input?.id || ''),
            conn,
            body.input || {},
          );
        },
      );
      return NextResponse.json({ ...result, activatedProfile: activated });
    }
    const profiles = await listProfiles(false);
    const result = await mutateOperation(body.revision, (state) =>
      applyOperation(state, body.action, body.input || {}, profiles),
    );
    return NextResponse.json(result);
  } catch (e) {
    return NextResponse.json(
      { error: e instanceof Error ? e.message : 'Não foi possível salvar.' },
      { status: 400 },
    );
  }
}
