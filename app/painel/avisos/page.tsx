import { cookies } from 'next/headers';
import { redirect } from 'next/navigation';
import Link from 'next/link';
import { BellRing, Globe2, MonitorPlay, TriangleAlert } from 'lucide-react';
import { getDashboardData, listLinkDomains, type ProfileMetrics } from '@/db';
import { isValidSession, SESSION_COOKIE } from '@/lib/auth';
import { parsePeriod, type PeriodKey } from '@/lib/period';
import { DashboardMenu } from '../dashboard-menu';

export const dynamic = 'force-dynamic';

const periods: Array<[PeriodKey, string]> = [
  ['today', 'Hoje'],
  ['yesterday', 'Ontem'],
  ['7d', '7 dias'],
  ['30d', '30 dias'],
];

type Notice = {
  key: string;
  kind: 'access' | 'vsl' | 'country';
  profile: ProfileMetrics;
  title: string;
  detail: string;
  critical?: boolean;
};

function noticesFor(profile: ProfileMetrics): Notice[] {
  if (!profile.active) return [];
  const notices: Notice[] = [];

  if (profile.bridgeViews < 5) {
    notices.push({
      key: `${profile.id}-access`,
      kind: 'access',
      profile,
      title: 'Pouco acesso',
      detail: `${profile.bridgeViews} visitante(s) no período.`,
    });
  }

  if (profile.bridgeViews >= 10 && profile.passageRate < 25) {
    notices.push({
      key: `${profile.id}-vsl`,
      kind: 'vsl',
      profile,
      title: 'Muitos visitantes e pouca ida à VSL',
      detail: `${profile.bridgeViews} visitantes, mas somente ${profile.bridgeToVsl} avançaram (${profile.passageRate.toLocaleString('pt-BR', { maximumFractionDigits: 1 })}%).`,
      critical: true,
    });
  }

  const identified = profile.countries
    .filter(({ country }) => country !== 'XX')
    .reduce((sum, { visitors }) => sum + visitors, 0);
  const outsideUs = profile.countries
    .filter(({ country }) => !['US', 'XX'].includes(country.toUpperCase()))
    .reduce((sum, { visitors }) => sum + visitors, 0);
  const outsideRate = identified ? (outsideUs / identified) * 100 : 0;

  if (identified >= 5 && outsideRate >= 30) {
    notices.push({
      key: `${profile.id}-country`,
      kind: 'country',
      profile,
      title: 'Muitos acessos fora dos Estados Unidos',
      detail: `${outsideRate.toLocaleString('pt-BR', { maximumFractionDigits: 1 })}% dos acessos identificados vieram de outros países.`,
      critical: true,
    });
  }

  return notices;
}

function NoticeIcon({ kind }: { kind: Notice['kind'] }) {
  if (kind === 'country') return <Globe2 />;
  if (kind === 'vsl') return <MonitorPlay />;
  return <TriangleAlert />;
}

export default async function NoticesPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const cookieStore = await cookies();
  if (!(await isValidSession(cookieStore.get(SESSION_COOKIE)?.value))) {
    redirect('/entrar');
  }

  const query = await searchParams;
  const period = parsePeriod(
    typeof query.period === 'string' ? query.period : null,
  );
  const [data, linkDomains] = await Promise.all([
    getDashboardData(period, false),
    listLinkDomains(),
  ]);
  const notices = data.profiles
    .flatMap(noticesFor)
    .sort((a, b) => Number(Boolean(b.critical)) - Number(Boolean(a.critical)));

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
          <nav className="period-tabs" aria-label="Período dos avisos">
            {periods.map(([key, label]) => (
              <Link
                className={period === key ? 'active' : ''}
                href={`/painel/avisos?period=${key}`}
                scroll={false}
                key={key}
              >
                {label}
              </Link>
            ))}
          </nav>
          <DashboardMenu initialDomains={linkDomains} period={period} />
        </div>
      </header>

      <div className="dashboard-content notices-page">
        <section className="dashboard-intro">
          <div>
            <span className="section-kicker">Monitoramento</span>
            <h1>Avisos</h1>
            <p>Pontos que precisam de atenção no período selecionado.</p>
          </div>
          <span className="status-pill">
            <BellRing /> {notices.length} aviso(s)
          </span>
        </section>

        <section className="notices-grid">
          {notices.map((notice) => (
            <article
              className={`notice-card${notice.critical ? ' critical' : ''}`}
              key={notice.key}
            >
              <span className="notice-icon">
                <NoticeIcon kind={notice.kind} />
              </span>
              <div>
                <small>{notice.profile.facebookProfile}</small>
                <h2>{notice.profile.name}</h2>
                <strong>{notice.title}</strong>
                <p>{notice.detail}</p>
                {!!notice.profile.tags.length && (
                  <span className="profile-tags">
                    {notice.profile.tags.map((tag) => (
                      <i key={tag}>{tag}</i>
                    ))}
                  </span>
                )}
              </div>
            </article>
          ))}

          {!notices.length && (
            <div className="notices-empty">
              <BellRing />
              <strong>Nenhum aviso neste período</strong>
              <span>Os indicadores estão dentro dos limites definidos.</span>
            </div>
          )}
        </section>
      </div>
    </main>
  );
}
