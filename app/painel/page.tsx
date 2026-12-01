import { cookies } from 'next/headers';
import { redirect } from 'next/navigation';
import Link from 'next/link';
import {
  ArrowRight,
  BadgeDollarSign,
  MonitorPlay,
  ShoppingCart,
  Trophy,
  Users,
  WalletCards,
} from 'lucide-react';
import { getDashboardData, listLinkDomains, listSavedProducts } from '@/db';
import { isValidSession, SESSION_COOKIE } from '@/lib/auth';
import { parsePeriod, type PeriodKey } from '@/lib/period';
import { ProfileManager } from './profile-manager';
import { DashboardMenu } from './dashboard-menu';
import { getUsdBrlQuote } from '@/lib/exchange-rate';
import { RevenueChart } from './revenue-chart';
import { DismissableDetails } from './dismissable-details';
import { CountriesOverview } from './countries-overview';

export const dynamic = 'force-dynamic';

const periods: Array<[PeriodKey, string]> = [
  ['today', 'Hoje'],
  ['yesterday', 'Ontem'],
  ['7d', '7 dias'],
  ['30d', '30 dias'],
];

function formatNumber(value: number) {
  return value.toLocaleString('pt-BR');
}

function formatMoney(value: number, currency: 'USD' | 'BRL') {
  return new Intl.NumberFormat('pt-BR', {
    style: 'currency',
    currency,
  }).format(value);
}

function formatRate(value: number, total: number) {
  const rate = total ? (value / total) * 100 : 0;
  return `${rate.toLocaleString('pt-BR', { maximumFractionDigits: 1 })}%`;
}

type PageProps = {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
};

export default async function DashboardPage({ searchParams }: PageProps) {
  const cookieStore = await cookies();
  if (!(await isValidSession(cookieStore.get(SESSION_COOKIE)?.value))) {
    redirect('/entrar');
  }

  const query = await searchParams;
  const period = parsePeriod(
    typeof query.period === 'string' ? query.period : null,
  );
  const from = typeof query.from === 'string' ? query.from : '';
  const to = typeof query.to === 'string' ? query.to : '';
  const [data, linkDomains, products, usdBrlQuote] = await Promise.all([
    getDashboardData(period, false, { from, to }),
    listLinkDomains(),
    listSavedProducts(),
    getUsdBrlQuote(),
  ]);
  const usdBrlRate = usdBrlQuote.rate;
  const summary = data.summary;
  const periodLabel =
    period === 'custom' && from && to
      ? `${from.split('-').reverse().join('/')} a ${to.split('-').reverse().join('/')}`
      : (periods.find(([key]) => key === period)?.[1] ?? 'Hoje');
  const comparisonLabel =
    period === 'today'
      ? 'vs. ontem'
      : period === 'yesterday'
        ? 'vs. dia anterior'
        : 'vs. período anterior';

  return (
    <main className="dashboard-shell">
      <header className="dashboard-topbar dashboard-topbar-with-operation">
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
          <span
            className="usd-rate"
            title={`Fonte: ${usdBrlQuote.source}${usdBrlQuote.date ? ` · referência ${usdBrlQuote.date.split('-').reverse().join('/')}` : ''}${usdBrlQuote.stale ? ' · última cotação disponível' : ''}`}
          >
            <span className="usd-rate-label">USD:</span>
            <strong>
              {usdBrlRate
                ? usdBrlRate.toLocaleString('pt-BR', {
                    minimumFractionDigits: 4,
                    maximumFractionDigits: 4,
                  })
                : 'indisponível'}
            </strong>
          </span>
          <Link className="operation-shortcut" href="/painel/operacao">
            Operação
          </Link>
          <DashboardMenu initialDomains={linkDomains} period={period} />
        </div>
      </header>

      <div className="dashboard-content">
        <section className="dashboard-intro">
          <div>
            <span className="section-kicker">Visão geral</span>
            <h1>Visão geral da operação</h1>
            <p>
              Resultados consolidados de todas as páginas no período
              selecionado.
            </p>
          </div>
          <div className="intro-period-filter">
            <PeriodFilters period={period} from={from} to={to} />
          </div>
        </section>

        <MobilePeriodSummary
          summary={summary}
          comparison={data.comparison}
          comparisonLabel={comparisonLabel}
          periodLabel={periodLabel}
          usdBrlRate={usdBrlRate}
        />

        <DashboardFunnel
          summary={summary}
          comparison={data.comparison}
          comparisonLabel={comparisonLabel}
          periodLabel={periodLabel}
          usdBrlRate={usdBrlRate}
        />

        <SalesOverview
          days={data.monthlySales}
          sales={data.monthlySalesTotal}
          commission={data.monthlyCommissionTotal}
          usdBrlRate={usdBrlRate}
        />

        <TrafficOverview points={data.trafficSeries} />
        <section className="ranking-countries-row">
          <SellingProfiles sellers={data.monthlySellers} />
          <CountriesOverview countries={data.topCountries} />
        </section>
        <UnattributedAccesses accesses={data.unattributedAccesses} />

        <ProfileManager
          profiles={[...data.profiles, ...data.archivedProfiles]}
          linkDomains={linkDomains}
          products={products}
          period={period}
          periodLabel={periodLabel}
          from={from}
          to={to}
          usdBrlRate={usdBrlRate}
        />
      </div>
    </main>
  );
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
  if (code.toUpperCase() === 'XX') return 'Não identificado';
  try {
    return (
      new Intl.DisplayNames(['pt-BR'], { type: 'region' }).of(
        code.toUpperCase(),
      ) ?? code
    );
  } catch {
    return code;
  }
}

function TrafficOverview({
  points,
}: {
  points: Awaited<ReturnType<typeof getDashboardData>>['trafficSeries'];
}) {
  return (
    <section className="traffic-overview" aria-label="Movimento do funil">
      <TrafficChart
        icon={<Users />}
        kicker="Audiência"
        title="Visitantes"
        detail="Bridge Pages abertas no período"
        points={points.map((point) => ({
          ...point,
          amount: point.visitors,
        }))}
      />
      <TrafficChart
        icon={<MonitorPlay />}
        kicker="Passagem"
        title="Pessoas que foram para a VSL"
        detail="Cliques que avançaram da Bridge Page"
        points={points.map((point) => ({ ...point, amount: point.vsl }))}
        vsl
      />
    </section>
  );
}

function TrafficChart({
  icon,
  kicker,
  title,
  detail,
  points,
  vsl = false,
}: {
  icon: React.ReactNode;
  kicker: string;
  title: string;
  detail: React.ReactNode;
  points: Array<{ key: string; label: string; amount: number }>;
  vsl?: boolean;
}) {
  const total = points.reduce((sum, point) => sum + point.amount, 0);
  const maximum = Math.max(1, ...points.map((point) => point.amount));
  const tickEvery = Math.max(1, Math.ceil(points.length / 10));

  return (
    <article className={`traffic-chart-card${vsl ? ' vsl' : ''}`}>
      <div className="panel-heading traffic-heading">
        <div className="traffic-heading-main">
          <span className="traffic-total-icon">{icon}</span>
          <div>
            <span className="section-kicker">{kicker}</span>
            <h2>{title}</h2>
            <p>{detail}</p>
          </div>
        </div>
        <strong className="traffic-total">{formatNumber(total)}</strong>
      </div>
      <div className="traffic-bars" aria-label={`${title} por período`}>
        {points.map((point, index) => (
          <div
            className="traffic-bar-column"
            key={point.key}
            title={`${point.label}: ${formatNumber(point.amount)}`}
          >
            <span>{point.amount || ''}</span>
            <i
              className={point.amount ? '' : 'empty'}
              style={{
                height: `${Math.max(3, (point.amount / maximum) * 100)}%`,
              }}
            />
            <small>
              {index % tickEvery === 0 || index === points.length - 1
                ? point.label
                : ''}
            </small>
          </div>
        ))}
      </div>
    </article>
  );
}

function UnattributedAccesses({
  accesses,
}: {
  accesses: Awaited<
    ReturnType<typeof getDashboardData>
  >['unattributedAccesses'];
}) {
  return (
    <details
      className="unattributed-accesses-card"
      id="acessos-sem-subid"
      aria-label="Acessos sem SubID"
    >
      <summary className="unattributed-summary">
        <div>
          <span className="section-kicker">Rastreamento</span>{' '}
          <strong>Acessos sem SubID</strong>
          <small>Visitantes sem identificação na URL — clique para ver</small>
        </div>
        <b className="unattributed-total">{formatNumber(accesses.length)}</b>
      </summary>
      {accesses.length ? (
        <div className="unattributed-table-wrap">
          <table className="unattributed-table">
            <thead>
              <tr>
                <th>Visitante</th>
                <th>Data e hora</th>
                <th>País</th>
              </tr>
            </thead>
            <tbody>
              {accesses.map((access) => (
                <tr key={access.clickId}>
                  <td>
                    <code>#{access.clickId.slice(0, 10)}</code>
                  </td>
                  <td>
                    {new Intl.DateTimeFormat('pt-BR', {
                      dateStyle: 'short',
                      timeStyle: 'short',
                      timeZone: 'America/Sao_Paulo',
                    }).format(new Date(access.firstSeenAt))}
                  </td>
                  <td>
                    {countryFlag(access.country)} {countryName(access.country)}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : (
        <div className="countries-overview-empty">
          Nenhum acesso sem SubID neste período.
        </div>
      )}
    </details>
  );
}

function PeriodFilters({
  period,
  from,
  to,
}: {
  period: PeriodKey;
  from: string;
  to: string;
}) {
  return (
    <nav className="period-tabs" aria-label="Período">
      {periods.map(([key, label]) => (
        <Link
          className={period === key ? 'active' : ''}
          href={`/painel?period=${key}`}
          scroll={false}
          key={key}
        >
          {label}
        </Link>
      ))}
      <DismissableDetails className="custom-period" open={period === 'custom'}>
        <summary className={period === 'custom' ? 'active' : ''}>
          Personalizado
        </summary>
        <form className="custom-period-form" action="/painel" method="get">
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
  );
}

function DashboardFunnel({
  summary,
  comparison,
  comparisonLabel,
  periodLabel,
  usdBrlRate,
}: {
  summary: Awaited<ReturnType<typeof getDashboardData>>['summary'];
  comparison: Awaited<ReturnType<typeof getDashboardData>>['comparison'];
  comparisonLabel: string;
  periodLabel: string;
  usdBrlRate: number;
}) {
  return (
    <section className="overview-funnel" aria-label="Funil geral da operação">
      <OverviewStage
        icon={<Users />}
        label="Bridge Page"
        value={summary.bridgeViews}
        previousValue={comparison?.bridgeViews}
        comparisonLabel={comparisonLabel}
        detail="visitantes únicos"
        tone="blue"
      />
      <OverviewConnector
        label="Passagem"
        amount={summary.bridgeToVsl}
        denominator={summary.bridgeViews}
      />
      <OverviewStage
        icon={<MonitorPlay />}
        label="VSL"
        value={summary.bridgeToVsl}
        previousValue={comparison?.bridgeToVsl}
        comparisonLabel={comparisonLabel}
        detail="VSL"
        tone="purple"
      />
      <OverviewConnector
        label="Chegaram ao checkout"
        amount={summary.checkouts}
        denominator={summary.bridgeToVsl}
      />
      <OverviewStage
        icon={<ShoppingCart />}
        label="Checkout"
        value={summary.checkouts}
        previousValue={comparison?.checkouts}
        comparisonLabel={comparisonLabel}
        detail="checkout confirmado"
        tone="orange"
      />
      <OverviewConnector
        label="Conversão"
        amount={summary.sales}
        denominator={summary.checkouts}
      />
      <div className="overview-sales-group" aria-label="Venda e faturamento">
        <OverviewStage
          icon={<WalletCards />}
          label="Venda"
          value={summary.sales}
          previousValue={comparison?.sales}
          comparisonLabel={comparisonLabel}
          detail={`venda confirmada · ${periodLabel.toLowerCase()}`}
          tone="green"
        />
        <OverviewRevenueStage
          commission={summary.commission}
          previousCommission={comparison?.commission}
          comparisonLabel={comparisonLabel}
          periodLabel={periodLabel}
          usdBrlRate={usdBrlRate}
        />
      </div>
    </section>
  );
}

function OverviewRevenueStage({
  commission,
  previousCommission,
  comparisonLabel,
  periodLabel,
  usdBrlRate,
}: {
  commission: number;
  previousCommission?: number;
  comparisonLabel: string;
  periodLabel: string;
  usdBrlRate: number;
}) {
  return (
    <article className="overview-stage revenue">
      <span className="overview-stage-title">
        <BadgeDollarSign />
        <b>Faturamento</b>
      </span>
      <strong>{formatMoney(commission, 'USD')}</strong>
      <PeriodComparison
        current={commission}
        previous={previousCommission}
        label={comparisonLabel}
        dark
      />
      <small>
        {usdBrlRate
          ? `≈ ${formatMoney(commission * usdBrlRate, 'BRL')}`
          : 'Cotação indisponível'}
        {' · '}
        {periodLabel.toLowerCase()}
      </small>
    </article>
  );
}

function MobilePeriodSummary({
  summary,
  comparison,
  comparisonLabel,
  periodLabel,
  usdBrlRate,
}: {
  summary: Awaited<ReturnType<typeof getDashboardData>>['summary'];
  comparison: Awaited<ReturnType<typeof getDashboardData>>['comparison'];
  comparisonLabel: string;
  periodLabel: string;
  usdBrlRate: number;
}) {
  const metrics = [
    ['Visitantes', summary.bridgeViews, comparison?.bridgeViews, 'blue'],
    ['VSL', summary.bridgeToVsl, comparison?.bridgeToVsl, 'purple'],
    ['Checkouts', summary.checkouts, comparison?.checkouts, 'orange'],
    ['Vendas', summary.sales, comparison?.sales, 'green'],
  ] as const;

  return (
    <section
      className="mobile-period-summary"
      aria-label={`Resumo do período: ${periodLabel}`}
    >
      {metrics.map(([label, value, previousValue, tone]) => (
        <article key={label} className={`mobile-period-card ${tone}`}>
          <small>{label}</small>
          <strong>{formatNumber(value)}</strong>
          <PeriodComparison
            current={value}
            previous={previousValue}
            label={comparisonLabel}
            compact
          />
        </article>
      ))}
      <article className="mobile-period-revenue">
        <span>
          <small>Faturamento · {periodLabel}</small>
          <strong>{formatMoney(summary.commission, 'USD')}</strong>
          <PeriodComparison
            current={summary.commission}
            previous={comparison?.commission}
            label={comparisonLabel}
            compact
            dark
          />
        </span>
        <em>
          {usdBrlRate
            ? `≈ ${formatMoney(summary.commission * usdBrlRate, 'BRL')}`
            : 'Cotação indisponível'}
        </em>
      </article>
    </section>
  );
}

function OverviewStage({
  icon,
  label,
  value,
  previousValue,
  comparisonLabel,
  detail,
  tone,
}: {
  icon: React.ReactNode;
  label: string;
  value: number;
  previousValue?: number;
  comparisonLabel: string;
  detail: string;
  tone: string;
}) {
  return (
    <article className={`overview-stage ${tone}`}>
      <span className="overview-stage-title">
        {icon}
        <b>{label}</b>
      </span>
      <strong>{formatNumber(value)}</strong>
      <PeriodComparison
        current={value}
        previous={previousValue}
        label={comparisonLabel}
      />
      <small>{detail}</small>
    </article>
  );
}

function PeriodComparison({
  current,
  previous,
  label,
  compact = false,
  dark = false,
}: {
  current: number;
  previous?: number;
  label: string;
  compact?: boolean;
  dark?: boolean;
}) {
  if (previous === undefined) return null;
  const change = previous
    ? ((current - previous) / previous) * 100
    : current
      ? 100
      : 0;
  const tone = change > 0 ? 'up' : change < 0 ? 'down' : 'neutral';
  const formatted = Math.abs(change).toLocaleString('pt-BR', {
    maximumFractionDigits: 0,
  });

  return (
    <span
      className={`period-comparison ${tone}${compact ? ' compact' : ''}${dark ? ' dark' : ''}`}
      title={`${formatNumber(previous)} no período anterior`}
    >
      <b>
        {change > 0 ? '+' : change < 0 ? '−' : ''}
        {formatted}%
      </b>
      <small>{label}</small>
    </span>
  );
}

function OverviewConnector({
  label,
  amount,
  denominator,
}: {
  label: string;
  amount: number;
  denominator: number;
}) {
  const escaped = Math.max(denominator - amount, 0);
  return (
    <div className="overview-connector">
      <span>
        <ArrowRight />
      </span>
      <strong>
        {label}: {formatRate(amount, denominator)}
      </strong>
      <small>
        {formatNumber(amount)} passaram · {formatNumber(escaped)} fuga
      </small>
    </div>
  );
}

function SalesOverview({
  days,
  sales,
  commission,
  usdBrlRate,
}: {
  days: Array<{ date: string; day: number; sales: number; commission: number }>;
  sales: number;
  commission: number;
  usdBrlRate: number;
}) {
  const maximum = Math.max(1, ...days.map((day) => day.sales));

  return (
    <section className="sales-overview" aria-label="Painel de vendas">
      <article className="sales-chart-card">
        <div className="panel-heading">
          <div>
            <span className="section-kicker">Vendas</span>
            <h2>Vendas do mês</h2>
          </div>
          <div className="month-totals">
            <strong>{formatNumber(sales)} vendas</strong>
            <span>{formatMoney(commission, 'USD')}</span>
          </div>
        </div>
        <div className="monthly-bars" aria-label="Vendas por dia do mês">
          {days.map((day) => (
            <div
              className="monthly-bar-column"
              key={day.date}
              title={`Dia ${day.day}: ${day.sales} venda(s) · ${formatMoney(day.commission, 'USD')}`}
            >
              <span>{day.sales || ''}</span>
              <i
                style={{
                  height: `${Math.max(3, (day.sales / maximum) * 100)}%`,
                }}
              />
              <small>{day.day}</small>
            </div>
          ))}
        </div>
      </article>

      <RevenueChart days={days} usdBrlRate={usdBrlRate} />
    </section>
  );
}

function SellingProfiles({
  sellers,
}: {
  sellers: Awaited<ReturnType<typeof getDashboardData>>['monthlySellers'];
}) {
  return (
    <article className="selling-profiles-card">
      <div className="panel-heading">
        <div>
          <span className="section-kicker">Ranking</span>
          <h2>Páginas que estão vendendo</h2>
        </div>
        <Trophy />
      </div>
      {sellers.length ? (
        <div className="seller-list">
          {sellers.map((seller, index) => (
            <div className="seller-row" key={seller.id}>
              <b>{index + 1}</b>
              <span>
                <strong>{seller.name}</strong>
                <small>
                  {seller.facebookProfile} ·{' '}
                  {formatMoney(seller.commission, 'USD')}
                </small>
              </span>
              <em>{formatNumber(seller.sales)} vendas</em>
            </div>
          ))}
        </div>
      ) : (
        <div className="sales-empty">As vendas aparecerão aqui.</div>
      )}
    </article>
  );
}
