import { NextRequest, NextResponse } from 'next/server';
import { getProfileById, recordSale, UNATTRIBUTED_PROFILE_ID } from '@/db';
import { requireAdmin } from '@/lib/api-auth';

function text(value: unknown) {
  return typeof value === 'string' ? value.trim() : '';
}

export async function POST(request: NextRequest) {
  const unauthorized = await requireAdmin(request);
  if (unauthorized) return unauthorized;

  try {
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
    if (profileId && !profile)
      throw new Error('A página selecionada não existe.');

    let createdAt = new Date().toISOString();
    if (soldAt) {
      const parsed = new Date(
        /(?:Z|[+-]\d{2}:\d{2})$/.test(soldAt) ? soldAt : `${soldAt}:00-03:00`,
      );
      if (Number.isNaN(parsed.getTime()))
        throw new Error('Informe uma data válida.');
      createdAt = parsed.toISOString();
    }

    const inserted = await recordSale({
      orderId,
      profileId: profile?.id ?? UNATTRIBUTED_PROFILE_ID,
      commissionAmount: amount,
      conversionType: 'manual',
      isUpsell: false,
      createdAt,
    });
    if (!inserted) {
      return NextResponse.json(
        { error: 'Este número de pedido já está cadastrado.' },
        { status: 409 },
      );
    }
    return NextResponse.json({ ok: true }, { status: 201 });
  } catch (error) {
    return NextResponse.json(
      {
        error:
          error instanceof Error
            ? error.message
            : 'Não foi possível adicionar a venda.',
      },
      { status: 400 },
    );
  }
}
