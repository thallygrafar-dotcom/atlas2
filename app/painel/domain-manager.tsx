'use client';

import { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import { Globe2, Plus, Trash2, X } from 'lucide-react';
import type { LinkDomain } from '@/db';

export function DomainManager({
  initialDomains,
}: {
  initialDomains: LinkDomain[];
}) {
  const [mounted, setMounted] = useState(false);
  const [open, setOpen] = useState(false);
  const [domains, setDomains] = useState(initialDomains);
  const [hostname, setHostname] = useState('');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => setMounted(true), []);

  async function create(event: { preventDefault(): void }) {
    event.preventDefault();
    setSaving(true);
    setError('');
    try {
      const response = await fetch('/api/domains', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ hostname }),
      });
      const result = (await response.json()) as {
        domain?: LinkDomain;
        error?: string;
      };
      if (!response.ok || !result.domain) {
        throw new Error(
          result.error || 'Não foi possível cadastrar o domínio.',
        );
      }
      setDomains((current) =>
        [...current, result.domain as LinkDomain].sort((a, b) =>
          a.hostname.localeCompare(b.hostname),
        ),
      );
      setHostname('');
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : String(cause));
    } finally {
      setSaving(false);
    }
  }

  async function remove(domain: LinkDomain) {
    if (!window.confirm(`Remover o domínio “${domain.hostname}”?`)) return;
    setError('');
    const response = await fetch(`/api/domains/${domain.id}`, {
      method: 'DELETE',
    });
    const result = (await response.json()) as { error?: string };
    if (!response.ok) {
      setError(result.error || 'Não foi possível remover o domínio.');
      return;
    }
    setDomains((current) => current.filter((item) => item.id !== domain.id));
  }

  return (
    <>
      <button
        className="installation-button"
        type="button"
        onClick={() => setOpen(true)}
      >
        <Globe2 /> Domínios
      </button>

      {open &&
        mounted &&
        createPortal(
          <div
            className="modal-backdrop domain-backdrop"
            role="presentation"
            onMouseDown={(event) => {
              if (event.target === event.currentTarget) setOpen(false);
            }}
          >
            <div
              className="modal-card domain-manager-card"
              role="dialog"
              aria-modal="true"
              aria-labelledby="domain-manager-title"
            >
              <div className="modal-heading">
                <div>
                  <span className="section-kicker">Links públicos</span>
                  <h2 id="domain-manager-title">Domínios</h2>
                </div>
                <button
                  type="button"
                  onClick={() => setOpen(false)}
                  aria-label="Fechar"
                >
                  <X />
                </button>
              </div>

              <div className="domain-manager-body">
                <div className="installation-callout">
                  <strong>Primeiro conecte o domínio na Hostinger.</strong>
                  <p>
                    Depois cadastre-o aqui. O ClickAtlas usará esse domínio
                    apenas no link que você envia ao visitante; o painel
                    continua em clickatlas.com.br.
                  </p>
                </div>

                <form className="domain-form" onSubmit={create}>
                  <label>
                    <span>Novo domínio</span>
                    <input
                      required
                      value={hostname}
                      onChange={(event) => setHostname(event.target.value)}
                      placeholder="Ex.: novidades-saude.com"
                    />
                  </label>
                  <button
                    className="primary-button"
                    type="submit"
                    disabled={saving}
                  >
                    <Plus /> {saving ? 'Adicionando…' : 'Adicionar'}
                  </button>
                </form>

                {error && <p className="form-error">{error}</p>}

                <div className="domain-list">
                  {domains.map((domain) => (
                    <article key={domain.id}>
                      <span>
                        <Globe2 />
                        <b>{domain.hostname}</b>
                        <small>
                          https://{domain.hostname}/?subid=subid-da-pagina
                        </small>
                      </span>
                      <button
                        type="button"
                        onClick={() => remove(domain)}
                        aria-label={`Remover ${domain.hostname}`}
                      >
                        <Trash2 />
                      </button>
                    </article>
                  ))}
                  {!domains.length && (
                    <p className="domain-empty">
                      Nenhum domínio público cadastrado ainda.
                    </p>
                  )}
                </div>
              </div>
            </div>
          </div>,
          document.body,
        )}
    </>
  );
}
