export type OpsProfile = {
  subid?: string;
  linkDomainId?: string;
  id: string;
  name: string;
  facebookProfile: string;
  niche: string;
  offerName: string;
  active: boolean;
  sales?: number;
  verificationAt?: string;
  messengerBlockedAt?: string;
  zeroViewsAt?: string;
};
export const isInOperationQueue = (p: OpsProfile) =>
  Boolean(p.verificationAt || p.messengerBlockedAt || p.zeroViewsAt);

export function operationOverview(
  state: OperationState,
  profiles: OpsProfile[],
) {
  const active = profiles.filter((p) => p.active);
  const stock = state.stock.filter((p) => !p.linkedId);
  const owners = new Map<
    string,
    { name: string; registered: number; operation: number; stock: number }
  >();
  function group(name: string) {
    const display = name.trim().replace(/\s+/g, ' ');
    const key =
      display && normalizeName(display) !== 'sem grupo'
        ? normalizeName(display)
        : '';
    if (!owners.has(key))
      owners.set(key, {
        name: key ? display : 'Sem responsável',
        registered: 0,
        operation: 0,
        stock: 0,
      });
    return owners.get(key)!;
  }
  for (const p of active) {
    const row = group(p.facebookProfile);
    row.registered++;
    if (!isInOperationQueue(p) && state.plans[p.id]?.enabled) row.operation++;
  }
  for (const p of stock) group(p.owner).stock++;
  const operationPages = active.filter(
    (p) => !isInOperationQueue(p) && state.plans[p.id]?.enabled,
  ).length;
  return {
    totalPages: active.length + stock.length,
    registered: active.length,
    operationPages,
    outsideGrade: active.length - operationPages,
    ownersCount: [...owners.keys()].filter(Boolean).length,
    stockPages: stock.length,
    videoInventory: Object.values(state.inventory).reduce(
      (n, q) => n + Math.max(0, Number(q) || 0),
      0,
    ),
    owners: [...owners.values()].sort(
      (a, b) =>
        b.operation + b.stock - (a.operation + a.stock) ||
        a.name.localeCompare(b.name, 'pt-BR'),
    ),
  };
}
export type PagePlan = {
  profileId: string;
  enabled: boolean;
  posts: number;
  start: string;
  mechanism: string;
  dm: string;
  dmReady: boolean;
  observation?: string;
  testDays?: Record<string, number>;
  pageDailySlots?: Record<string, number>;
  testDayOwners?: Record<string, string>;
  rampDays: number;
  resumedOn?: string;
  maturationStart?: string;
  beforeMaturation?: PagePlan;
  windows: string[];
  legacyId?: string;
  countryGroup?: string;
  situation?: number;
};
export type Reference = {
  id: string;
  title: string;
  url: string;
  niche: string;
  mechanism: string;
  copyEn: string;
  copyPt: string;
  operation: string;
  archived: boolean;
};
export type Slot = {
  ref: string;
  status: 0 | 1 | 2 | 3 | 4;
  extra?: boolean;
  window?: string;
  views?: number;
  comments?: number;
  testId?: string;
};
export function nextSlotStatus(
  current: Slot['status'],
  direction: 'next' | 'previous' | 'empty' = 'next',
): Slot['status'] {
  if (direction === 'empty') return current === 4 ? 0 : 4;
  if (current === 4) return 0;
  return ((current + (direction === 'previous' ? 3 : 1)) % 4) as Slot['status'];
}
export function operationBI(
  state: OperationState,
  profiles: OpsProfile[],
  week: string,
  today: string,
) {
  const pages = profiles.filter(
    (p) => !isInOperationQueue(p) && state.plans[p.id]?.enabled,
  );
  const recordedIndices = new Map<string, Set<number>>();
  for (const [key, slot] of Object.entries(state.slots)) {
    const [id, day, i] = key.split('|');
    if (!slot.extra && slot.status !== 2) continue;
    if (slot.status !== 2 && state.plans[key.split('|')[0]]?.resumedOn && key.split('|')[1] < state.plans[key.split('|')[0]].resumedOn!) continue;
    const prefix = `${id}|${day}`;
    const indices = recordedIndices.get(prefix) || new Set<number>();
    indices.add(Number(i));
    recordedIndices.set(prefix, indices);
  }
  function dayStats(day: string) {
    const result = {
      day,
      planned: 0,
      posted: 0,
      ready: 0,
      todo: 0,
      problem: 0,
      empty: 0,
      noReference: 0,
    };
    for (const p of pages) {
      const plan = state.plans[p.id];
      const indices = new Set(
        Array.from({ length: allowedSlots(plan, day) }, (_, i) => i),
      );
      for (const i of recordedIndices.get(`${p.id}|${day}`) || [])
        indices.add(i);
      for (const i of indices) {
        const slot = state.slots[slotKey(p.id, day, i)];
        if (slot?.status === 4) {
          result.empty++;
          continue;
        }
        result.planned++;
        if (slot?.status === 2) result.posted++;
        else if (slot?.status === 1) result.ready++;
        else if (slot?.status === 3) result.problem++;
        else result.todo++;
        if (!slot?.ref && slot?.status !== 2) result.noReference++;
      }
    }
    return result;
  }
  const days = weekDays(week).map(dayStats);
  const previous = weekDays(addDays(week, -7)).map(dayStats);
  const sum = (
    items: typeof days,
    key:
      | 'planned'
      | 'posted'
      | 'ready'
      | 'todo'
      | 'problem'
      | 'empty'
      | 'noReference',
  ) => items.reduce((n, d) => n + d[key], 0);
  const selected = new Set(pages.map((p) => p.id));
  const referenceIds = new Set<string>();
  for (const [key, slot] of Object.entries(state.slots)) {
    const [id, day] = key.split('|');
    if (
      selected.has(id) &&
      day >= week &&
      day <= addDays(week, 6) &&
      slot.ref &&
      slot.status !== 4
    )
      referenceIds.add(slot.ref);
  }
  const production = days.map((d) => ({
    day: d.day,
    quantity: state.production
      .filter((l) => l.date === d.day && referenceIds.has(l.ref))
      .reduce((n, l) => n + l.quantity, 0),
  }));
  const record = production.reduce<{ day: string; quantity: number } | null>(
    (best, d) => (!best || d.quantity > best.quantity ? d : best),
    null,
  );
  const todayDemand = demandFor(state, pages, [today]);
  return {
    toProduceToday: Object.values(todayDemand.demand).reduce(
      (n, d) => n + d.missing,
      0,
    ),
    pages: pages.length,
    days,
    today: dayStats(today),
    planned: sum(days, 'planned'),
    posted: sum(days, 'posted'),
    ready: sum(days, 'ready'),
    todo: sum(days, 'todo'),
    problem: sum(days, 'problem'),
    empty: sum(days, 'empty'),
    noReference: sum(days, 'noReference'),
    previousPosted: sum(previous, 'posted'),
    previousPlanned: sum(previous, 'planned'),
    production,
    produced: production.reduce((n, d) => n + d.quantity, 0),
    record: record?.quantity ? record : null,
    inventory: [...referenceIds].reduce(
      (n, id) => n + (state.inventory[id] || 0),
      0,
    ),
  };
}
export type StockPage = {
  id: string;
  name: string;
  owner: string;
  niche: string;
  created: string;
  checks: Record<string, boolean>;
  linkedId?: string;
};
export type Cost = {
  id: string;
  date: string;
  category: string;
  description: string;
  owner: string;
  amount: number;
  archived?: boolean;
};
export type TestConfiguration = {
  rotationStart?: string;
  start: string;
  days: number;
  windows: string[];
  formats: { title: string; refId?: string }[];
  groups: { name: string; pages: string[] }[];
  pageNames?: Record<string, { name: string; owner: string }>;
};
export type TestPlan = TestConfiguration & {
  id: string;
  name: string;
  createdAt: string;
  appliedAt?: string;
  updatedFrom?: string;
  history?: { until: string; config: TestConfiguration }[];
};
export function testConfigurationAt(test: TestPlan, day: string): TestConfiguration {
  return test.history?.find(h => day < h.until)?.config || test;
}
export function testConfigurationSnapshot(test: TestConfiguration): TestConfiguration {
  return structuredClone({start:test.start, days:test.days, windows:test.windows, formats:test.formats, groups:test.groups, pageNames:test.pageNames,rotationStart:test.rotationStart});
}
/** Every full cycle reverses the times, while group membership stays fixed. */
export function testFormatsForDay(test: TestConfiguration, day: number, group: number) {
  const posts = test.windows.length;
  if (test.rotationStart) day = Math.max(0, Math.round((Date.parse(addDays(test.start,day)) - Date.parse(test.rotationStart)) / 86400000));
  const cycle = test.formats.length / posts;
  const pair = ((day % cycle) + group) % cycle;
  const reversed = Math.floor(day / cycle) % 2 === 1;
  return test.windows.map((_, i) => pair * posts + (reversed ? posts - 1 - i : i));
}
export function balancedTestGroups(pages: string[], count: number, owners: Record<string, string> = {}) {
  const groups = Array.from({length: count}, (_, i) => ({name: `Grupo ${String.fromCharCode(65 + i)}`, pages: [] as string[]}));
  const capacities = groups.map((_, i) => Math.floor(pages.length / count) + (i < pages.length % count ? 1 : 0));
  const byOwner = new Map<string, string[]>();
  for (const id of pages) {
    const owner = normalizeName(owners[id] || '');
    const list = byOwner.get(owner) || [];
    list.push(id); byOwner.set(owner, list);
  }
  // Larger profiles first, then interleave each profile across the least-used groups.
  const profiles = [...byOwner.entries()].sort((a,b) => b[1].length - a[1].length || a[0].localeCompare(b[0]));
  for (const [, ids] of profiles) {
    const assigned = groups.map(() => 0);
    for (const id of ids) {
      const index = groups.map((_,i) => i).filter(i => groups[i].pages.length < capacities[i])
        .sort((a,b) => assigned[a] - assigned[b] || groups[a].pages.length - groups[b].pages.length || a - b)[0];
      groups[index].pages.push(id); assigned[index]++;
    }
  }
  return groups;
}
export type OperationState = {
  tests?: TestPlan[];
  version: 1;
  fx?: Record<string, { rate: number; date: string }>;
  plans: Record<string, PagePlan>;
  refs: Reference[];
  slots: Record<string, Slot>;
  inventory: Record<string, number>;
  stock: StockPage[];
  costs: Cost[];
  production: { id: string; date: string; ref: string; quantity: number }[];
  imports: {
    id: string;
    date: string;
    pages: number;
    refs: number;
    costs: number;
  }[];
};
export const blankOperation = (): OperationState => ({
  version: 1,
  plans: {},
  refs: [],
  slots: {},
  inventory: {},
  stock: [],
  costs: [],
  production: [],
  imports: [],
});
export const todayBR = () =>
  new Intl.DateTimeFormat('en-CA', {
    timeZone: 'America/Sao_Paulo',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(new Date());
export function addDays(date: string, count: number) {
  const d = new Date(`${date}T12:00:00Z`);
  d.setUTCDate(d.getUTCDate() + count);
  return d.toISOString().slice(0, 10);
}
export function monday(date: string) {
  const day = new Date(`${date}T12:00:00Z`).getUTCDay();
  return addDays(date, -(day + 6) % 7);
}
export const weekDays = (date: string) =>
  Array.from({ length: 7 }, (_, i) => addDays(monday(date), i));
export const slotKey = (id: string, day: string, index: number) =>
  `${id}|${day}|${index}`;
export function allowedSlots(plan: PagePlan, day: string) {
  if (!plan.enabled || (plan.resumedOn && day < plan.resumedOn)) return 0;
  if (plan.maturationStart && day < plan.maturationStart && plan.beforeMaturation)
    return allowedSlots(plan.beforeMaturation, day);
  const base = plan;
  const slots = plan.pageDailySlots?.[day] ?? plan.testDays?.[day] ??
    (day < base.start ? 0 : base.rampDays > 0 && day < addDays(base.start, base.rampDays) ? 1 : base.posts);
  if (plan.maturationStart && day >= plan.maturationStart) {
    if (day === plan.maturationStart) return Math.min(slots, 1);
    if (day === addDays(plan.maturationStart, 1)) return Math.min(slots, 2);
  }
  return slots;
}
export const normalizeName = (value: string) =>
  value
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .trim()
    .toLowerCase()
    .replace(/\s+/g, ' ');
export function defaultPlan(id: string): PagePlan {
  return {
    profileId: id,
    enabled: true,
    posts: 1,
    start: todayBR(),
    mechanism: '',
    dm: '',
    dmReady: false,
    rampDays: 0,
    windows: ['08:00–10:00', '15:00–17:00', '21:00–23:00'],
  };
}
export type BackupPage = {
  id: string;
  nome: string;
  conta?: string;
  nicho?: string;
  arquivado?: boolean;
  status?: string;
  slots?: number;
  inicio?: string;
  mecanismo?: string;
  automacao?: boolean;
  automacaoMsg?: string;
  criadoEm?: string;
  setup?: Record<string, boolean>;
  pais?: string;
  flag?: number;
};
export type LegacyBackup = {
  profiles: BackupPage[];
  videos: Record<string, unknown>[];
  marks: Record<string, number>;
  refsDia: Record<string, string>;
  estoque?: Record<string, number>;
  custos?: Record<string, unknown>[];
  contas?: Record<string, unknown>[];
  horarios?: { ini: number; fim: number }[];
  prontosLog?: Record<string, unknown>[];
  vendas?: unknown[];
};
export function validateBackup(value: unknown): LegacyBackup {
  const s = value as LegacyBackup;
  if (
    !s ||
    !Array.isArray(s.profiles) ||
    !Array.isArray(s.videos) ||
    !s.marks ||
    !s.refsDia ||
    s.profiles.length > 3000 ||
    s.videos.length > 10000
  )
    throw new Error(
      'Backup inválido. Use o JSON exportado do Facebook Orgânico.',
    );
  return s;
}
export function importCandidates(backup: LegacyBackup, profiles: OpsProfile[]) {
  return backup.profiles
    .filter(
      (p) => !p.arquivado && p.status !== 'farm' && p.status !== 'congelado',
    )
    .map((p) => {
      const sameName = profiles.filter(
        (a) => a.active && normalizeName(a.name) === normalizeName(p.nome),
      );
      const sameOwner = sameName.filter(
        (a) =>
          normalizeName(a.facebookProfile) === normalizeName(p.conta || ''),
      );
      const match =
        sameOwner.length === 1
          ? sameOwner[0]
          : sameName.length === 1
            ? sameName[0]
            : null;
      return {
        legacyId: p.id,
        name: p.nome,
        owner: p.conta || '',
        atlasId: match?.id || '',
        exactOwner: sameOwner.length === 1,
      };
    });
}
export function demandFor(
  state: OperationState,
  profiles: OpsProfile[],
  days: string[],
) {
  const demand: Record<
    string,
    {
      planned: number;
      ready: number;
      posted: number;
      missing: number;
      keys: string[];
    }
  > = {};
  let noReference = 0;
  let readyCount = 0;
  let postedCount = 0;
  const recordedIndices = new Map<string, Set<number>>();
  for (const [key, slot] of Object.entries(state.slots)) {
    if (!slot.extra && slot.status !== 2) continue;
    if (slot.status !== 2 && state.plans[key.split('|')[0]]?.resumedOn && key.split('|')[1] < state.plans[key.split('|')[0]].resumedOn!) continue;
    const [id, day, index] = key.split('|');
    const prefix = `${id}|${day}`;
    const indices = recordedIndices.get(prefix) || new Set<number>();
    indices.add(Number(index));
    recordedIndices.set(prefix, indices);
  }
  for (const p of profiles.filter((p) => p.active)) {
    const plan = state.plans[p.id];
    if (!plan) continue;
    for (const day of days) {
      const indices = new Set(
        Array.from({ length: allowedSlots(plan, day) }, (_, i) => i),
      );
      for (const i of recordedIndices.get(`${p.id}|${day}`) || [])
        indices.add(i);
      for (const i of [...indices].sort((a, b) => a - b)) {
        const key = slotKey(p.id, day, i);
        const slot = state.slots[key];
        if (slot?.status === 4) continue;
        if (slot?.status === 1) readyCount++;
        if (slot?.status === 2) postedCount++;
        if (!slot?.ref) {
          if (slot?.status !== 2) noReference++;
          continue;
        }
        const item = (demand[slot.ref] ||= {
          planned: 0,
          ready: 0,
          posted: 0,
          missing: 0,
          keys: [],
        });
        item.planned++;
        if (slot.status === 2) item.posted++;
        else if (slot.status === 1) item.ready++;
        else {
          item.missing++;
          item.keys.push(key);
        }
      }
    }
  }
  return { demand, noReference, readyCount, postedCount };
}
