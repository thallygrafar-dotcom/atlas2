'use client';
import {
  operationBI,
  operationOverview,
  type OperationState,
  type OpsProfile,
} from '@/lib/operations-model';
import './bi.css';
const dateLabel = (day: string) =>
  new Date(`${day}T12:00:00Z`).toLocaleDateString('pt-BR', {
    day: '2-digit',
    month: '2-digit',
  });
const weekdays = ['seg', 'ter', 'qua', 'qui', 'sex', 'sáb', 'dom'];
function Bars({
  items,
  today,
  color,
}: {
  items: { day: string; value: number }[];
  today: string;
  color: string;
}) {
  const max = Math.max(1, ...items.map((d) => d.value));
  return (
    <div
      className="ops-bi-bars"
      style={{ '--bi-color': color } as React.CSSProperties}
      role="img"
      aria-label={items
        .map((d) => `${dateLabel(d.day)}: ${d.value}`)
        .join('; ')}
    >
      {items.map((d, i) => (
        <div key={d.day} className={d.day === today ? 'is-today' : ''}>
          <span className="ops-bi-bar-number">{d.value}</span>
          <div className="ops-bi-bar-track">
            <i
              style={{
                height: `${d.value ? Math.max(4, (d.value / max) * 100) : 2}%`,
              }}
            />
          </div>
          <small>{weekdays[i]}</small>
          <span className="ops-bi-bar-date">{dateLabel(d.day)}</span>
        </div>
      ))}
    </div>
  );
}
export function OperationBI({
  state,
  profiles,
  allProfiles,
  week,
  today,
}: {
  state: OperationState;
  profiles: OpsProfile[];
  allProfiles: OpsProfile[];
  week: string;
  today: string;
}) {
  const b = operationBI(state, profiles, week, today);
  const overview = operationOverview(state, allProfiles);
  const percent = b.planned ? Math.round((b.posted / b.planned) * 100) : 0;
  const previousPercent = b.previousPlanned
    ? Math.round((b.previousPosted / b.previousPlanned) * 100)
    : 0;
  const delta = b.posted - b.previousPosted;
  return (
    <div className="ops-bi">
      <div className="ops-bi-section-label">
        <strong>VISÃO GERAL DA OPERAÇÃO</strong>
        <span>Totais atuais · páginas arquivadas ficam de fora</span>
      </div>
      <div className="ops-bi-overview">
        <article>
          <span>Total de páginas</span>
          <strong>{overview.totalPages}</strong>
          <small>
            {overview.registered} no painel · {overview.stockPages} no estoque
          </small>
        </article>
        <article>
          <span>Páginas na Grade</span>
          <strong>{overview.operationPages}</strong>
          <small>{overview.outsideGrade} fora da Grade</small>
        </article>
        <article>
          <span>Perfis responsáveis</span>
          <strong>{overview.ownersCount}</strong>
          <small>Responsáveis no painel e no estoque</small>
        </article>
        <article>
          <span>Páginas em estoque</span>
          <strong>{overview.stockPages}</strong>
          <small>Aguardando entrada em operação</small>
        </article>
        <article>
          <span>Vídeos em estoque</span>
          <strong>{overview.videoInventory}</strong>
          <small>Disponíveis, ainda fora da Grade</small>
        </article>
      </div>
      <section
        className="ops-bi-owner-summary"
        aria-label="Páginas por responsável"
      >
        <header>
          <h3>Páginas por responsável</h3>
          <span>
            Cadastros do painel e páginas em estoque são contados separadamente.
          </span>
        </header>
        <div className="ops-bi-owner-scroll">
          <table>
            <thead>
              <tr>
                <th>Perfil responsável</th>
                <th>No painel</th>
                <th>Na Grade</th>
                <th>Em estoque</th>
              </tr>
            </thead>
            <tbody>
              {overview.owners.map((row) => (
                <tr key={row.name}>
                  <th scope="row">{row.name}</th>
                  <td>{row.registered}</td>
                  <td>{row.operation}</td>
                  <td>{row.stock}</td>
                </tr>
              ))}
            </tbody>
            <tfoot>
              <tr>
                <th>Total</th>
                <td>{overview.registered}</td>
                <td>{overview.operationPages}</td>
                <td>{overview.stockPages}</td>
              </tr>
            </tfoot>
          </table>
        </div>
        {!overview.owners.length && (
          <p className="ops-bi-note">
            Nenhuma página cadastrada no painel ou no estoque.
          </p>
        )}
      </section>
      <div className="ops-bi-section-label">
        <strong>HOJE · {dateLabel(today)}</strong>
        <span>Nas {b.pages} páginas da Grade</span>
      </div>
      <div className="ops-bi-today">
        <article className="todo">
          <strong>{b.toProduceToday}</strong>
          <span>a produzir hoje</span>
          <small>
            {b.today.noReference} sem referência · {b.today.problem} com
            problema
          </small>
        </article>
        <article className="ready">
          <strong>{b.today.ready}</strong>
          <span>prontos a postar hoje</span>
          <small>Marcados como Pronto na Grade</small>
        </article>
        <article className="posted">
          <strong>{b.today.posted}</strong>
          <span>postados hoje</span>
          <small>de {b.today.planned} postagens previstas</small>
        </article>
      </div>
      <div className="ops-bi-layout">
        <article className="ops-bi-card ops-bi-execution">
          <header>
            <h3>Execução da semana</h3>
            <span>
              {dateLabel(week)} a {dateLabel(b.days[6].day)}
            </span>
          </header>
          <div className="ops-bi-execution-main">
            <div
              className="ops-bi-ring"
              style={{
                background: `conic-gradient(#2fc79c ${percent}%, var(--border) 0)`,
              }}
            >
              <span>{percent}%</span>
            </div>
            <div>
              <p className="ops-bi-large">
                {b.posted}
                <small> de {b.planned}</small>
              </p>
              <span>postagens concluídas</span>
              <p
                className={`ops-bi-comparison ${delta >= 0 ? 'positive' : 'negative'}`}
              >
                {delta > 0 ? '+' : ''}
                {delta} <span>vs. semana anterior ({previousPercent}%)</span>
              </p>
            </div>
          </div>
          <Bars
            items={b.days.map((d) => ({ day: d.day, value: d.posted }))}
            today={today}
            color="#2fc79c"
          />
          <p className="ops-bi-note">
            Comparação entre semanas completas. A semana atual ainda está em
            andamento. “Sem vídeo” fica fora das postagens previstas.
          </p>
        </article>
        <article className="ops-bi-card">
          <header>
            <h3>Produção</h3>
            <span>na semana selecionada</span>
          </header>
          <p className="ops-bi-large purple">
            {b.produced}
            <small> vídeos produzidos</small>
          </p>
          <Bars
            items={b.production.map((d) => ({ day: d.day, value: d.quantity }))}
            today={today}
            color="#a394f4"
          />
          <dl className="ops-bi-facts">
            <div>
              <dt>Melhor dia da semana</dt>
              <dd>
                {b.record
                  ? `${b.record.quantity} em ${dateLabel(b.record.day)}`
                  : 'Sem produção registrada'}
              </dd>
            </div>
            <div>
              <dt>Em estoque</dt>
              <dd>{b.inventory}</dd>
            </div>
          </dl>
          <p className="ops-bi-note">
            Produção registrada das referências usadas por essas páginas na
            semana. O estoque dessas referências é compartilhado.
          </p>
        </article>
      </div>
      <div className="ops-bi-week-summary">
        <article>
          <strong>{b.ready}</strong>
          <span>prontos na semana</span>
        </article>
        <article>
          <strong>{b.todo + b.problem}</strong>
          <span>pendentes na semana</span>
        </article>
        <article>
          <strong>{b.noReference}</strong>
          <span>sem referência</span>
        </article>
        <article>
          <strong>{b.empty}</strong>
          <span>vagas sem vídeo</span>
        </article>
      </div>
      {!b.pages && (
        <p className="ops-bi-note">
          Nenhuma página corresponde aos filtros. Limpe os filtros para ver toda
          a operação.
        </p>
      )}
    </div>
  );
}
