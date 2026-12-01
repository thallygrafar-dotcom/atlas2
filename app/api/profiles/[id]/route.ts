import { parseArchiveReason } from '@/lib/archive-reasons';
import { NextRequest, NextResponse } from 'next/server';
import {
  getDashboardData,
  setProfileActive,
  setProfileQueue,
  updateArchiveReason,
  updateProfile,
} from '@/db';
import { requireAdmin } from '@/lib/api-auth';
import { parsePeriod } from '@/lib/period';
import { parseProfileInput } from '@/lib/profile-input';

type Context = { params: Promise<{ id: string }> };

export async function GET(request: NextRequest, context: Context) {
  const unauthorized = await requireAdmin(request);
  if (unauthorized) return unauthorized;
  const { id } = await context.params;
  const period = parsePeriod(request.nextUrl.searchParams.get('period'));
  const data = await getDashboardData(period, false, {
    from: request.nextUrl.searchParams.get('from') || undefined,
    to: request.nextUrl.searchParams.get('to') || undefined,
  });
  const profile = [...data.profiles, ...data.archivedProfiles].find(
    (item) => item.id === id,
  );
  if (!profile) {
    return NextResponse.json(
      { error: 'Página não encontrada.' },
      { status: 404 },
    );
  }
  return NextResponse.json({ profile });
}

export async function PUT(request: NextRequest, context: Context) {
  const unauthorized = await requireAdmin(request);
  if (unauthorized) return unauthorized;
  const { id } = await context.params;
  try {
    const profile = await updateProfile(
      id,
      parseProfileInput(await request.json()),
    );
    if (!profile)
      return NextResponse.json(
        { error: 'Página não encontrada.' },
        { status: 404 },
      );
    return NextResponse.json({ profile });
  } catch (error) {
    const message =
      error instanceof Error
        ? error.message
        : 'Não foi possível atualizar a página.';
    const duplicate = /unique|constraint/i.test(message);
    return NextResponse.json(
      { error: duplicate ? 'Este SubID já está em uso.' : message },
      { status: duplicate ? 409 : 400 },
    );
  }
}

export async function DELETE(request: NextRequest, context: Context) {
  const unauthorized = await requireAdmin(request);
  if (unauthorized) return unauthorized;
  const { id } = await context.params;
  let archive;
  try {
    const raw = await request.text();
    archive = raw ? parseArchiveReason(JSON.parse(raw)) : undefined;
  } catch (error) {
    return NextResponse.json(
      { error: (error as Error).message },
      { status: 400 },
    );
  }
  const profile = await setProfileActive(id, false, archive);
  if (!profile)
    return NextResponse.json(
      { error: 'Página não encontrada.' },
      { status: 404 },
    );
  return NextResponse.json({ profile });
}

export async function PATCH(request: NextRequest, context: Context) {
  const unauthorized = await requireAdmin(request);
  if (unauthorized) return unauthorized;
  const { id } = await context.params;
  const body = (await request.json()) as {
    active?: boolean;
    archiveReason?: unknown;
    verificationPending?: boolean;
    messengerBlocked?: boolean;
    zeroViewsPending?: boolean;
  };
  if (
    typeof body.zeroViewsPending === 'boolean' ||
    typeof body.messengerBlocked === 'boolean' ||
    typeof body.verificationPending === 'boolean'
  ) {
    const profile =
      typeof body.zeroViewsPending === 'boolean'
        ? await setProfileQueue(id, 'zero-views', body.zeroViewsPending)
        : typeof body.messengerBlocked === 'boolean'
          ? await setProfileQueue(id, 'messenger', body.messengerBlocked)
          : await setProfileQueue(
              id,
              'verification',
              body.verificationPending === true,
            );
    return profile
      ? NextResponse.json({ profile })
      : NextResponse.json(
          { error: 'Página ativa não encontrada.' },
          { status: 404 },
        );
  }
  if (body.archiveReason !== undefined) {
    try {
      const archive = parseArchiveReason(body.archiveReason);
      if (!(await updateArchiveReason(id, archive)))
        return NextResponse.json(
          { error: 'Página arquivada não encontrada.' },
          { status: 404 },
        );
      return NextResponse.json({ ok: true });
    } catch (error) {
      return NextResponse.json(
        { error: (error as Error).message },
        { status: 400 },
      );
    }
  }
  const profile = await setProfileActive(id, body.active !== false);
  if (!profile)
    return NextResponse.json(
      { error: 'Página não encontrada.' },
      { status: 404 },
    );
  return NextResponse.json({ profile });
}
