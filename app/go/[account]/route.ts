import { NextRequest, NextResponse } from 'next/server';
import { normalizeSlug } from '@/lib/config';

// Compatibility for links created by the first version of ClickAtlas.
export async function GET(
  request: NextRequest,
  context: { params: Promise<{ account: string }> },
) {
  const { account } = await context.params;
  return NextResponse.redirect(
    new URL(`/t/${normalizeSlug(decodeURIComponent(account))}`, request.url),
    302,
  );
}
