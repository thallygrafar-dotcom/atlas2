import { cookies } from 'next/headers';
import { redirect } from 'next/navigation';
import Link from 'next/link';
import {
  BarChart3,
  FileBarChart,
  MonitorPlay,
  Search,
  ShoppingCart,
  TrendingDown,
  TrendingUp,
  Users,
  WalletCards,
} from 'lucide-react';
import { getReportData, listLinkDomains, type PageReport } from '@/db';
import { isValidSession, SESSION_COOKIE } from '@/lib/auth';
import { parsePeriod, type PeriodKey } from '@/lib/period';
import { DashboardMenu } from '../dashboard-menu';
import { DismissableDetails } from '../dismissable-details';
import { ReportCountryModal } from './report-country-modal';
import { ReportPrivacyToggle } from './report-privacy-toggle';

export const dynamic = 'force-dynamic';

const periods: Array<[PeriodKey, string]> = [
  ['7d', '7 dias'],
  ['30d', '30 dias'],
];

function formatNumber(value: number) {
  return value.toLocaleString('pt-BR');
}

function formatRate(value: number) {
  return `${value.toLocaleString('pt-BR', { maximumFractionDigits: 1 })}%`;
}

function getChartAxis(maximum: number) {
  const rawStep = Math.max(1, Math.ceil(maximum / 4));
  if (rawStep < 10) {
    return {
      maximum: rawStep * 4,
      ticks: [4, 3, 2, 1, 0].map((level) => level * rawStep),
    };
  }

  const magnitude = 10 ** Math.floor(Math.log10(rawStep));
  const normalized = rawStep / magnitude;
  const factor = [1, 1.5, 2, 2.5, 3, 4, 5, 7.5, 10].find(
    (candidate) => candidate >= normalized,
  )!;
  const step = factor * magnitude;

  return {
    maximum: step * 4,
    ticks: [4, 3, 2, 1, 0].map((level) => level * step),
  };
}

function reportSummary(pages: PageReport[]) {
  return pages.reduce(
    (summary, page) => ({
      pages: summary.pages + 1,
      visitors: summary.visitors + page.visitors,
      passage: summary.passage + page.passage,
      checkouts: summary.checkouts + page.checkouts,
      sales: summary.sales + page.sales,
    }),
    { pages: 0, visitors: 0, passage: 0, checkouts: 0, sales: 0 },
  );
}

export default async function ReportPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const cookieStore = await cookies();
  if (!(await isValidSession(cookieStore.get(SESSION_COOKIE)?.value))) {
    redirect('/entrar');
  }

  const query = await searchParams;
  const parsedPeriod = parsePeriod(
    typeof query.period === 'string' ? query.period : '30d',
  );
  const period: PeriodKey = ['7d', '30d', 'custom'].includes(parsedPeriod)
    ? parsedPeriod
    : '30d';
  const from = typeof query.from === 'string' ? query.from : '';
  const to = typeof query.to === 'string' ? query.to : '';
  const search = typeof query.q === 'string' ? query.q.trim() : '';
  const [data, linkDomains] = await Promise.all([
    getReportData(period, { from, to }),
    listLinkDomains(),
  ]);
  const normalizedSearch = search.toLocaleLowerCase('pt-BR');
  const pages = normalizedSearch
    ? data.pages.filter((page) =>
        [
          page.name,
          page.niche,
          page.offerName,
          page.facebookProfile,
          ...page.tags,
        ].some((value) =>
          value.toLocaleLowerCase('pt-BR').includes(normalizedSearch),
        ),
      )
    : data.pages;
  const summary = normalizedSearch ? reportSummary(pages) : data.summary;
  const periodLabel =
    period === 'custom' && from && to
      ? `${from.split('-').reverse().join('/')} a ${to.split('-').reverse().join('/')}`
      : (periods.find(([key]) => key === period)?.[1] ?? '30 dias');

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

      <div className="dashboard-content report-page">
        <section className="dashboard-intro report-intro">
          <div>
            <span className="section-kicker">Relatório</span>
            <h1>Desempenho página por página</h1>
            <p>
              Visitantes, passagem, checkouts, vendas e os melhores e piores
              dias de cada página.
            </p>
          </div>
          <div className="report-intro-actions">
            <ReportPrivacyToggle />
            <nav className="period-tabs" aria-label="Período do relatório">
              {periods.map(([key, label]) => (
                <Link
                  className={period === key ? 'active' : ''}
                  href={`/painel/relatorio?period=${key}`}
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
                  action="/painel/relatorio"
                  method="get"
                >
                  <input type="hidden" name="period" value="custom" />
                  <label>
                    <span>De</span>
                    <input
                      type="date"
                      name="from"
                      defaultValue={from}
                      required
                    />
                  </label>
                  <label>
                    <span>Até</span>
                    <input type="date" name="to" defaultValue={to} required />
                  </label>
                  <button type="submit">Aplicar período</button>
                </form>
              </DismissableDetails>
            </nav>
          </div>
        </section>

        <section className="report-summary" aria-label="Resumo do relatório">
          <ReportSummaryMetric
            icon={<FileBarChart />}
            label="Páginas"
            value={summary.pages}
          />
          <ReportSummaryMetric
            icon={<Users />}
            label="Visitantes"
            value={summary.visitors}
          />
          <ReportSummaryMetric
            icon={<MonitorPlay />}
            label="Passagens"
            value={summary.passage}
          />
          <ReportSummaryMetric
            icon={<ShoppingCart />}
            label="Checkouts"
            value={summary.checkouts}
          />
          <ReportSummaryMetric
            icon={<WalletCards />}
            label="Vendas"
            value={summary.sales}
          />
        </section>

        <form className="report-search" action="/painel/relatorio" method="get">
          <input type="hidden" name="period" value={period} />
          {from && <input type="hidden" name="from" value={from} />}
          {to && <input type="hidden" name="to" value={to} />}
          <Search />
          <input
            type="search"
            name="q"
            defaultValue={search}
            placeholder="Buscar página, produto, perfil ou tag"
            aria-label="Buscar no relatório"
          />
          <button type="submit">Buscar</button>
          {search && (
            <Link href={`/painel/relatorio?period=${period}`}>Limpar</Link>
          )}
        </form>

        <div className="report-section-heading">
          <div>
            <span className="section-kicker">{periodLabel}</span>
            <h2>
              <span className="report-sensitive">
                {formatNumber(pages.length)}
              </span>{' '}
              página(s) no relatório
            </h2>
          </div>
          <span className="report-criterion">
            Melhor/pior dia pela quantidade de visitantes
          </span>
        </div>

        <section className="report-grid">
          {pages.map((page) => (
            <PageReportCard page={page} key={page.id} />
          ))}
          {!pages.length && (
            <div className="report-empty">
              <BarChart3 />
              <strong>Nenhuma página encontrada</strong>
              <span>Ajuste a busca ou o período do relatório.</span>
            </div>
          )}
        </section>
      </div>
    </main>
  );
}

function ReportSummaryMetric({
  icon,
  label,
  value,
}: {
  icon: React.ReactNode;
  label: string;
  value: number;
}) {
  return (
    <article>
      <span>{icon}</span>
      <div>
        <small>{label}</small>
        <strong className="report-sensitive">{formatNumber(value)}</strong>
      </div>
    </article>
  );
}

function PageReportCard({ page }: { page: PageReport }) {
  return (
    <article className="page-report-card">
      <header>
        <div className="page-report-title">
          <span className="section-kicker report-sensitive">
            {page.facebookProfile}
          </span>
          <h2 className="page-report-name">
            <i
              className={`profile-niche-badge niche-${page.niche.toLowerCase()}`}
            >
              {page.niche}
            </i>
            <span className="report-sensitive">{page.name}</span>
          </h2>
          <div>
            <b className="report-sensitive">
              {page.offerName || 'Produto não informado'}
            </b>
            {page.tags.map((tag) => (
              <i key={tag}>{tag}</i>
            ))}
          </div>
        </div>
        <ReportCountryModal pageName={page.name} countries={page.countries} />
      </header>

      <section className="page-report-metrics">
        <span>
          <small>Visitantes</small>
          <strong>{formatNumber(page.visitors)}</strong>
        </span>
        <span>
          <small>Passagem</small>
          <strong>{formatNumber(page.passage)}</strong>
          <em>{formatRate(page.passageRate)}</em>
        </span>
        <span>
          <small>Checkouts</small>
          <strong>{formatNumber(page.checkouts)}</strong>
        </span>
        <span>
          <small>Vendas</small>
          <strong>{formatNumber(page.sales)}</strong>
        </span>
      </section>

      <ReportChart page={page} />

      <section className="report-day-insights">
        <DayInsight type="best" day={page.bestDay} />
        <DayInsight type="worst" day={page.worstDay} />
      </section>
    </article>
  );
}

function ReportChart({ page }: { page: PageReport }) {
  const maximum = Math.max(
    1,
    ...page.days.flatMap((day) => [day.visitors, day.passage]),
  );
  const axis = getChartAxis(maximum);

  return (
    <section className="page-report-chart">
      <header>
        <div>
          <span className="report-legend visitors">Visitantes</span>
          <span className="report-legend passage">Passagem</span>
        </div>
        <small>Desempenho diário</small>
      </header>
      <div className="report-chart-body">
        <div className="report-y-axis" aria-hidden="true">
          {axis.ticks.map((tick) => (
            <span key={tick}>{formatNumber(tick)}</span>
          ))}
        </div>
        <div className="report-chart-plot">
          <div className="report-grid-lines" aria-hidden="true">
            {axis.ticks.map((tick) => (
              <span key={tick} />
            ))}
          </div>
          <div
            className="report-bars"
            aria-label={`Gráfico de ${page.name}`}
            style={{
              gridTemplateColumns: `repeat(${Math.max(page.days.length, 1)}, minmax(8px, 1fr))`,
            }}
          >
            {page.days.map((day, index) => {
              const showLabel =
                page.days.length <= 7 ||
                index === 0 ||
                index === page.days.length - 1 ||
                index % 5 === 0;
              return (
                <div
                  className="report-bar-column"
                  key={day.date}
                  title={`${day.label}: ${day.visitors} visitantes · ${day.passage} passagens (${formatRate(day.passageRate)})`}
                >
                  <span>
                    <i
                      className="visitors"
                      style={{
                        height: `${Math.max(day.visitors ? 5 : 1, (day.visitors / axis.maximum) * 100)}%`,
                      }}
                    />
                    <i
                      className="passage"
                      style={{
                        height: `${Math.max(day.passage ? 5 : 1, (day.passage / axis.maximum) * 100)}%`,
                      }}
                    />
                  </span>
                  <small>{showLabel ? day.label : ''}</small>
                </div>
              );
            })}
          </div>
        </div>
      </div>
    </section>
  );
}

function DayInsight({
  type,
  day,
}: {
  type: 'best' | 'worst';
  day: PageReport['bestDay'];
}) {
  const best = type === 'best';
  return (
    <article className={best ? 'best' : 'worst'}>
      <span>{best ? <TrendingUp /> : <TrendingDown />}</span>
      <div>
        <small>{best ? 'Melhor dia' : 'Pior dia'}</small>
        {day ? (
          <>
            <strong>{day.label}</strong>
            <em>
              {formatNumber(day.visitors)} visitantes ·{' '}
              {formatNumber(day.passage)} passaram (
              {formatRate(day.passageRate)})
            </em>
          </>
        ) : (
          <strong>Sem acessos</strong>
        )}
      </div>
    </article>
  );
}
