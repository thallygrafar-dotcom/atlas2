import { cookies } from 'next/headers';
import { redirect } from 'next/navigation';
import Link from 'next/link';
import { Database, ShoppingCart, WalletCards } from 'lucide-react';
import { getActivityData, listLinkDomains } from '@/db';
import { isValidSession, SESSION_COOKIE } from '@/lib/auth';
import { parsePeriod, type PeriodKey } from '@/lib/period';
import { DashboardMenu } from '../dashboard-menu';
import { DismissableDetails } from '../dismissable-details';

export const dynamic = 'force-dynamic';

const periods: Array<[PeriodKey, string]> = [
  ['today', 'Hoje'],
  ['yesterday', 'Ontem'],
  ['7d', '7 dias'],
  ['30d', '30 dias'],
  ['all', 'Tudo'],
];

function formatDate(value: string) {
  return new Intl.DateTimeFormat('pt-BR', {
    timeZone: 'America/Sao_Paulo',
    dateStyle: 'short',
    timeStyle: 'short',
  }).format(new Date(value));
}

function formatMoney(value: number, currency = 'USD') {
  try {
    return new Intl.NumberFormat('pt-BR', {
      style: 'currency',
      currency,
    }).format(value);
  } catch {
    return `${currency} ${value.toLocaleString('pt-BR', {
      minimumFractionDigits: 2,
      maximumFractionDigits: 2,
    })}`;
  }
}

function countryFlag(code: string) {
  if (!/^[A-Z]{2}$/i.test(code) || code.toUpperCase() === 'XX') return '🌐';
  return String.fromCodePoint(
    ...code
      .toUpperCase()
      .split('')
      .map((letter) => 127397 + letter.charCodeAt(0)),
  );
}

function countryName(code: string) {
  if (!/^[A-Z]{2}$/i.test(code) || code.toUpperCase() === 'XX') {
    return 'Não identificado';
  }
  try {
    return (
      new Intl.DisplayNames(['pt-BR'], { type: 'region' }).of(
        code.toUpperCase(),
      ) || code
    );
  } catch {
    return code;
  }
}

function sourceName(source: string) {
  return source === 'hw_affiliate' ? 'H&W Affiliate' : 'Plataforma';
}

export default async function DataPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const cookieStore = await cookies();
  if (!(await isValidSession(cookieStore.get(SESSION_COOKIE)?.value))) {
    redirect('/entrar');
  }

  const query = await searchParams;
  const rawPeriod = typeof query.period === 'string' ? query.period : '30d';
  const period = parsePeriod(rawPeriod);
  const from = typeof query.from === 'string' ? query.from : '';
  const to = typeof query.to === 'string' ? query.to : '';
  const [data, linkDomains] = await Promise.all([
    getActivityData(period, { from, to }),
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
          <DashboardMenu initialDomains={linkDomains} period={period} />
        </div>
      </header>

      <div className="dashboard-content data-page">
        <section className="dashboard-intro data-intro">
          <div>
            <span className="section-kicker">Dados</span>
            <h1>Checkouts e vendas</h1>
            <p>Todos os eventos recebidos das plataformas.</p>
          </div>
          <nav className="period-tabs" aria-label="Período dos dados">
            {periods.map(([key, label]) => (
              <Link
                className={period === key ? 'active' : ''}
                href={`/painel/dados?period=${key}`}
                scroll={false}
                key={key}
              >
                {label}
              </Link>
            ))}
            <DismissableDetails
              className="custom-period"
              open={period === 'custom'}
            >
              <summary className={period === 'custom' ? 'active' : ''}>
                Personalizado
              </summary>
              <form
                className="custom-period-form"
                action="/painel/dados"
                method="get"
              >
                <input type="hidden" name="period" value="custom" />
                <label>
                  <span>De</span>
                  <input type="date" name="from" defaultValue={from} required />
                </label>
                <label>
                  <span>Até</span>
                  <input type="date" name="to" defaultValue={to} required />
                </label>
                <button type="submit">Aplicar período</button>
              </form>
            </DismissableDetails>
          </nav>
        </section>

        <section className="data-summary" aria-label="Resumo dos dados">
          <span>
            <Database /> {data.checkouts.length + data.sales.length} registros
          </span>
          <span>{data.checkouts.length} checkouts</span>
          <span>{data.sales.length} vendas</span>
        </section>

        <section className="data-grid">
          <article className="data-card checkout-data-card">
            <div className="panel-heading">
              <div>
                <span className="section-kicker">Checkout</span>
                <h2>Checkouts recebidos</h2>
                <p>{data.checkouts.length} registro(s) no período.</p>
              </div>
              <ShoppingCart />
            </div>
            <div className="data-table-scroll">
              <table className="data-table">
                <thead>
                  <tr>
                    <th>Data</th>
                    <th>Página</th>
                    <th>Produto</th>
                    <th>País</th>
                    <th>Origem</th>
                    <th>Atlas</th>
                  </tr>
                </thead>
                <tbody>
                  {data.checkouts.map((checkout) => (
                    <tr key={checkout.id}>
                      <td>{formatDate(checkout.createdAt)}</td>
                      <td>
                        <strong>{checkout.profileName}</strong>
                        <small>{checkout.facebookProfile}</small>
                      </td>
                      <td>
                        {checkout.productName ||
                          checkout.productCode ||
                          'Não informado'}
                      </td>
                      <td>
                        {countryFlag(checkout.country)}{' '}
                        {countryName(checkout.country)}
                      </td>
                      <td>{sourceName(checkout.source)}</td>
                      <td>
                        <code title={checkout.clickId}>
                          {checkout.clickId.slice(0, 12)}
                        </code>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
              {!data.checkouts.length && (
                <div className="data-empty">Nenhum checkout no período.</div>
              )}
            </div>
          </article>

          <article className="data-card sale-data-card">
            <div className="panel-heading">
              <div>
                <span className="section-kicker">Venda</span>
                <h2>Vendas recebidas</h2>
                <p>{data.sales.length} registro(s) no período.</p>
              </div>
              <WalletCards />
            </div>
            <div className="data-table-scroll">
              <table className="data-table">
                <thead>
                  <tr>
                    <th>Data</th>
                    <th>Página</th>
                    <th>Pedido</th>
                    <th>Produto</th>
                    <th>País</th>
                    <th>Comissão</th>
                    <th>Status</th>
                    <th>Origem</th>
                  </tr>
                </thead>
                <tbody>
                  {data.sales.map((sale) => (
                    <tr key={sale.id}>
                      <td>{formatDate(sale.createdAt)}</td>
                      <td>
                        <strong>{sale.profileName}</strong>
                        <small>{sale.facebookProfile}</small>
                      </td>
                      <td className="data-order-id">{sale.orderId}</td>
                      <td>{sale.productName || 'Não informado'}</td>
                      <td>
                        {countryFlag(sale.country)} {countryName(sale.country)}
                      </td>
                      <td className="data-value">
                        {formatMoney(sale.commission, sale.currency)}
                      </td>
                      <td>{sale.orderStatus}</td>
                      <td>{sourceName(sale.source)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
              {!data.sales.length && (
                <div className="data-empty">Nenhuma venda no período.</div>
              )}
            </div>
          </article>
        </section>
      </div>
    </main>
  );
}
