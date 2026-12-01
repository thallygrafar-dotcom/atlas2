import { cookies } from 'next/headers';
import { redirect } from 'next/navigation';
import Link from 'next/link';
import { getDashboardData, listLinkDomains } from '@/db';
import { isValidSession, SESSION_COOKIE } from '@/lib/auth';
import { DashboardMenu } from '../dashboard-menu';
import { SalesHistory } from '../sales-history';

export const dynamic = 'force-dynamic';

export default async function SalesHistoryPage() {
  const cookieStore = await cookies();
  if (!(await isValidSession(cookieStore.get(SESSION_COOKIE)?.value))) {
    redirect('/entrar');
  }

  const [data, linkDomains] = await Promise.all([
    getDashboardData('all', false),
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

      <div className="dashboard-content sales-history-page">
        <section className="dashboard-intro">
          <div>
            <span className="section-kicker">Vendas</span>
            <h1>Histórico de vendas</h1>
            <p>Adicione, edite ou apague vendas registradas.</p>
          </div>
        </section>

        <SalesHistory sales={data.recentSales} profiles={data.profiles} />
      </div>
    </main>
  );
}
