import { cookies } from 'next/headers';
import { redirect } from 'next/navigation';
import Link from 'next/link';
import { isValidSession, SESSION_COOKIE } from '@/lib/auth';
import { listProfiles, listLinkDomains, listSavedProducts } from '@/db';
import { operationProfileSales, readOperation } from '@/lib/operations-store';
import { getUsdBrlQuote } from '@/lib/exchange-rate';
import { DashboardMenu } from '../dashboard-menu';
import { OperationsWorkspace } from './workspace';
export const dynamic = 'force-dynamic';
export async function OperationsPage({
  mode = 'operation',
}: {
  mode?: 'operation' | 'stock' | 'finance';
}) {
  const jar = await cookies();
  if (!(await isValidSession(jar.get(SESSION_COOKIE)?.value)))
    redirect('/entrar');
  const [profiles, domains, data, quote, profileSales, products] = await Promise.all([
    listProfiles(true),
    listLinkDomains(),
    readOperation(),
    getUsdBrlQuote(),
    operationProfileSales(),
    listSavedProducts(),
  ]);
  return (
    <main className="dashboard-shell ops-root">
      <header className="dashboard-topbar">
        <Link
          href="/painel"
          className="brand-lockup"
          aria-label="Voltar ao painel"
        >
          <span className="brand-mark">
            <img src="/clickatlas-logo.png" alt="" />
          </span>
          <strong>ClickAtlas</strong>
        </Link>
        <div className="topbar-controls">
          <span
            className="usd-rate"
            title={`Fonte: ${quote.source}${quote.date ? ` · referência ${quote.date.split('-').reverse().join('/')}` : ''}${quote.stale ? ' · última cotação disponível' : ''}`}
          >
            <span className="usd-rate-label">USD:</span>
            <strong>
              {quote.rate
                ? quote.rate.toLocaleString('pt-BR', {
                    minimumFractionDigits: 4,
                    maximumFractionDigits: 4,
                  })
                : 'indisponível'}
            </strong>
          </span>
          <Link className="topbar-link topbar-panel-link" href="/painel">
            Painel
          </Link>
          <DashboardMenu initialDomains={domains} period="today" />
        </div>
      </header>
      <OperationsWorkspace
        initial={data}
        domains={domains.filter(d => d.active)}
        products={products}
        archivedPages={profiles.filter(p => !p.active).map(p => ({ id: p.id, name: p.name, facebookProfile: p.facebookProfile, subid: p.subid }))}
        profiles={profiles.filter(p => p.active).map((p) => ({
          id: p.id,
          subid: p.subid,
          linkDomainId: p.linkDomainId,
          name: p.name,
          facebookProfile: p.facebookProfile,
          niche: p.niche,
          offerName: p.offerName,
          active: p.active,
          verificationAt: p.verificationAt,
          messengerBlockedAt: p.messengerBlockedAt,
          zeroViewsAt: p.zeroViewsAt,
          sales: profileSales[p.id] || 0,
        }))}
        mode={mode}
        suggestedRate={quote.rate}
      />
    </main>
  );
}
export default OperationsPage;
