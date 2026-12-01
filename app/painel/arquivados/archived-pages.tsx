'use client';

import { useEffect, useRef, useState } from 'react';
import { RotateCcw } from 'lucide-react';
import { useRouter } from 'next/navigation';
import type { listArchivedPages } from '@/db';
import { missingArchiveReason } from '@/lib/archive-reasons';
import { ArchiveReasonDialog } from '../archive-reason-dialog';

type Page = Awaited<ReturnType<typeof listArchivedPages>>[number];
const dateKey = new Intl.DateTimeFormat('en-CA', {
  timeZone: 'America/Sao_Paulo',
  year: 'numeric',
  month: '2-digit',
  day: '2-digit',
});
const dateLabel = new Intl.DateTimeFormat('pt-BR', {
  timeZone: 'America/Sao_Paulo',
  dateStyle: 'short',
});

export function ArchivedPages({ pages }: { pages: Page[] }) {
  const router = useRouter();
  const [owner, setOwner] = useState('');
  const [from, setFrom] = useState('');
  const [to, setTo] = useState('');
  const [editing, setEditing] = useState<Page | null>(null);
  const [restoring, setRestoring] = useState<{ page?: Page; owner?: string; count: number } | null>(null);
  const [message, setMessage] = useState('');
  const ownerCount = owner ? pages.filter(page => page.owner === owner).length : 0;
  const owners = [...new Set(pages.map((page) => page.owner))].sort((a, b) =>
    a.localeCompare(b, 'pt-BR'),
  );
  const groups = new Map<string, Page[]>();
  for (const page of pages) {
    if (owner && page.owner !== owner) continue;
    const day = page.archivedAt
      ? dateKey.format(new Date(page.archivedAt))
      : '';
    if ((from || to) && (!day || (from && day < from) || (to && day > to)))
      continue;
    const reason = page.reason || missingArchiveReason;
    const group = groups.get(reason) || [];
    group.push(page);
    groups.set(reason, group);
  }
  const ranked = [...groups].sort(
    ([reasonA, a], [reasonB, b]) =>
      b.length - a.length || reasonA.localeCompare(reasonB, 'pt-BR'),
  );
  const count = ranked.reduce((total, [, group]) => total + group.length, 0);

  return (
    <section className="archive-report">
      <h1>Páginas arquivadas</h1>
      <p>
        {count} de {pages.length} páginas arquivadas
      </p>
      <div className="archive-filters">
        <label>
          Perfil responsável
          <select
            value={owner}
            onChange={(event) => setOwner(event.target.value)}
          >
            <option value="">Todos os perfis</option>
            {owners.map((name) => (
              <option key={name}>{name}</option>
            ))}
          </select>
        </label>
        <label>
          De
          <input
            type="date"
            value={from}
            max={to || undefined}
            onChange={(event) => setFrom(event.target.value)}
          />
        </label>
        <label>
          Até
          <input
            type="date"
            value={to}
            min={from || undefined}
            onChange={(event) => setTo(event.target.value)}
          />
        </label>
      </div>
      {owner && ownerCount > 0 && <div className="archive-owner-restore">
        <button type="button" className="archive-restore-button" onClick={() => setRestoring({ owner, count: ownerCount })}><RotateCcw aria-hidden="true" /> Reativar perfil · {ownerCount} {ownerCount === 1 ? 'página' : 'páginas'}</button>
        {(from || to) && <small>Reativa todas as páginas arquivadas deste perfil, incluindo as que estão fora do período filtrado.</small>}
      </div>}
      {message && <p role="status">{message}</p>}
      {(from || to) && (
        <p>
          Arquivamentos sem data registrada ficam fora do filtro por período.
        </p>
      )}
      {ranked.length === 0 && <p>Nenhuma página arquivada neste filtro.</p>}
      {ranked.map(([reason, group]) => (
        <details className="archive-group" key={reason}>
          <summary>
            <strong>{reason}</strong>
            <span>
              {group.length} {group.length === 1 ? 'página' : 'páginas'}
            </span>
          </summary>
          <ul>
            {group.map((page) => (
              <li key={page.id}>
                <div>
                  <strong>{page.name}</strong>
                  <p>
                    {page.owner} ·{' '}
                    {page.archivedAt
                      ? dateLabel.format(new Date(page.archivedAt))
                      : 'Data não registrada'}
                  </p>
                  {page.detail && (
                    <p className="archive-detail">{page.detail}</p>
                  )}
                </div>
                <div className="archive-page-actions">
                  <button type="button" onClick={() => setEditing(page)}>{page.reason ? 'Editar motivo' : 'Informar motivo'}</button>
                  <button type="button" className="archive-restore-button" onClick={() => setRestoring({ page, count: 1 })}><RotateCcw aria-hidden="true" /> Reativar</button>
                </div>
              </li>
            ))}
          </ul>
        </details>
      ))}
      {restoring && <RestoreDialog target={restoring} onClose={() => setRestoring(null)} onSaved={() => {
        setMessage(restoring.owner ? `Perfil reativado: ${restoring.count} páginas voltaram ao painel.` : `${restoring.page?.name} reativada.`);
        if (restoring.owner) setOwner('');
        setRestoring(null);
        router.refresh();
      }} />}
      {editing && (
        <ArchiveReasonDialog
          editing
          page={editing}
          onClose={() => setEditing(null)}
          onSaved={() => {
            setEditing(null);
            router.refresh();
          }}
        />
      )}
    </section>
  );
}

function RestoreDialog({ target, onClose, onSaved }: {
  target: { page?: Page; owner?: string; count: number };
  onClose: () => void; onSaved: () => void;
}) {
  const dialog = useRef<HTMLDialogElement>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  useEffect(() => { dialog.current?.showModal(); }, []);
  async function restore() {
    if (busy) return;
    setBusy(true); setError('');
    try {
      const response = await fetch(target.owner ? '/api/profiles/restore-owner' : `/api/profiles/${target.page!.id}`, {
        method: target.owner ? 'POST' : 'PATCH', headers: { 'content-type': 'application/json' },
        body: JSON.stringify(target.owner ? { owner: target.owner, expectedCount: target.count } : { active: true }),
      });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || 'Não foi possível reativar.');
      onSaved();
    } catch (cause) { setError(cause instanceof Error ? cause.message : 'Não foi possível reativar.'); }
    finally { setBusy(false); }
  }
  return <dialog ref={dialog} className="archive-reason-dialog" aria-labelledby="restore-title" onCancel={event => { event.preventDefault(); if (!busy) onClose(); }}>
    <form onSubmit={event => { event.preventDefault(); void restore(); }}>
      <h2 id="restore-title">{target.owner ? 'Reativar perfil?' : 'Reativar página?'}</h2>
      <p>{target.owner ? <>Reativar todas as <strong>{target.count} páginas arquivadas</strong> de <strong>{target.owner}</strong>?</> : <>Reativar <strong>{target.page?.name}</strong>, do perfil <strong>{target.page?.owner}</strong>?</>}</p>
      <p>Os mesmos cadastros voltam ao painel. Links, SubIDs, produtos e histórico são preservados. A rotina na Grade volta a valer a partir de hoje, sem cobrar postagens anteriores.</p>
      {error && <p role="alert">{error}</p>}
      <div className="archive-reason-actions">
        <button type="button" disabled={busy} onClick={onClose}>Cancelar</button>
        <button type="submit" disabled={busy} className="archive-restore-button">{busy ? 'Reativando…' : 'Confirmar reativação'}</button>
      </div>
    </form>
  </dialog>;
}
