'use client';

import { useEffect, useRef, useState, type FormEvent } from 'react';
import { archiveReasons } from '@/lib/archive-reasons';

export function ArchiveReasonDialog({
  page,
  editing = false,
  owner,
  onClose,
  onSaved,
}: {
  page: { id: string; name: string; reason?: string; detail?: string };
  editing?: boolean;
  owner?: { name: string; count: number };
  onClose: () => void;
  onSaved: () => void;
}) {
  const dialog = useRef<HTMLDialogElement>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  useEffect(() => {
    dialog.current?.showModal();
  }, []);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy) return;
    const fields = new FormData(event.currentTarget);
    const archive = {
      reason: fields.get('reason'),
      detail: fields.get('detail'),
    };
    setBusy(true);
    setError('');
    try {
      const response = await fetch(owner ? "/api/profiles/archive-owner" : `/api/profiles/${page.id}`, {
        method: owner ? 'POST' : editing ? 'PATCH' : 'DELETE',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify(owner ? { ...archive, owner: owner.name, expectedCount: owner.count } : editing ? { archiveReason: archive } : archive),
      });
      if (!response.ok) {
        const data = await response.json().catch(() => null);
        throw new Error(
          data?.error || 'Não foi possível salvar. Tente novamente.',
        );
      }
      onSaved();
    } catch (cause) {
      setError(
        cause instanceof Error ? cause.message : 'Não foi possível salvar.',
      );
    } finally {
      setBusy(false);
    }
  }

  return (
    <dialog
      ref={dialog}
      className="archive-reason-dialog"
      aria-labelledby="archive-reason-heading"
      onCancel={(event) => {
        event.preventDefault();
        if (!busy) onClose();
      }}
    >
      <form onSubmit={submit}>
        <h2 id="archive-reason-heading">
          {owner ? 'Arquivar perfil' : editing ? 'Editar motivo' : 'Arquivar página'}
        </h2>
        <p>{owner ? `${owner.name}: ${owner.count} página(s) serão arquivadas na grade e no painel. O histórico será preservado.` : page.name}</p>
        <label>
          Motivo
          <select name="reason" defaultValue={page.reason || ''} required>
            <option value="" disabled>
              Selecione um motivo
            </option>
            {archiveReasons.map((reason) => (
              <option key={reason}>{reason}</option>
            ))}
          </select>
        </label>
        <label>
          Detalhe opcional
          <textarea
            name="detail"
            defaultValue={page.detail || ''}
            maxLength={500}
            rows={3}
          />
        </label>
        {error && (
          <p role="alert" className="form-error">
            {error}
          </p>
        )}
        <div className="archive-reason-actions">
          <button type="button" disabled={busy} onClick={onClose}>
            Cancelar
          </button>
          <button type="submit" disabled={busy}>
            {busy ? 'Salvando…' : editing ? 'Salvar motivo' : owner ? 'Arquivar perfil' : 'Arquivar página'}
          </button>
        </div>
      </form>
    </dialog>
  );
}
