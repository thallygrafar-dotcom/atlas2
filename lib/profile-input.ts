import { normalizeSlug, validHttpUrl } from '@/lib/config';
import type { ProducerLink, ProfileInput } from '@/db';

function text(value: unknown) {
  return typeof value === 'string' ? value : '';
}

function tags(value: unknown) {
  const items = Array.isArray(value) ? value : text(value).split(',');
  return Array.from(
    new Set(
      items
        .filter((item): item is string => typeof item === 'string')
        .map((item) => item.trim())
        .filter(Boolean),
    ),
  ).slice(0, 20);
}

function producerLinks(
  value: unknown,
  fallbackUrl: string,
  fallbackProduct: string,
) {
  const items = Array.isArray(value) ? value : [];
  const parsed: ProducerLink[] = items
    .slice(0, 10)
    .map((item, index) => {
      const entry = (item ?? {}) as Record<string, unknown>;
      return {
        label: String.fromCharCode(65 + index),
        productName: text(entry.productName).trim() || `Produto ${index + 1}`,
        url: text(entry.url).trim(),
        weight: Number(entry.weight),
      };
    })
    .filter((item) => item.url || item.weight || item.productName);

  if (!parsed.length && fallbackUrl) {
    return [
      {
        label: 'A',
        productName: fallbackProduct || 'Oferta',
        url: fallbackUrl,
        weight: 100,
      },
    ];
  }

  return parsed;
}

export function parseProfileInput(value: unknown): ProfileInput {
  const body = (value ?? {}) as Record<string, unknown>;
  const requestedFlow = text(body.flowType);
  const destinationType =
    text(body.destinationType) === 'producer' ? 'producer' : 'vsl';
  const flowType =
    requestedFlow === 'redirect' || requestedFlow === 'vturb'
      ? requestedFlow
      : requestedFlow === 'bridge'
        ? 'bridge'
        : destinationType === 'vsl'
          ? 'vturb'
          : 'bridge';
  const vslUrl = text(body.vslUrl).trim();
  const geoRedirectEnabled = body.geoRedirectEnabled === true;
  const worldwideUrl = text(body.worldwideUrl).trim();
  const fallbackAffiliateUrl = text(body.affiliateUrl).trim();
  const fallbackOfferName = text(body.offerName).trim() || 'Oferta';
  const emptyOwnCheckout = flowType === 'vturb' && !fallbackAffiliateUrl && (!Array.isArray(body.producerLinks) || body.producerLinks.every(item => !text((item ?? {}).url).trim()));
  const links = emptyOwnCheckout ? [] : producerLinks(
    body.producerLinks,
    flowType === 'redirect' ? vslUrl : fallbackAffiliateUrl,
    fallbackOfferName,
  );
  const primaryLink = links[0];
  const input: ProfileInput = {
    name: text(body.name).trim(),
    niche: text(body.niche).trim().toUpperCase() === 'WL' ? 'WL' : 'ED',
    facebookProfile: text(body.facebookProfile).trim() || 'Sem grupo',
    linkDomainId: text(body.linkDomainId).trim(),
    subid: normalizeSlug(text(body.subid) || text(body.name)),
    flowType,
    bridgeUrl: text(body.bridgeUrl).trim(),
    destinationType: flowType === 'bridge' ? 'producer' : 'vsl',
    vslUrl: flowType === 'redirect' ? primaryLink?.url || vslUrl : vslUrl,
    affiliateUrl:
      primaryLink?.url ||
      (flowType === 'redirect' ? vslUrl : fallbackAffiliateUrl),
    producerLinks: links,
    geoRedirectEnabled,
    worldwideUrl: geoRedirectEnabled ? worldwideUrl : '',
    offerName: primaryLink?.productName || fallbackOfferName,
    tags: tags(body.tags),
  };
  if (!input.name) throw new Error('Informe o nome da página.');
  if (!input.subid) throw new Error('Informe o SubID da página.');
  if (input.flowType !== 'redirect' && !validHttpUrl(input.bridgeUrl))
    throw new Error('A URL da Bridge Page é inválida.');
  if (input.flowType !== 'bridge' && !validHttpUrl(input.vslUrl))
    throw new Error('A URL da VSL é inválida.');
  if ((input.flowType !== 'vturb' || input.affiliateUrl) && !validHttpUrl(input.affiliateUrl))
    throw new Error('A URL de afiliado é inválida.');
  if (
    input.producerLinks.some(
      (link) =>
        !validHttpUrl(link.url) ||
        !link.productName ||
        !Number.isFinite(link.weight) ||
        link.weight <= 0,
    )
  ) {
    throw new Error(
      'Revise os links do teste A/B: cada grupo precisa de produto, URL e porcentagem maior que zero.',
    );
  }
  const totalWeight = input.producerLinks.reduce(
    (sum, link) => sum + link.weight,
    0,
  );
  if (input.producerLinks.length && Math.abs(totalWeight - 100) > 0.01) {
    throw new Error('A soma das porcentagens dos links precisa ser 100%.');
  }
  if (input.geoRedirectEnabled && !validHttpUrl(input.worldwideUrl))
    throw new Error('A URL da oferta mundial é inválida.');
  return input;
}
