'use client';

import { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import { Globe2, X } from 'lucide-react';

type Country = { country: string; visitors: number };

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

export function ReportCountryModal({
  pageName,
  countries,
}: {
  pageName: string;
  countries: Country[];
}) {
  const [open, setOpen] = useState(false);

  useEffect(() => {
    if (!open) return;
    const closeOnEscape = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setOpen(false);
    };
    document.addEventListener('keydown', closeOnEscape);
    return () => document.removeEventListener('keydown', closeOnEscape);
  }, [open]);

  const total = countries.reduce((sum, country) => sum + country.visitors, 0);

  return (
    <>
      <button
        className="report-country-button"
        type="button"
        onClick={() => setOpen(true)}
      >
        <Globe2 /> Países
        <span>{countries.length}</span>
      </button>

      {open &&
        createPortal(
          <div
            className="report-country-backdrop"
            role="presentation"
            onMouseDown={(event) => {
              if (event.target === event.currentTarget) setOpen(false);
            }}
          >
            <section
              className="report-country-modal"
              role="dialog"
              aria-modal="true"
              aria-labelledby="report-country-title"
            >
              <header>
                <div>
                  <span className="section-kicker">Geografia</span>
                  <h2 id="report-country-title">
                    Países ·{' '}
                    <span className="report-sensitive">{pageName}</span>
                  </h2>
                  <p>
                    {total.toLocaleString('pt-BR')} acesso(s) identificado(s)
                  </p>
                </div>
                <button
                  type="button"
                  aria-label="Fechar países"
                  onClick={() => setOpen(false)}
                >
                  <X />
                </button>
              </header>

              <div className="report-country-list">
                {countries.map((country) => {
                  const rate = total ? (country.visitors / total) * 100 : 0;
                  return (
                    <article key={country.country}>
                      <b>{countryFlag(country.country)}</b>
                      <span>
                        <strong>{countryName(country.country)}</strong>
                        <i>
                          {rate.toLocaleString('pt-BR', {
                            maximumFractionDigits: 1,
                          })}
                          % dos acessos
                        </i>
                      </span>
                      <em>{country.visitors.toLocaleString('pt-BR')}</em>
                    </article>
                  );
                })}
                {!countries.length && (
                  <div className="report-country-empty">
                    Nenhum país identificado no período.
                  </div>
                )}
              </div>
            </section>
          </div>,
          document.body,
        )}
    </>
  );
}
