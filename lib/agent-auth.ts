import { type NextRequest, NextResponse } from 'next/server';

// Autenticação dos AGENTES (OpenBot) — chave fixa no header Authorization: Bearer <AGENT_API_KEY>.
// Diferente do painel (que usa cookie de sessão), os agentes usam esta chave de API.
export function requireAgent(request: NextRequest) {
  const key = process.env.AGENT_API_KEY?.trim();
  if (!key)
    return NextResponse.json(
      { error: 'AGENT_API_KEY não configurada no servidor.' },
      { status: 503 },
    );
  const header = request.headers.get('authorization') || '';
  const token = header.startsWith('Bearer ') ? header.slice(7).trim() : '';
  if (!token || token !== key)
    return NextResponse.json({ error: 'Não autorizado.' }, { status: 401 });
  return null;
}
