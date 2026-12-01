'use client';

import { useRouter } from 'next/navigation';
import { useState } from 'react';
import { Pencil, Plus, Trash2, X } from 'lucide-react';
import type { ProfileMetrics, SaleRecord } from '@/db';

function formatMoney(value: number, currency = 'USD') {
  try {
    return new Intl.NumberFormat('pt-BR', {
      style: 'currency',
      currency,
    }).format(value);
  } catch {
    return `USD ${value.toLocaleString('pt-BR', { minimumFractionDigits: 2 })}`;
  }
}

function formatDate(value: string) {
  return new Intl.DateTimeFormat('pt-BR', {
    timeZone: 'America/Sao_Paulo',
    dateStyle: 'short',
    timeStyle: 'short',
  }).format(new Date(value));
}

function brazilLocalDateTime() {
  return new Date(Date.now() - 3 * 60 * 60 * 1000).toISOString().slice(0, 16);
}

function brazilDateTimeInput(value: string) {
  return new Date(new Date(value).getTime() - 3 * 60 * 60 * 1000)
    .toISOString()
    .slice(0, 16);
}

export function SalesHistory({
  sales,
  profiles,
}: {
  sales: SaleRecord[];
  profiles: ProfileMetrics[];
}) {
  const router = useRouter();
  const [deleting, setDeleting] = useState('');
  const [adding, setAdding] = useState(false);
  const [editing, setEditing] = useState<SaleRecord | null>(null);
  const [saving, setSaving] = useState(false);
  const [manualSale, setManualSale] = useState({
    orderId: '',
    profileId: '',
    amount: '',
    soldAt: brazilLocalDateTime(),
  });
  const [error, setError] = useState('');

  function openAddSale() {
    setManualSale({
      orderId: '',
      profileId: '',
      amount: '',
      soldAt: brazilLocalDateTime(),
    });
    setError('');
    setEditing(null);
    setAdding(true);
  }

  function openEditSale(sale: SaleRecord) {
    setManualSale({
      orderId: sale.orderId,
      profileId: sale.profileId,
      amount: String(sale.commission),
      soldAt: brazilDateTimeInput(sale.createdAt),
    });
    setError('');
    setAdding(false);
    setEditing(sale);
  }

  function closeSaleForm() {
    setAdding(false);
    setEditing(null);
    setError('');
  }

  async function saveSale(event: { preventDefault(): void }) {
    event.preventDefault();
    setSaving(true);
    setError('');
    try {
      const response = await fetch(
        editing ? `/api/sales/${editing.id}` : '/api/sales',
        {
          method: editing ? 'PUT' : 'POST',
          headers: { 'content-type': 'application/json' },
          body: JSON.stringify({
            ...manualSale,
            amount: Number(manualSale.amount),
          }),
        },
      );
      const body = (await response.json()) as { error?: string };
      if (!response.ok) {
        throw new Error(body.error || 'Não foi possível adicionar a venda.');
      }
      closeSaleForm();
      router.refresh();
    } catch (caught) {
      setError(
        caught instanceof Error
          ? caught.message
          : 'Não foi possível adicionar a venda.',
      );
    } finally {
      setSaving(false);
    }
  }

  async function removeSale(sale: SaleRecord) {
    const confirmed = window.confirm(
      `Apagar a venda ${sale.orderId} do painel e dos totais?`,
    );
    if (!confirmed) return;

    setDeleting(sale.id);
    setError('');
    try {
      const response = await fetch(`/api/sales/${sale.id}`, {
        method: 'DELETE',
      });
      const body = (await response.json()) as { error?: string };
      if (!response.ok)
        throw new Error(body.error || 'Não foi possível apagar.');
      router.refresh();
    } catch (caught) {
      setError(
        caught instanceof Error ? caught.message : 'Não foi possível apagar.',
      );
    } finally {
      setDeleting('');
    }
  }

  return (
    <article className="sales-history-card">
      <div className="panel-heading">
        <div>
          <span className="section-kicker">Histórico</span>
          <h2>Vendas recebidas</h2>
          <p>As 100 vendas mais recentes, com edição e exclusão.</p>
        </div>
        <button className="primary-button" type="button" onClick={openAddSale}>
          <Plus /> Adicionar venda
        </button>
      </div>

      {error && <p className="sales-delete-error">{error}</p>}

      {sales.length ? (
        <div className="sales-table-scroll">
          <table className="sales-table">
            <thead>
              <tr>
                <th>Data</th>
                <th>Página</th>
                <th>Pedido</th>
                <th>Tipo</th>
                <th>Valor</th>
                <th aria-label="Ações" />
              </tr>
            </thead>
            <tbody>
              {sales.map((sale) => (
                <tr key={sale.id}>
                  <td>{formatDate(sale.createdAt)}</td>
                  <td>
                    <strong>{sale.profileName}</strong>
                    <small>
                      {sale.facebookProfile}
                      {sale.profileSubid ? ` · ${sale.profileSubid}` : ''}
                    </small>
                  </td>
                  <td className="sales-order-id">{sale.orderId}</td>
                  <td>{sale.conversionType}</td>
                  <td className="sales-value">
                    {formatMoney(sale.commission, sale.currency)}
                  </td>
                  <td>
                    <div className="sale-actions">
                      <button
                        className="edit-sale-button"
                        type="button"
                        onClick={() => openEditSale(sale)}
                        title="Editar venda"
                        aria-label={`Editar venda ${sale.orderId}`}
                      >
                        <Pencil /> Editar
                      </button>
                      <button
                        className="delete-sale-button"
                        type="button"
                        disabled={deleting === sale.id}
                        onClick={() => removeSale(sale)}
                        title="Apagar venda"
                        aria-label={`Apagar venda ${sale.orderId}`}
                      >
                        <Trash2 />
                        {deleting === sale.id ? 'Apagando…' : 'Apagar'}
                      </button>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : (
        <div className="sales-history-empty">Nenhuma venda cadastrada.</div>
      )}

      {(adding || editing) && (
        <div
          className="modal-backdrop"
          role="presentation"
          onMouseDown={(event) => {
            if (event.target === event.currentTarget) closeSaleForm();
          }}
        >
          <div
            className="modal-card manual-sale-card"
            role="dialog"
            aria-modal="true"
            aria-labelledby="manual-sale-title"
          >
            <div className="modal-heading">
              <div>
                <span className="section-kicker">Histórico</span>
                <h2 id="manual-sale-title">
                  {editing ? 'Editar venda' : 'Adicionar venda anterior'}
                </h2>
              </div>
              <button type="button" onClick={closeSaleForm} aria-label="Fechar">
                <X />
              </button>
            </div>
            <form className="profile-form" onSubmit={saveSale}>
              <label>
                <span>Número do pedido</span>
                <input
                  required
                  value={manualSale.orderId}
                  onChange={(event) =>
                    setManualSale((current) => ({
                      ...current,
                      orderId: event.target.value,
                    }))
                  }
                  placeholder="Ex.: 114258"
                />
              </label>
              <label>
                <span>Página</span>
                <select
                  value={manualSale.profileId}
                  onChange={(event) =>
                    setManualSale((current) => ({
                      ...current,
                      profileId: event.target.value,
                    }))
                  }
                >
                  <option value="">Página não identificada</option>
                  {profiles.map((profile) => (
                    <option value={profile.id} key={profile.id}>
                      {profile.facebookProfile} — {profile.name}
                    </option>
                  ))}
                </select>
              </label>
              <div className="form-grid two-columns">
                <label>
                  <span>Valor da comissão (US$)</span>
                  <input
                    required
                    type="number"
                    min="0"
                    step="0.01"
                    value={manualSale.amount}
                    onChange={(event) =>
                      setManualSale((current) => ({
                        ...current,
                        amount: event.target.value,
                      }))
                    }
                    placeholder="0,00"
                  />
                </label>
                <label>
                  <span>Data e hora da venda</span>
                  <input
                    required
                    type="datetime-local"
                    value={manualSale.soldAt}
                    onChange={(event) =>
                      setManualSale((current) => ({
                        ...current,
                        soldAt: event.target.value,
                      }))
                    }
                  />
                </label>
              </div>
              {error && <p className="form-error">{error}</p>}
              <div className="modal-actions">
                <button
                  className="secondary-button"
                  type="button"
                  onClick={closeSaleForm}
                >
                  Cancelar
                </button>
                <button
                  className="primary-button"
                  type="submit"
                  disabled={saving}
                >
                  {saving
                    ? 'Salvando…'
                    : editing
                      ? 'Salvar alterações'
                      : 'Adicionar venda'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </article>
  );
}
