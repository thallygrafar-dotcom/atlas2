import { cookies } from 'next/headers';
import Link from 'next/link';
import { redirect } from 'next/navigation';
import { CheckCircle2, CircleX, Clock3 } from 'lucide-react';
import { listCheckoutTests, listLinkDomains } from '@/db';
import { isValidSession, SESSION_COOKIE } from '@/lib/auth';
import { DashboardMenu } from '../dashboard-menu';
import { TestCheckoutButton } from './test-checkout-button';

export const dynamic = 'force-dynamic';

function formatDate(value: string) {
  return new Intl.DateTimeFormat('pt-BR', {
    dateStyle: 'short',
    timeStyle: 'short',
    timeZone: 'America/Sao_Paulo',
  }).format(new Date(value));
}

export default async function CheckoutTestPage() {
  const cookieStore = await cookies();
  if (!(await isValidSession(cookieStore.get(SESSION_COOKIE)?.value))) {
    redirect('/entrar');
  }

  const [tests, linkDomains] = await Promise.all([
    listCheckoutTests(),
    listLinkDomains(),
  ]);

  return (
    <main className="dashboard-shell">
      <header className="dashboard-topbar sales-history-topbar">
        <Link
          className="brand-lockup"
          href="/painel"
          aria-label="Voltar ao painel"
        >
          <span className="brand-mark">
            <img src="/clickatlas-logo.png" alt="" />
          </span>
          <strong>ClickAtlas</strong>
        </Link>
        <div className="topbar-controls">
          <DashboardMenu initialDomains={linkDomains} period="today" />
        </div>
      </header>

      <div className="dashboard-content checkout-test-page">
        <section className="dashboard-intro checkout-test-intro">
          <div>
            <span className="section-kicker">Monitoramento</span>
            <h1>Teste de Checkout</h1>
            <p>
              Um teste automático é enviado todos os dias às 9h (horário de
              Brasília). Ele não entra nas métricas reais.
            </p>
          </div>
          <TestCheckoutButton />
        </section>

        <section className="checkout-test-history">
          <div className="panel-heading">
            <div>
              <span className="section-kicker">Histórico</span>
              <h2>Últimos testes</h2>
            </div>
          </div>

          <div className="checkout-test-list">
            {tests.map((test) => (
              <article key={test.id} className="checkout-test-row">
                <span className={`checkout-test-status ${test.status}`}>
                  {test.status === 'sent' ? (
                    <CheckCircle2 />
                  ) : test.status === 'failed' ? (
                    <CircleX />
                  ) : (
                    <Clock3 />
                  )}
                </span>
                <span>
                  <strong>
                    {test.source === 'daily'
                      ? 'Teste automático'
                      : 'Teste manual'}
                  </strong>
                  <small>{formatDate(test.createdAt)}</small>
                </span>
                <span className="checkout-test-channels">
                  <i className={test.pushSent ? 'ok' : ''}>
                    Aplicativo: {test.pushSent ? 'enviado' : 'não enviado'}
                  </i>
                  <i className={test.telegramSent ? 'ok' : ''}>
                    Telegram: {test.telegramSent ? 'enviado' : 'não enviado'}
                  </i>
                </span>
              </article>
            ))}
            {!tests.length && (
              <div className="checkout-test-empty">
                Nenhum teste realizado ainda.
              </div>
            )}
          </div>
        </section>
      </div>
    </main>
  );
}
