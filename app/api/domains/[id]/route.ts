import { NextRequest, NextResponse } from 'next/server';
import { deleteLinkDomain } from '@/db';
import { requireAdmin } from '@/lib/api-auth';

type Context = { params: Promise<{ id: string }> };

export async function DELETE(request: NextRequest, context: Context) {
  const unauthorized = await requireAdmin(request);
  if (unauthorized) return unauthorized;
  const { id } = await context.params;
  try {
    const deleted = await deleteLinkDomain(id);
    if (!deleted) {
      return NextResponse.json(
        { error: 'Domínio não encontrado.' },
        { status: 404 },
      );
    }
    return NextResponse.json({ ok: true });
  } catch (error) {
    return NextResponse.json(
      {
        error:
          error instanceof Error
            ? error.message
            : 'Não foi possível remover o domínio.',
      },
      { status: 409 },
    );
  }
}
