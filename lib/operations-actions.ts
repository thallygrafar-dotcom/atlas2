import {
  balancedTestGroups,
  testFormatsForDay,
  normalizeName,
  allowedSlots,
  addDays,
  defaultPlan,
  isInOperationQueue,
  slotKey,
  todayBR,
  validateBackup,
  weekDays,
  type OperationState,
  type OpsProfile,
  type Reference,
  type Slot,
} from './operations-model';
import { reviseAppliedTest } from './test-revisions';

const text = (v: unknown, max = 500) =>
  String(v ?? '')
    .trim()
    .slice(0, max);
const date = (v: unknown) => {
  const s = text(v, 10);
  if (
    !/^\d{4}-\d{2}-\d{2}$/.test(s) ||
    Number.isNaN(new Date(`${s}T12:00:00Z`).getTime())
  )
    throw new Error('Data inválida.');
  return s;
};
const count = (v: unknown, max = 10000) => {
  const n = Number(v);
  if (!Number.isInteger(n) || n < 0 || n > max)
    throw new Error('Quantidade inválida.');
  return n;
};
function safeUrl(v: unknown) {
  const s = text(v, 2000);
  if (!s) return '';
  try {
    const u = new URL(s);
    if (!['http:', 'https:'].includes(u.protocol)) throw new Error();
    return u.toString();
  } catch {
    throw new Error('Informe um link http ou https válido.');
  }
}
type Input = Record<string, unknown>;
export function applyOperation(
  state: OperationState,
  action: string,
  input: Input,
  profiles: OpsProfile[],
) {
  const profile = (id: unknown) => {
    const p = profiles.find((p) => p.active && p.id === id);
    if (!p) throw new Error('Selecione uma página ativa do Atlas.');
    return p;
  };
  const reference = (id: unknown) => {
    const r = state.refs.find((r) => r.id === id);
    if (!r) throw new Error('Referência não encontrada.');
    return r;
  };
  function release(slot: Slot | undefined) {
    if (slot?.status === 1 && slot.ref)
      state.inventory[slot.ref] = (state.inventory[slot.ref] || 0) + 1;
  }
  function validKey(value: unknown) {
    const key = text(value, 180);
    const [id, day, index] = key.split('|');
    profile(id);
    date(day);
    const plan = state.plans[id];
    const position = count(index, 11);
    const baseSlots = plan ? allowedSlots(plan, day) : 0;
    const existing = state.slots[key];
    const nextExtra = Math.max(
      baseSlots,
      ...Object.keys(state.slots)
        .filter((slotKey) => slotKey.startsWith(`${id}|${day}|`))
        .map((slotKey) => Number(slotKey.split('|')[2]) + 1),
    );
    if (!plan || (position >= baseSlots && !existing && position !== nextExtra))
      throw new Error('Vaga fora da configuração da página.');
    return key;
  }
  function eligibleSlots(days: string[], refId?: string) {
    const profileOrder = new Map(
      profiles
        .filter((p) => p.active && !isInOperationQueue(p))
        .sort((a, b) => a.name.localeCompare(b.name, 'pt-BR'))
        .map((p, index) => [p.id, index]),
    );
    return Object.keys(state.slots)
      .filter((key) => {
        const [id, day, index] = key.split('|');
        const slot = state.slots[key];
        const plan = state.plans[id];
        return (
          days.includes(day) &&
          day >= todayBR() &&
          profileOrder.has(id) &&
          !!plan?.enabled &&
          (Number(index) < allowedSlots(plan, day) || !!slot.extra) &&
          !!slot.ref &&
          (!refId || slot.ref === refId) &&
          slot.status !== 2 &&
          slot.status !== 4
        );
      })
      .sort((a, b) => {
        const [aId, aDay, aIndex] = a.split('|');
        const [bId, bDay, bIndex] = b.split('|');
        return (
          aDay.localeCompare(bDay) ||
          Number(aIndex) - Number(bIndex) ||
          (profileOrder.get(aId) || 0) - (profileOrder.get(bId) || 0)
        );
      });
  }
  // Replica a regra do arquivo original: um pronto alocado numa data distante
  // ocupa primeiro a vaga mais próxima da mesma referência.
  function reorganizeReady(days: string[], refId?: string) {
    const byReference = new Map<string, string[]>();
    for (const key of eligibleSlots(days, refId)) {
      const ref = state.slots[key].ref;
      byReference.set(ref, [...(byReference.get(ref) || []), key]);
    }
    for (const keys of byReference.values()) {
      let firstPending = 0;
      let lastReady = keys.length - 1;
      while (firstPending < lastReady) {
        while (
          firstPending < keys.length &&
          state.slots[keys[firstPending]].status === 1
        )
          firstPending++;
        while (lastReady >= 0 && state.slots[keys[lastReady]].status !== 1)
          lastReady--;
        if (firstPending >= lastReady) break;
        state.slots[keys[firstPending]].status = 1;
        state.slots[keys[lastReady]].status = 0;
        firstPending++;
        lastReady--;
      }
    }
  }
  function fillStock(days: string[], refId?: string) {
    for (const key of eligibleSlots(days, refId)) {
      const slot = state.slots[key];
      if (slot.status === 1 || (state.inventory[slot.ref] || 0) <= 0) continue;
      state.inventory[slot.ref]--;
      if (state.inventory[slot.ref] <= 0) delete state.inventory[slot.ref];
      slot.status = 1;
    }
  }
  function futureSlotDays() {
    const today = todayBR();
    return [
      ...new Set(
        Object.keys(state.slots)
          .map((key) => key.split('|')[1])
          .filter((day) => /^\d{4}-\d{2}-\d{2}$/.test(day) && day >= today),
      ),
    ].sort();
  }
  function distributeFutureStock(refId?: string) {
    const days = futureSlotDays();
    if (!days.length) return;
    reorganizeReady(days, refId);
    fillStock(days, refId);
  }
  switch (action) {
    case 'save-test': {
      const name = text(input.name, 120);
      if (!name) throw new Error('Informe o nome do teste.');
      const start = date(input.start);
      const days = count(input.days, 31);
      if (!days) throw new Error('Informe de 1 a 31 dias.');
      const windows = Array.isArray(input.windows) ? input.windows.map(w => text(w, 5)) : [];
      if (!windows.length || windows.length > 12 || windows.some(w => !/^([01]\d|2[0-3]):[0-5]\d$/.test(w)) || new Set(windows).size !== windows.length)
        throw new Error('Preencha horários válidos e diferentes.');
      const formats = Array.isArray(input.formats) ? input.formats.map(raw => {
        const value = raw as { title?: unknown; refId?: unknown };
        const refId = text(value.refId, 80);
        if (refId && reference(refId).archived) throw new Error('Referência arquivada.');
        return { title: refId ? reference(refId).title : text(value.title, 160), ...(refId ? { refId } : {}) };
      }) : [];
      if (!formats.length) throw new Error('Adicione pelo menos um formato ao teste.');
      if (formats.length > 24) throw new Error('Este teste aceita no máximo 24 formatos.');
      const missingFormat = formats.findIndex(f => !f.title);
      if (missingFormat >= 0) throw new Error(`Preencha o nome ou selecione a referência do formato F${missingFormat + 1}.`);
      if (formats.length % windows.length !== 0)
        throw new Error('A quantidade de formatos deve ser múltipla das postagens por dia para completar o rodízio.');
      const ids = Array.isArray(input.pages) ? [...new Set(input.pages.map(String))] : [];
      const pages = ids.map(profile).sort((a,b) => a.facebookProfile.localeCompare(b.facebookProfile, 'pt-BR') || a.name.localeCompare(b.name, 'pt-BR') || a.id.localeCompare(b.id));
      if (!pages.length || pages.some(p => isInOperationQueue(p) || !state.plans[p.id]?.enabled))
        throw new Error('Selecione páginas ativas participantes da Grade.');
      const groups = count(input.groups, 26);
      if (!groups || groups > pages.length) throw new Error('Cada grupo precisa ter pelo menos uma página.');
      const old = state.tests?.find(t => t.id === input.id);
      if (input.id && !old) throw new Error('Teste não encontrado.');

      const test = { id: old?.id || crypto.randomUUID(), name, start, days, windows, formats,
        groups: balancedTestGroups(pages.map(p => p.id), groups, Object.fromEntries(pages.map(p => [p.id, p.facebookProfile]))), pageNames: Object.fromEntries(pages.map(p => [p.id, { name: p.name, owner: p.facebookProfile }])), createdAt: old?.createdAt || new Date().toISOString() };
      if (old?.appliedAt) {
        reviseAppliedTest(state, old, test, date(input.effectiveFrom), profiles);
      } else state.tests = [...(state.tests || []).filter(t => t.id !== test.id), test];
      break;
    }
    case 'delete-test': {
      if (!state.tests?.some(t => t.id === input.id)) throw new Error('Teste não encontrado.');
      // Deleting the planning record never deletes scheduled posts or references.
      state.tests = state.tests.filter(t => t.id !== input.id);
      break;
    }
    case 'set-test-ready': {
      const test = state.tests?.find(t => t.id === input.id);
      if (!test?.appliedAt) throw new Error('Aplique o teste à Grade antes de registrar os vídeos.');
      const ref = reference(input.ref);
      if (![...test.formats,...(test.history || []).flatMap(h=>h.config.formats)].some(f => f.refId === ref.id)) throw new Error('Esta referência não pertence ao teste.');
      const total = count(input.total);
      const pageIds = new Set(test.groups.flatMap(g => g.pages));
      const availableIds = new Set(profiles.filter(p => p.active && !isInOperationQueue(p) && state.plans[p.id]?.enabled).map(p => p.id));
      const keys = Object.keys(state.slots).filter(key => {
        const [id, day] = key.split('|'); const slot = state.slots[key];
        return availableIds.has(id) && day >= todayBR() && slot.testId === test.id && slot.ref === ref.id && (slot.status === 0 || slot.status === 1);
      }).sort((a,b) => { const [ai,ad,an]=a.split('|'); const [bi,bd,bn]=b.split('|'); return ad.localeCompare(bd) || Number(an)-Number(bn) || ai.localeCompare(bi); });
      const ready = keys.filter(key => state.slots[key].status === 1);
      const current = ready.length + (state.inventory[ref.id] || 0);
      const delta = total - current;
      const productionDate = todayBR();
      if (delta > 0) {
        state.inventory[ref.id] = (state.inventory[ref.id] || 0) + delta;
        state.production.push({id: crypto.randomUUID(), date: productionDate, ref: ref.id, quantity: delta});
      } else if (delta < 0) {
        if (!input.confirmReduction) throw new Error('Confirme a redução da quantidade pronta.');
        let remaining = -delta;
        const fromStock = Math.min(state.inventory[ref.id] || 0, remaining);
        state.inventory[ref.id] = (state.inventory[ref.id] || 0) - fromStock;
        remaining -= fromStock;
        for (const key of ready.reverse().slice(0,remaining)) state.slots[key].status = 0;
        let correction = -delta;
        for (let i=state.production.length-1;i>=0 && correction;i--) {
          const log = state.production[i];
          if (log.ref !== ref.id || log.date !== productionDate || log.quantity <= 0) continue;
          const amount = Math.min(log.quantity, correction); log.quantity -= amount; correction -= amount;
          if (!log.quantity) state.production.splice(i,1);
        }
      }
      // Allocate only to this test's pending slots; never change posted/problem/no-video slots.
      for (const key of keys) {
        if (state.slots[key].status !== 0 || (state.inventory[ref.id] || 0) <= 0) continue;
        state.slots[key].status = 1; state.inventory[ref.id]--;
      }
      if ((state.inventory[ref.id] || 0) <= 0) delete state.inventory[ref.id];
      break;
    }
    case 'apply-test': {
      const test = state.tests?.find(t => t.id === input.id);
      if (!test) throw new Error('Teste não encontrado.');
      if (test.appliedAt) throw new Error('Este teste já foi aplicado.');
      if (test.start < todayBR()) throw new Error('Edite o plano e escolha uma data de início a partir de hoje.');
      const selected = new Set(test.groups.flatMap(g => g.pages));
      for (const id of selected) {
        const p = profile(id);
        if (isInOperationQueue(p) || !state.plans[id]?.enabled) throw new Error(`${p.name} não está mais na Grade. Revise o plano.`);
      }
      const dates = new Set(Array.from({length: test.days}, (_, i) => addDays(test.start, i)));
      for (const [key, slot] of Object.entries(state.slots)) {
        const [id, day] = key.split('|');
        if (!selected.has(id) || !dates.has(day)) continue;
        if (slot.status !== 0 || (slot.ref && !input.replaceTodo))
          throw new Error(`Conflito em ${profile(id).name}, ${day}. Escolha datas livres. Prontos, postados, problemas e Sem vídeo são preservados.`);
      }
      // Only after all checks pass: resolve new reference names and write slots.
      for (const format of test.formats) {
        if (format.refId) {
          if (reference(format.refId).archived) throw new Error('Uma referência do plano foi arquivada.');
        } else {
          const existing = state.refs.find(r => !r.archived && normalizeName(r.title) === normalizeName(format.title));
          if (existing) format.refId = existing.id;
          else {
            const id = crypto.randomUUID();
            state.refs.push({id, title: format.title, url: '', niche: '', mechanism: '', copyEn: '', copyPt: '', operation: '', archived: false});
            format.refId = id;
          }
        }
      }
      for (const key of Object.keys(state.slots)) {
        const [id, day] = key.split('|');
        if (selected.has(id) && dates.has(day)) delete state.slots[key];
      }
      for (const [groupIndex, group] of test.groups.entries()) {
        for (const id of group.pages) {
          const plan = state.plans[id];
          plan.testDays ||= {};
          for (let d = 0; d < test.days; d++) {
            const day = addDays(test.start, d);
            plan.testDays[day] = test.windows.length;
            if (plan.pageDailySlots) delete plan.pageDailySlots[day];
            (plan.testDayOwners ||= {})[day] = test.id;
            testFormatsForDay(test, d, groupIndex).forEach((formatIndex, i) => {
              state.slots[slotKey(id, day, i)] = {ref: test.formats[formatIndex].refId!, status: 0, window: test.windows[i], testId: test.id};
            });
          }
        }
      }
      test.appliedAt = new Date().toISOString();
      break;
    }
    case 'fx': {
      const month = text(input.month, 7);
      const rate = Number(input.rate);
      if (
        !/^\d{4}-(0[1-9]|1[0-2])$/.test(month) ||
        !Number.isFinite(rate) ||
        rate <= 0 ||
        rate > 100
      )
        throw new Error('Cotação inválida.');
      state.fx ||= {};
      state.fx[month] = { rate, date: todayBR() };
      break;
    }
    case 'plan': {
      const p = profile(input.profileId);
      const old = state.plans[p.id];
      const posts = count(input.posts, 12);
      if (!posts) throw new Error('Informe ao menos uma postagem por dia.');
      const start = date(input.start);
      const enabled = input.enabled !== false;
      const rampDays = count(input.rampDays || 0, 30);
      const plan = {
        ...defaultPlan(p.id),
        legacyId: old?.legacyId,
        testDays: old?.testDays,
        maturationStart: old?.maturationStart,
        resumedOn: old?.resumedOn,
        beforeMaturation: old?.beforeMaturation,
        pageDailySlots: {...old?.pageDailySlots},
        testDayOwners: old?.testDayOwners,
        countryGroup: ['tier1', 'basico', 'aberto'].includes(
          String(input.countryGroup),
        )
          ? String(input.countryGroup)
          : old?.countryGroup || '',
        situation:
          input.situation === undefined
            ? old?.situation || 0
            : count(input.situation, 2),
        profileId: p.id,
        enabled,
        posts,
        start,
        rampDays,
        mechanism: text(input.mechanism),
        dm: text(input.dm, 15000),
        dmReady: !!input.dmReady,
        observation:
          input.observation === undefined
            ? old?.observation
            : text(input.observation, 500),
        windows: Array.isArray(input.windows)
          ? input.windows.slice(0, 12).map((w) => text(w, 60))
          : [],
      };
      // A direct page quantity edit wins from today onward, without rewriting past test dates.
      for (const day of new Set([...Object.keys(old?.testDays || {}), ...Object.keys(old?.pageDailySlots || {})])) {
        if (day < todayBR()) continue;
        if (old && (posts !== old.posts || posts > allowedSlots(old, day))) plan.pageDailySlots[day] = posts;
      }
      // Os registros postados são históricos; prontos retirados do plano voltam ao estoque.
      for (const [key, slot] of Object.entries(state.slots)) {
        const [id, day, i] = key.split('|');
        if (
          id === p.id &&
          day >= todayBR() &&
          slot.status !== 2 &&
          (allowedSlots(plan, day) === 0 || (!slot.extra && Number(i) >= allowedSlots(plan, day)))
        ) {
          release(slot);
          delete state.slots[key];
        }
      }
      state.plans[p.id] = plan;
      distributeFutureStock();
      break;
    }
    case 'reference': {
      const id = text(input.id) || crypto.randomUUID();
      const existing = state.refs.find((r) => r.id === id);
      const title = text(input.title);
      if (!title) throw new Error('Informe o nome da referência.');
      const ref: Reference = {
        id,
        title,
        url: safeUrl(input.url),
        niche: text(input.niche, 40).toUpperCase(),
        mechanism: text(input.mechanism),
        copyEn: text(input.copyEn, 30000),
        copyPt: text(input.copyPt, 30000),
        operation: text(input.operation, 40),
        archived: existing?.archived || false,
      };
      if (existing) Object.assign(existing, ref);
      else state.refs.push(ref);
      break;
    }
    case 'archive-reference': {
      const r = reference(input.id);
      r.archived = !r.archived;
      break;
    }
    case 'slot': {
      const key = validKey(input.key);
      const old = state.slots[key];
      const ref = text(input.ref);
      if (ref) reference(ref);
      let status = count(input.status, 4) as Slot['status'];
      const changedReference = !!old && old.ref !== ref;
      if (
        old?.status === 1 &&
        (old.ref !== ref || (status !== 1 && status !== 2))
      )
        release(old);
      const keepsAllocatedVideo =
        (old?.status === 1 || old?.status === 2) && old.ref === ref;
      if (status === 1 && !keepsAllocatedVideo) {
        if (!ref)
          throw new Error('Escolha a referência antes de marcar como Pronto.');
        // Um check manual de "Pronto" significa que o vídeo já existe e foi
        // colocado diretamente nesta vaga. O estoque guarda apenas sobras ou
        // vídeos devolvidos; ele não é pré-requisito para confirmar produção.
      }
      const [profileId, slotDay, slotIndex] = key.split('|');
      const isExtra =
        !!old?.extra ||
        Number(slotIndex) >= allowedSlots(state.plans[profileId], slotDay);
      state.slots[key] = { ...old, ref, status, ...(isExtra ? { extra: true } : {}) };
      if ((changedReference || !old) && ref) {
        distributeFutureStock();
      }
      break;
    }
    case 'remove-extra-slot': {
      const key = validKey(input.key);
      const slot = state.slots[key];
      if (!slot?.extra) throw new Error('Esta não é uma vaga extra.');
      if (slot.status === 2)
        throw new Error('Uma postagem publicada deve permanecer no histórico.');
      release(slot);
      delete state.slots[key];
      distributeFutureStock();
      break;
    }
    case 'schedule': {
      const days = weekDays(date(input.week));
      const pageIds = Array.isArray(input.pages) ? input.pages.map(String) : [];
      const refIds = Array.isArray(input.refs) ? input.refs.map(String) : [];
      if (!pageIds.length || !refIds.length)
        throw new Error('Selecione páginas e referências.');
      const refs = refIds.map(reference).filter((r) => !r.archived);
      const pages = pageIds.map(profile);
      for (const [pageIndex, p] of pages.entries()) {
        const plan = state.plans[p.id];
        if (!plan?.enabled || isInOperationQueue(p)) continue;
        const candidates = refs.filter((r) => !r.niche || r.niche === p.niche);
        if (!candidates.length) continue;
        let cursor = pageIndex % candidates.length;
        for (const day of days) {
          if (input.futureOnly && day < todayBR()) continue;
          const used = new Set<string>();
          for (let i = 0; i < allowedSlots(plan, day); i++) {
            const key = slotKey(p.id, day, i);
            const old = state.slots[key];
            if (
              old?.status === 1 ||
              old?.status === 2 ||
              old?.status === 4 ||
              (input.keep && old?.ref)
            ) {
              if (old?.ref) used.add(old.ref);
              continue;
            }
            let tries = 0;
            while (
              used.has(candidates[cursor % candidates.length].id) &&
              tries < candidates.length
            ) {
              cursor++;
              tries++;
            }
            const r = candidates[cursor++ % candidates.length];
            state.slots[key] = { ref: r.id, status: 0 };
            used.add(r.id);
          }
        }
      }
      distributeFutureStock();
      break;
    }
    case 'clear-week': {
      const days = weekDays(date(input.week));
      const pages = Array.isArray(input.pages) ? input.pages.map(String) : [];
      for (const [key, slot] of Object.entries(state.slots)) {
        const [id, day] = key.split('|');
        if (pages.includes(id) && days.includes(day) && slot.status !== 2) {
          release(slot);
          delete state.slots[key];
        }
      }
      distributeFutureStock();
      break;
    }
    case 'produce': {
      const ref = reference(input.ref);
      const quantity = count(input.quantity);
      if (!quantity) throw new Error('Informe a quantidade produzida.');
      state.inventory[ref.id] = (state.inventory[ref.id] || 0) + quantity;
      state.production.push({
        id: crypto.randomUUID(),
        date: date(input.date || todayBR()),
        ref: ref.id,
        quantity,
      });
      date(input.week);
      distributeFutureStock(ref.id);
      break;
    }
    case 'adjust-production': {
      const ref = reference(input.ref);
      const delta = Number(input.delta);
      if (!Number.isInteger(delta) || delta === 0 || Math.abs(delta) > 10000)
        throw new Error('Ajuste de quantidade inválido.');
      const productionDate = date(input.date || todayBR());
      date(input.week);
      if (delta > 0) {
        state.inventory[ref.id] = (state.inventory[ref.id] || 0) + delta;
        state.production.push({
          id: crypto.randomUUID(),
          date: productionDate,
          ref: ref.id,
          quantity: delta,
        });
        distributeFutureStock(ref.id);
        break;
      }
      const quantity = Math.abs(delta);
      const pageIds = Array.isArray(input.pages)
        ? new Set(input.pages.map(String))
        : null;
      const readyKeys = eligibleSlots(futureSlotDays(), ref.id)
        .filter(
          (key) =>
            state.slots[key].status === 1 &&
            (!pageIds?.size || pageIds.has(key.split('|')[0])),
        )
        .reverse();
      const available = (state.inventory[ref.id] || 0) + readyKeys.length;
      if (quantity > available)
        throw new Error('Não há vídeo pronto ou em estoque para diminuir.');
      let remaining = quantity;
      const inventory = state.inventory[ref.id] || 0;
      const fromInventory = Math.min(inventory, remaining);
      if (fromInventory) {
        state.inventory[ref.id] = inventory - fromInventory;
        if (state.inventory[ref.id] <= 0) delete state.inventory[ref.id];
        remaining -= fromInventory;
      }
      for (const key of readyKeys.slice(0, remaining))
        state.slots[key].status = 0;

      // Se o ajuste corrige uma produção registrada hoje, corrige também o BI
      // do dia. Estoque antigo pode ser retirado sem criar produção negativa.
      let logAdjustment = quantity;
      for (let i = state.production.length - 1; i >= 0 && logAdjustment; i--) {
        const log = state.production[i];
        if (
          log.ref !== ref.id ||
          log.date !== productionDate ||
          log.quantity <= 0
        )
          continue;
        const removed = Math.min(log.quantity, logAdjustment);
        log.quantity -= removed;
        logAdjustment -= removed;
        if (!log.quantity) state.production.splice(i, 1);
      }
      break;
    }
    case 'consume-stock': {
      if (input.week) date(input.week);
      distributeFutureStock();
      break;
    }
    case 'stock': {
      const id = text(input.id) || crypto.randomUUID();
      const old = state.stock.find((p) => p.id === id);
      const name = text(input.name);
      if (!name) throw new Error('Informe o nome da página.');
      const checks: Record<string, boolean> = {};
      for (const k of [
        'nome',
        'foto',
        'capa',
        'bio',
        'endereco',
        'tel',
        'paises',
      ])
        checks[k] = !!((input.checks as Record<string, unknown>) || {})[k];
      const item = {
        id,
        name,
        owner: text(input.owner),
        niche: text(input.niche, 40),
        created: date(input.created || todayBR()),
        checks,
        linkedId: old?.linkedId,
      };
      if (old) Object.assign(old, item);
      else state.stock.push(item);
      break;
    }
    case 'delete-stock': {
      const index = state.stock.findIndex((page) => page.id === input.id);
      if (index === -1) throw new Error('Página do estoque não encontrada.');
      state.stock.splice(index, 1);
      break;
    }
    case 'activate-stock': {
      throw new Error(
        'A ativação automática precisa ser feita pela transação de cadastro.',
      );
    }
    case 'cost': {
      const id = text(input.id) || crypto.randomUUID();
      const amount = Number(input.amount);
      if (!Number.isFinite(amount) || amount <= 0 || amount > 10000000)
        throw new Error('Valor inválido.');
      const description = text(input.description);
      if (!description) throw new Error('Informe a descrição.');
      const cost = {
        id,
        date: date(input.date),
        category: text(input.category, 80) || 'outro',
        description,
        owner: text(input.owner),
        amount,
      };
      const old = state.costs.find((c) => c.id === id);
      if (old) Object.assign(old, cost);
      else state.costs.push(cost);
      break;
    }
    case 'archive-cost': {
      const c = state.costs.find((c) => c.id === input.id);
      if (!c) throw new Error('Custo não encontrado.');
      c.archived = !c.archived;
      break;
    }
    case 'import': {
      const backup = validateBackup(input.backup);
      const mapping = (input.mapping || {}) as Record<string, string>;
      const hash = text(input.hash, 80);
      if (!hash) throw new Error('Identificação do backup ausente.');
      const first = !state.imports.some((i) => i.id === hash);
      // Releitura do mesmo backup só completa os campos que a primeira versão não trouxe.
      for (const plan of Object.values(state.plans)) {
        const oldPage = backup.profiles.find((p) => p.id === plan.legacyId);
        if (!oldPage) continue;
        if (plan.countryGroup === undefined)
          plan.countryGroup = ['tier1', 'basico', 'aberto'].includes(
            oldPage.pais || '',
          )
            ? oldPage.pais
            : '';
        if (plan.situation === undefined)
          plan.situation = Math.max(0, Math.min(2, Number(oldPage.flag) || 0));
      }
      const pairs = backup.profiles.filter(
        (p) =>
          !p.arquivado &&
          p.status !== 'farm' &&
          p.status !== 'congelado' &&
          mapping[p.id],
      );
      const targets = pairs.map((p) => mapping[p.id]);
      if (new Set(targets).size !== targets.length)
        throw new Error(
          'Duas páginas do backup não podem apontar para a mesma página do Atlas.',
        );
      let imported = 0;
      for (const p of pairs) {
        const a = profile(mapping[p.id]);
        const existing = Object.values(state.plans).find(
          (x) => x.legacyId === p.id,
        );
        if (existing) {
          if (existing.profileId !== a.id)
            throw new Error(`Vínculo anterior de ${p.nome} é diferente.`);
          if (existing.countryGroup === undefined)
            existing.countryGroup = ['tier1', 'basico', 'aberto'].includes(
              p.pais || '',
            )
              ? p.pais
              : '';
          if (existing.situation === undefined)
            existing.situation = Math.max(0, Math.min(2, Number(p.flag) || 0));
          continue;
        }
        if (state.plans[a.id])
          throw new Error(
            `A página ${a.name} já tem configuração. Revise o vínculo.`,
          );
        const posts = Math.max(1, Math.min(12, Number(p.slots) || 1));
        state.plans[a.id] = {
          ...defaultPlan(a.id),
          legacyId: p.id,
          countryGroup: ['tier1', 'basico', 'aberto'].includes(p.pais || '')
            ? p.pais
            : '',
          situation: Math.max(0, Math.min(2, Number(p.flag) || 0)),
          posts,
          start:
            p.inicio && /^\d{4}-\d{2}-\d{2}$/.test(p.inicio)
              ? p.inicio
              : todayBR(),
          mechanism: text(p.mecanismo),
          dm: text(p.automacaoMsg, 15000),
          dmReady: !!p.automacao,
          rampDays: 3,
          windows: (backup.horarios || [])
            .slice(0, posts)
            .map((w) => `${w.ini}:00–${w.fim}:00`),
        };
        const keys = new Set([
          ...Object.keys(backup.marks),
          ...Object.keys(backup.refsDia),
        ]);
        for (const key of keys) {
          const [pid, day, sl] = key.split('|');
          if (
            pid !== p.id ||
            !/^\d{4}-\d{2}-\d{2}$/.test(day) ||
            !/^V\d+$/.test(sl)
          )
            continue;
          const i = Number(sl.slice(1)) - 1;
          if (i < 0 || i > 11) continue;
          const ref = backup.refsDia[key]
            ? `legacy-${backup.refsDia[key]}`
            : '';
          const n = Number(backup.marks[key] || 0);
          state.slots[slotKey(a.id, day, i)] = {
            ref,
            status: ([0, 1, 2, 3, 4].includes(n) ? n : 0) as Slot['status'],
          };
        }
        imported++;
      }
      if (first) {
        for (const v of backup.videos) {
          const id = `legacy-${text(v.id)}`;
          if (state.refs.some((r) => r.id === id)) continue;
          state.refs.push({
            id,
            title:
              text(v.mecanismo || v.texto || v.url) || 'Referência importada',
            url: safeUrl(v.url),
            niche: text(v.nicho, 40),
            mechanism: text(v.mecanismo),
            copyEn: text(v.copyEn, 30000),
            copyPt: text(v.copyPt, 30000),
            operation: Array.isArray(v.ops)
              ? text(v.ops[0], 40)
              : text(v.op, 40),
            archived: false,
          });
        }
        for (const [id, n] of Object.entries(backup.estoque || {}))
          if (Number(n) > 0) state.inventory[`legacy-${id}`] = count(n);
        for (const c of backup.custos || []) {
          const id = `legacy-${text(c.id)}`;
          if (state.costs.some((x) => x.id === id)) continue;
          const owner = (backup.contas || []).find((a) => a.id === c.contaId);
          const amount = Number(c.valor);
          if (amount > 0 && Number.isFinite(amount))
            state.costs.push({
              id,
              date: date(c.data),
              category: text(c.cat, 80),
              description: text(c.desc) || 'Custo importado',
              owner: text(owner?.nome),
              amount,
            });
        }
        for (const p of backup.profiles.filter(
          (p) => !p.arquivado && p.status === 'farm',
        ))
          state.stock.push({
            id: `legacy-${p.id}`,
            name: text(p.nome),
            owner: text(p.conta),
            niche: text(p.nicho),
            created:
              p.criadoEm && /^\d{4}-\d{2}-\d{2}$/.test(p.criadoEm)
                ? p.criadoEm
                : todayBR(),
            checks: p.setup || {},
          });
        for (const l of backup.prontosLog || []) {
          const quantity = Number(l.qtd || l.pedido || 0);
          if (quantity > 0)
            state.production.push({
              id: `legacy-${text(l.id)}`,
              date: date(l.data),
              ref: `legacy-${text(l.vid)}`,
              quantity,
            });
        }
        state.imports.push({
          id: hash,
          date: new Date().toISOString(),
          pages: imported,
          refs: backup.videos.length,
          costs: (backup.custos || []).length,
        });
      } else {
        const record = state.imports.find((i) => i.id === hash)!;
        record.pages += imported;
      }
      distributeFutureStock();
      break;
    }
    default:
      throw new Error('Ação inválida.');
  }
}
