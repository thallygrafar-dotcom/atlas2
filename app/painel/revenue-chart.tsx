'use client';

import { useState } from 'react';

type RevenueDay = {
  date: string;
  day: number;
  commission: number;
};

function money(value: number, currency: 'USD' | 'BRL') {
  return new Intl.NumberFormat('pt-BR', {
    style: 'currency',
    currency,
  }).format(value);
}

export function RevenueChart({
  days,
  usdBrlRate,
}: {
  days: RevenueDay[];
  usdBrlRate: number;
}) {
  const [currency, setCurrency] = useState<'USD' | 'BRL'>('USD');
  const effectiveCurrency =
    currency === 'BRL' && !usdBrlRate ? 'USD' : currency;
  const multiplier = effectiveCurrency === 'BRL' ? usdBrlRate : 1;
  const values = days.map((day) => day.commission * multiplier);
  const maximum = Math.max(1, ...values);
  const total = values.reduce((sum, value) => sum + value, 0);

  return (
    <article className="revenue-chart-card">
      <div className="panel-heading">
        <div>
          <span className="section-kicker">Faturamento</span>
          <h2>Faturamento do mês</h2>
        </div>
        <div className="revenue-chart-controls">
          <strong>{money(total, effectiveCurrency)}</strong>
          <span className="currency-toggle" aria-label="Moeda do faturamento">
            <button
              className={currency === 'USD' ? 'active' : undefined}
              type="button"
              onClick={() => setCurrency('USD')}
            >
              USD
            </button>
            <button
              className={effectiveCurrency === 'BRL' ? 'active' : undefined}
              type="button"
              disabled={!usdBrlRate}
              title={!usdBrlRate ? 'Cotação indisponível' : undefined}
              onClick={() => setCurrency('BRL')}
            >
              R$
            </button>
          </span>
        </div>
      </div>
      <div
        className="monthly-bars revenue-bars"
        aria-label="Faturamento por dia"
      >
        {days.map((day, index) => {
          const value = values[index];
          return (
            <div
              className="monthly-bar-column"
              key={day.date}
              title={`Dia ${day.day}: ${money(value, effectiveCurrency)}`}
              aria-label={`Dia ${day.day}: ${money(value, effectiveCurrency)}`}
            >
              <i
                className={value ? '' : 'empty'}
                style={{ height: `${Math.max(3, (value / maximum) * 100)}%` }}
              />
              <small>{day.day}</small>
            </div>
          );
        })}
      </div>
    </article>
  );
}
