import type { PoolConnection, RowDataPacket } from 'mysql2/promise';
import { normalizeSlug, validHttpUrl } from './config';
import { defaultPlan, todayBR, type OperationState, type OpsProfile } from './operations-model';

export type StockActivation = { mode?: string; restoreId?: string; domainId?: string; productId?: string; destination?: string; vslUrl?: string; checkoutUrl?: string };

// The operation row lock serializes activation; all changes commit together.
export async function activateStockInTransaction(
  state: OperationState, stockId: string, conn: Pick<PoolConnection, 'execute'>,
  input: StockActivation = {},
): Promise<OpsProfile> {
  const stock = state.stock.find(p => p.id === stockId);
  if (!stock) throw new Error('Página do estoque não encontrada.');
  const name = stock.name.trim();
  const owner = stock.owner.trim() || 'Sem grupo';
  if (!name || name.length > 160 || owner.length > 160) throw new Error('Revise o nome e o responsável no estoque.');
  // Repeated submissions never create another page.
  if (stock.linkedId) throw new Error('Esta página já foi colocada em operação. Atualize a tela.');
  if (input.mode !== 'new' && input.mode !== 'restore') throw new Error('Escolha criar uma nova página ou recuperar uma arquivada.');
  const [domains] = await conn.execute<RowDataPacket[]>('SELECT id, hostname FROM link_domains WHERE id = ? AND active = 1', [input.domainId || '']);
  if (!domains.length) throw new Error('Selecione um domínio ativo.');
  const ownVsl = input.destination === 'vsl';
  if (input.destination && !['vsl', 'producer'].includes(input.destination)) throw new Error('Selecione um destino válido.');
  const domain = domains[0];
  const bridgeUrl = `https://${domain.hostname}/`;
  let offerName = 'VSL própria', productUrl = '', vslUrl = '', links = '[]';
  if (ownVsl) {
    vslUrl = typeof input.vslUrl === 'string' ? input.vslUrl.trim() : '';
    productUrl = typeof input.checkoutUrl === 'string' ? input.checkoutUrl.trim() : '';
    if (!validHttpUrl(vslUrl)) throw new Error('Informe uma URL válida para sua VSL.');
    if (productUrl && !validHttpUrl(productUrl)) throw new Error('O link de checkout é inválido.');
  } else {
    const [products] = await conn.execute<RowDataPacket[]>('SELECT id, name, affiliate_url FROM saved_products WHERE id = ?', [input.productId || '']);
    if (!products.length) throw new Error('Selecione um produto salvo.');
    offerName = String(products[0].name);
    productUrl = String(products[0].affiliate_url);
    if (!validHttpUrl(productUrl)) throw new Error('O produto precisa ter um link de afiliado válido.');
  }
  if (productUrl) links = JSON.stringify([{ label: 'A', productName: offerName, url: productUrl, weight: 100 }]);
  const flowType = ownVsl ? 'vturb' : 'bridge';
  const destinationType = ownVsl ? 'vsl' : 'producer';
  const now = new Date().toISOString();
  let id: string, subid: string, niche: string;
  if (input.mode === 'restore') {
    const [matches] = await conn.execute<RowDataPacket[]>('SELECT id, name, subid, niche FROM profiles WHERE id = ? AND name = ? AND active = 0 FOR UPDATE', [input.restoreId || '', name]);
    if (!matches.length) throw new Error('A página arquivada escolhida não está mais disponível. Atualize a tela.');
    id = String(matches[0].id); subid = String(matches[0].subid); niche = String(matches[0].niche);
    await conn.execute(`UPDATE profiles SET active = 1, reactivated_at = ?, facebook_profile = ?, link_domain_id = ?, bridge_url = ?, offer_name = ?, affiliate_url = ?, producer_links_json = ?, flow_type = ?, destination_type = ?, vsl_url = ?, verification_at = NULL, messenger_blocked_at = NULL, zero_views_at = NULL, updated_at = ? WHERE id = ?`, [now, owner, domain.id, bridgeUrl, offerName, productUrl, links, flowType, destinationType, vslUrl, now, id]);
  } else {
    id = crypto.randomUUID(); niche = stock.niche.toUpperCase() === 'WL' ? 'WL' : 'ED';
    const base = normalizeSlug(name);
    subid = base;
    for (let suffix = 2; ; suffix++) {
      const [used] = await conn.execute<RowDataPacket[]>('SELECT id FROM profiles WHERE subid = ? LIMIT 1', [subid]);
      if (!used.length) break;
      subid = `${base.slice(0, 74)}-${suffix}`;
      if (suffix > 10000) throw new Error('Não foi possível reservar um SubID.');
    }
    await conn.execute(`INSERT INTO profiles
      (id, name, niche, facebook_profile, link_domain_id, subid, flow_type, bridge_url, destination_type, vsl_url, affiliate_url, producer_links_json, geo_redirect_enabled, worldwide_url, offer_name, tags_json, active, created_at, updated_at)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 0, NULL, ?, '[]', 1, ?, ?)`,
      [id, name, niche, owner, domain.id, subid, flowType, bridgeUrl, destinationType, vslUrl, productUrl, links, offerName, now, now]);
  }
  const profile: OpsProfile = { id, name, facebookProfile: owner, niche, offerName, active: true, subid, linkDomainId: String(domain.id) };
  stock.linkedId = id;
  const oldPlan = state.plans[id];
  const start = todayBR();
  const plan = state.plans[id] = {
    ...(oldPlan || defaultPlan(id)), enabled: true, posts: 3, rampDays: 0,
    maturationStart: start,
    beforeMaturation: oldPlan ? { ...oldPlan, enabled: true } : undefined,
    pageDailySlots: { ...oldPlan?.pageDailySlots },
  };
  for (const day of new Set([...Object.keys(oldPlan?.testDays || {}), ...Object.keys(oldPlan?.pageDailySlots || {})])) {
    if (day >= start) plan.pageDailySlots[day] = 3;
  }
  return profile;
}
