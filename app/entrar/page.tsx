import { redirect } from 'next/navigation';
import { cookies } from 'next/headers';
import { KeyRound } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { isValidSession, SESSION_COOKIE } from '@/lib/auth';

export const dynamic = 'force-dynamic';

export default async function LoginPage({
  searchParams,
}: {
  searchParams: Promise<{ erro?: string }>;
}) {
  const cookieStore = await cookies();
  if (await isValidSession(cookieStore.get(SESSION_COOKIE)?.value)) {
    redirect('/painel');
  }
  const { erro } = await searchParams;

  return (
    <main className="login-shell">
      <section className="login-card">
        <div className="brand-mark" aria-hidden="true">
          <img src="/clickatlas-logo.png" alt="" />
        </div>
        <p className="eyebrow">Painel privado</p>
        <h1>Entre no ClickAtlas</h1>
        <p className="login-copy">
          Use sua chave de acesso para ver países, páginas e cliques dos seus
          links orgânicos.
        </p>
        <form action="/api/entrar" method="post" className="login-form">
          <label htmlFor="secret">Chave de acesso</label>
          <div className="login-input-wrap">
            <KeyRound size={18} aria-hidden="true" />
            <Input
              id="secret"
              name="secret"
              type="password"
              autoComplete="current-password"
              required
              placeholder="Digite sua chave"
              aria-invalid={erro === '1'}
            />
          </div>
          {erro === '1' ? (
            <p className="form-error" role="alert">
              Chave incorreta. Tente novamente.
            </p>
          ) : null}
          <Button type="submit" size="lg" className="login-button">
            Acessar painel
          </Button>
        </form>
      </section>
    </main>
  );
}
