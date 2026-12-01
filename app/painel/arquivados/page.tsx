import { cookies } from 'next/headers';
import { redirect } from 'next/navigation';
import Link from 'next/link';
import { listArchivedPages, listLinkDomains } from '@/db';
import { isValidSession, SESSION_COOKIE } from '@/lib/auth';
import { DashboardMenu } from '../dashboard-menu';
import { ArchivedPages } from './archived-pages';

export const dynamic = 'force-dynamic';

export default async function Page() {
  const jar = await cookies();
  if (!(await isValidSession(jar.get(SESSION_COOKIE)?.value)))
    redirect('/entrar');
  const [pages, domains] = await Promise.all([
    listArchivedPages(),
    listLinkDomains(),
  ]);
  return (
    <main className="dashboard-shell">
      <header className="dashboard-topbar">
        <Link href="/painel" className="brand-lockup">
          <span className="brand-mark">
            <img src="/clickatlas-logo.png" alt="" />
          </span>
          <strong>ClickAtlas</strong>
        </Link>
        <div className="topbar-controls">
          <Link href="/painel/operacao" className="topbar-link">
            Operação
          </Link>
          <DashboardMenu initialDomains={domains} period="today" />
        </div>
      </header>
      <ArchivedPages pages={pages} />
    </main>
  );
}
