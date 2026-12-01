import type { ProducerLink, Profile } from '@/db';

type ProducerProfile = Pick<
  Profile,
  'affiliateUrl' | 'offerName' | 'producerLinks'
>;

export function producerLinksForProfile(
  profile: ProducerProfile,
): ProducerLink[] {
  if (profile.producerLinks.length) return profile.producerLinks;
  return [
    {
      label: 'A',
      productName: profile.offerName || 'Oferta',
      url: profile.affiliateUrl,
      weight: 100,
    },
  ];
}

function allocationPoint(clickId: string) {
  let hash = 2166136261;
  for (const character of clickId) {
    hash ^= character.charCodeAt(0);
    hash = Math.imul(hash, 16777619);
  }
  return (hash >>> 0) / 4294967296;
}

export function selectProducerLink(
  profile: ProducerProfile,
  clickId: string,
): ProducerLink {
  const links = producerLinksForProfile(profile);
  const total = links.reduce((sum, link) => sum + link.weight, 0) || 100;
  const selectedPoint = allocationPoint(clickId) * total;
  let accumulated = 0;
  for (const link of links) {
    accumulated += link.weight;
    if (selectedPoint < accumulated) return link;
  }
  return links[links.length - 1]!;
}
