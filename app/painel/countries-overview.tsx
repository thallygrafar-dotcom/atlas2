'use client';

import { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import { Globe2, X } from 'lucide-react';

type CountryProfile = {
  id: string;
  name: string;
  facebookProfile: string;
  visitors: number;
  active: boolean;
};

type Country = {
  country: string;
  visitors: number;
  profiles: CountryProfile[];
};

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

function formatNumber(value: number) {
  return value.toLocaleString('pt-BR');
}

export function CountriesOverview({ countries }: { countries: Country[] }) {
  const [selectedCountry, setSelectedCountry] = useState<Country | null>(null);
  const maximum = Math.max(1, ...countries.map((country) => country.visitors));
  const total = countries.reduce((sum, country) => sum + country.visitors, 0);

  useEffect(() => {
    if (!selectedCountry) return;
    const previousOverflow = document.body.style.overflow;
    const closeOnEscape = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setSelectedCountry(null);
    };
    document.body.style.overflow = 'hidden';
    document.addEventListener('keydown', closeOnEscape);
    return () => {
      document.body.style.overflow = previousOverflow;
      document.removeEventListener('keydown', closeOnEscape);
    };
  }, [selectedCountry]);

  return (
    <section
      className="countries-overview-card"
      aria-label="Países dos visitantes"
    >
      <div className="panel-heading countries-overview-heading">
        <div>
          <span className="section-kicker">Geografia</span>
          <div className="country-heading-title">
            <h2>Principais países</h2>
            <span
              className="country-heading-help"
              tabIndex={0}
              aria-label="Soma dos visitantes de todas as páginas no período"
              data-tooltip="Soma dos visitantes de todas as páginas no período."
            >
              ?
            </span>
          </div>
        </div>
        <Globe2 />
      </div>

      {countries.length ? (
        <div className="countries-overview-grid">
          {countries.map((country) => {
            const percent = total ? (country.visitors / total) * 100 : 0;
            const name = countryName(country.country);
            return (
              <button
                className="country-overview-row"
                type="button"
                key={country.country}
                aria-label={`Ver perfis com acessos de ${name}`}
                onClick={() => setSelectedCountry(country)}
              >
                <span className="country-overview-flag">
                  {countryFlag(country.country)}
                </span>
                <span className="country-overview-info">
                  <strong>{name}</strong>
                  <span className="country-overview-bar">
                    <i
                      style={{
                        width: `${(country.visitors / maximum) * 100}%`,
                      }}
                    />
                  </span>
                </span>
                <em>{formatNumber(country.visitors)}</em>
                <small>
                  {percent.toLocaleString('pt-BR', {
                    maximumFractionDigits: 1,
                  })}
                  %
                </small>
              </button>
            );
          })}
        </div>
      ) : (
        <div className="countries-overview-empty">
          Os países aparecerão quando chegarem visitantes.
        </div>
      )}

      {selectedCountry &&
        createPortal(
          <div
            className="country-profiles-backdrop"
            role="presentation"
            onMouseDown={(event) => {
              if (event.target === event.currentTarget) {
                setSelectedCountry(null);
              }
            }}
          >
            <section
              className="country-profiles-modal"
              role="dialog"
              aria-modal="true"
              aria-labelledby="country-profiles-title"
            >
              <header>
                <div className="country-profiles-heading">
                  <b>{countryFlag(selectedCountry.country)}</b>
                  <span>
                    <small>Origem dos acessos</small>
                    <h2 id="country-profiles-title">
                      {countryName(selectedCountry.country)}
                    </h2>
                    <p>
                      {formatNumber(selectedCountry.visitors)} visitante(s) no
                      período selecionado
                    </p>
                  </span>
                </div>
                <button
                  type="button"
                  aria-label="Fechar perfis do país"
                  onClick={() => setSelectedCountry(null)}
                >
                  <X />
                </button>
              </header>

              <div className="country-profiles-list">
                {selectedCountry.profiles.map((profile, index) => {
                  const rate = selectedCountry.visitors
                    ? (profile.visitors / selectedCountry.visitors) * 100
                    : 0;
                  return (
                    <article key={`${profile.id}-${index}`}>
                      <b>{index + 1}</b>
                      <span>
                        <strong>{profile.name}</strong>
                        <small>Perfil: {profile.facebookProfile}</small>
                        {!profile.active && <i>Página desativada</i>}
                      </span>
                      <em>
                        {formatNumber(profile.visitors)}
                        <small>
                          {rate.toLocaleString('pt-BR', {
                            maximumFractionDigits: 1,
                          })}
                          %
                        </small>
                      </em>
                    </article>
                  );
                })}
              </div>
            </section>
          </div>,
          document.body,
        )}
    </section>
  );
}
