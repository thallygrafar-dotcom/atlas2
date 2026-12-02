import { type NextRequest, NextResponse } from 'next/server';
import { requireAgent } from '@/lib/agent-auth';
import { listProfiles } from '@/db';
import { readOperation } from '@/lib/operations-store';
import { allowedSlots, slotKey, todayBR } from '@/lib/operations-model';

export const dynamic = 'force-dynamic';

const STATUS = ['a_fazer', 'pronto', 'postado', 'problema', 'sem_video'] as const;

// GET /api/agent/grade?day=YYYY-MM-DD&perfil=<facebookProfile>
// Devolve a grade (o que cada página posta no dia): referência, horário, status e views.
export async function GET(request: NextRequest) {
  const deny = requireAgent(request);
  if (deny) return deny;

  const params = request.nextUrl.searchParams;
  const day = params.get('day') || todayBR();
  const perfil = params.get('perfil');

  const { revision, state } = await readOperation();
  const profiles = (await listProfiles(true)).filter((p) => p.active);
  const refTitle = (id: string) =>
    state.refs.find((r) => r.id === id)?.title || null;

  const pages = profiles
    .filter((p) => !perfil || p.facebookProfile === perfil)
    .map((p) => {
      const plan = state.plans[p.id];
      if (!plan?.enabled) return null;
      const count = allowedSlots(plan, day);
      const slots = Array.from({ length: count }, (_, i) => {
        const s = state.slots[slotKey(p.id, day, i)];
        return {
          index: i,
          horario: s?.window || plan.windows[i] || plan.windows[0] || null,
          referencia: s?.ref ? refTitle(s.ref) : null,
          status: STATUS[s?.status ?? 0],
          views: s?.views ?? null,
          comentarios: s?.comments ?? null,
        };
      });
      return {
        pageId: p.id,
        pagina: p.name,
        perfil: p.facebookProfile,
        subid: p.subid,
        nicho: p.niche,
        slots,
      };
    })
    .filter(Boolean);

  return NextResponse.json({ day, revision, pages });
}
