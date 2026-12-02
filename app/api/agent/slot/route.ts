import { type NextRequest, NextResponse } from 'next/server';
import { requireAgent } from '@/lib/agent-auth';
import { readOperation, mutateOperation } from '@/lib/operations-store';
import { slotKey, type Slot } from '@/lib/operations-model';

export const dynamic = 'force-dynamic';

// POST /api/agent/slot
// body: { pageId, day, index, posted?: true, status?: 0..4, views?: number, comments?: number }
// O Postador marca "postado"; o Fiscal escreve views/comentarios.
export async function POST(request: NextRequest) {
  const deny = requireAgent(request);
  if (deny) return deny;

  const body = await request.json().catch(() => null);
  if (!body?.pageId || !body?.day || body?.index == null)
    return NextResponse.json(
      { error: 'pageId, day e index são obrigatórios.' },
      { status: 400 },
    );

  const key = slotKey(String(body.pageId), String(body.day), Number(body.index));

  for (let attempt = 0; attempt < 2; attempt++) {
    const { revision } = await readOperation();
    try {
      const result = await mutateOperation(revision, (state) => {
        const slot: Slot = state.slots[key] || { ref: '', status: 0 };
        if (body.posted === true) slot.status = 2;
        if (typeof body.status === 'number' && body.status >= 0 && body.status <= 4)
          slot.status = body.status as Slot['status'];
        if (body.views != null) slot.views = Number(body.views);
        if (body.comments != null) slot.comments = Number(body.comments);
        state.slots[key] = slot;
      });
      return NextResponse.json({
        ok: true,
        revision: result.revision,
        slot: result.state.slots[key],
      });
    } catch (e) {
      const msg = e instanceof Error ? e.message : String(e);
      if (attempt === 0 && msg.includes('mudaram')) continue;
      return NextResponse.json({ error: msg }, { status: 409 });
    }
  }
}
