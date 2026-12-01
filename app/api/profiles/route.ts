import { NextRequest, NextResponse } from 'next/server';
import { createProfile, listProfiles } from '@/db';
import { requireAdmin } from '@/lib/api-auth';
import { parseProfileInput } from '@/lib/profile-input';

export async function GET(request: NextRequest) {
  const unauthorized = await requireAdmin(request);
  if (unauthorized) return unauthorized;
  return NextResponse.json({ profiles: await listProfiles(true) });
}

export async function POST(request: NextRequest) {
  const unauthorized = await requireAdmin(request);
  if (unauthorized) return unauthorized;
  try {
    const profile = await createProfile(
      parseProfileInput(await request.json()),
    );
    return NextResponse.json({ profile }, { status: 201 });
  } catch (error) {
    const message =
      error instanceof Error
        ? error.message
        : 'Não foi possível criar a página.';
    const duplicate = /unique|constraint/i.test(message);
    return NextResponse.json(
      { error: duplicate ? 'Este SubID já está em uso.' : message },
      { status: duplicate ? 409 : 400 },
    );
  }
}
