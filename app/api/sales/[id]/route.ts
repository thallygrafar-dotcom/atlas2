import { NextRequest, NextResponse } from 'next/server';
import {
  deleteSale,
  getProfileById,
  UNATTRIBUTED_PROFILE_ID,
  updateSale,
} from '@/db';
import { requireAdmin } from '@/lib/api-auth';

type Context = { params: Promise<{ id: string }> };

function text(value: unknown) {
  return typeof value === 'string' ? value.trim() : '';
}

export async function PUT(request: NextRequest, context: Context) {
  const unauthorized = await requireAdmin(request);
  if (unauthorized) return unauthorized;

  try {
    const { id } = await context.params;
    const body = (await request.json()) as Record<string, unknown>;
    const orderId = text(body.orderId);
    const profileId = text(body.profileId);
    const amount = Number(body.amount);
    const soldAt = text(body.soldAt);

    if (!orderId) throw new Error('Informe o número do pedido.');
    if (!Number.isFinite(amount) || amount < 0) {
      throw new Error('Informe um valor válido em dólar.');
    }
    const profile = profileId ? await getProfileById(profileId) : null;
    if (profileId && !profile) {
      throw new Error('A página selecionada não existe.');
    }
    const parsed = new Date(
      /(?:Z|[+-]\d{2}:\d{2})$/.test(soldAt) ? soldAt : `${soldAt}:00-03:00`,
    );
    if (!soldAt || Number.isNaN(parsed.getTime())) {
      throw new Error('Informe uma data válida.');
    }

    const updated = await updateSale(id, {
      orderId,
      profileId: profile?.id ?? UNATTRIBUTED_PROFILE_ID,
      commissionAmount: amount,
      createdAt: parsed.toISOString(),
    });
    if (!updated) {
      return NextResponse.json(
        { error: 'Venda não encontrada.' },
        { status: 404 },
      );
    }
    return NextResponse.json({ ok: true });
  } catch (error) {
    const duplicate =
      typeof error === 'object' &&
      error !== null &&
      'code' in error &&
      error.code === 'ER_DUP_ENTRY';
    return NextResponse.json(
      {
        error: duplicate
          ? 'Este número de pedido já está cadastrado.'
          : error instanceof Error
            ? error.message
            : 'Não foi possível editar a venda.',
      },
      { status: 400 },
    );
  }
}

export async function DELETE(request: NextRequest, context: Context) {
  const unauthorized = await requireAdmin(request);
  if (unauthorized) return unauthorized;

  const { id } = await context.params;
  const deleted = await deleteSale(id);
  if (!deleted) {
    return NextResponse.json(
      { error: 'Venda não encontrada.' },
      { status: 404 },
    );
  }

  return NextResponse.json({ ok: true });
}
