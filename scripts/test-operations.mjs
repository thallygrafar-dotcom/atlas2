import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import assert from 'node:assert/strict';
import ts from 'typescript';
const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'atlas-operations-test-'));
for (const name of ['operations-model', 'test-revisions', 'operations-actions']) {
  const input = fs.readFileSync(
    new URL(`../lib/${name}.ts`, import.meta.url),
    'utf8',
  );
  const out = ts
    .transpileModule(input, {
      compilerOptions: {
        module: ts.ModuleKind.ESNext,
        target: ts.ScriptTarget.ES2022,
      },
    })
    .outputText.replaceAll("'./operations-model'", "'./operations-model.mjs'").replaceAll("'./test-revisions'", "'./test-revisions.mjs'");
  fs.writeFileSync(path.join(dir, `${name}.mjs`), out);
}
const model = await import(`file://${dir}/operations-model.mjs`);
const { applyOperation } = await import(`file://${dir}/operations-actions.mjs`);
const p = {
  id: 'atlas-1',
  name: 'Laura',
  facebookProfile: 'Ana',
  niche: 'ED',
  offerName: 'X',
  active: true,
};
const profiles = [p];
const s = model.blankOperation();
const run = (a, i) => applyOperation(s, a, i, profiles);
run('plan', {
  profileId: p.id,
  posts: 3,
  start: '2026-10-01',
  rampDays: 3,
  enabled: true,
});
assert.equal(model.allowedSlots(s.plans[p.id], '2026-10-02'), 1);
assert.equal(model.allowedSlots(s.plans[p.id], '2026-10-04'), 3);
for (const id of ['a', 'b', 'c'])
  run('reference', { id, title: id, niche: 'ED' });
const testWeek = '2030-01-07';
run('schedule', { week: testWeek, pages: [p.id], refs: ['a', 'b', 'c'] });
assert.equal(Object.keys(s.slots).length, 21);
const zeroViewsProfile = { ...p, zeroViewsAt: '2026-11-07T15:00:00.000Z' };
const pausedState = model.blankOperation();
pausedState.plans[p.id] = s.plans[p.id];
pausedState.refs = s.refs;
assert.equal(
  model.operationOverview(pausedState, [zeroViewsProfile]).operationPages,
  0,
);
assert.equal(model.operationOverview(pausedState, [p]).operationPages, 1);
applyOperation(
  pausedState,
  'schedule',
  { week: testWeek, pages: [p.id], refs: ['a'] },
  [zeroViewsProfile],
);
assert.deepEqual(pausedState.slots, {});

assert.equal(
  new Set([0, 1, 2].map((i) => s.slots[model.slotKey(p.id, testWeek, i)].ref))
    .size,
  3,
);
run('produce', { ref: 'a', quantity: 9, week: testWeek, date: testWeek });
assert.equal(s.inventory.a, 2);
const postedKey = Object.keys(s.slots).find((k) => s.slots[k].ref === 'a');
run('slot', { key: postedKey, ref: 'a', status: 2 });
run('schedule', { week: testWeek, pages: [p.id], refs: ['b'], keep: false });
assert.equal(s.slots[postedKey].ref, 'a');
assert.equal(s.slots[postedKey].status, 2);
run('clear-week', { week: testWeek, pages: [p.id] });
assert.equal(Object.keys(s.slots).length, 1);
assert.equal(s.inventory.a, 8);
assert.throws(() =>
  run('plan', { profileId: p.id, posts: 0, start: '2026-10-01' }),
);
assert.throws(() =>
  run('slot', { key: 'other|2026-10-26|0', ref: 'a', status: 2 }),
);
assert.equal(model.monday('2026-11-01'), '2026-10-26');
const b = {
  profiles: [
    {
      id: 'legacy',
      nome: 'Laura',
      conta: 'Ana',
      slots: 2,
      inicio: '2026-09-01',
    },
    { id: 'arch', nome: 'Arch', arquivado: true },
    { id: 'farm', nome: 'Farm', status: 'farm' },
  ],
  videos: [{ id: 'ref', mecanismo: 'R', nicho: 'ED' }],
  marks: { 'legacy|2026-10-01|V1': 2, 'arch|2026-10-01|V1': 2 },
  refsDia: { 'legacy|2026-10-01|V1': 'ref' },
  custos: [{ id: 'c', data: '2026-10-01', valor: 10, desc: 'C' }],
  vendas: [{ valor: 999 }],
};
const imported = model.blankOperation();
const im = () =>
  applyOperation(
    imported,
    'import',
    { backup: b, mapping: { legacy: p.id }, hash: 'test' },
    profiles,
  );
im();
const before = JSON.stringify(imported);
im();
assert.equal(JSON.stringify(imported), before);
assert.equal(Object.keys(imported.plans).length, 1);
assert.equal(imported.stock.length, 1);
assert.equal(imported.costs.length, 1);
assert.equal(imported.refs.length, 1);
assert.equal(imported.slots[`${p.id}|2026-10-01|0`].status, 2);
assert.ok(!('vendas' in imported));
assert.equal(model.importCandidates(b, profiles).length, 1);
if (process.argv[2]) {
  const real = JSON.parse(fs.readFileSync(process.argv[2], 'utf8'));
  const active = real.profiles.filter(
    (p) => !p.arquivado && p.status !== 'farm' && p.status !== 'congelado',
  );
  const targets = active.map((p) => ({
    id: `atlas-${p.id}`,
    name: p.nome,
    facebookProfile: p.conta,
    niche: p.nicho,
    active: true,
    offerName: '',
  }));
  const mapping = Object.fromEntries(
    active.map((p) => [p.id, `atlas-${p.id}`]),
  );
  const result = model.blankOperation();
  applyOperation(
    result,
    'import',
    { backup: real, mapping, hash: 'real-test' },
    targets,
  );
  assert.equal(Object.keys(result.plans).length, 117);
  assert.equal(result.refs.length, 62);
  assert.equal(result.costs.length, 12);
  assert.equal(result.stock.length, 12);
  assert.equal(
    Object.values(result.slots).filter((s) => s.status === 2).length,
    Object.entries(real.marks).filter(
      ([k, v]) => v === 2 && active.some((p) => k.startsWith(p.id + '|')),
    ).length,
  );
  console.log(
    'Backup real: 117 planos, 62 referências, 12 custos e 12 páginas em preparação, sem vendas duplicadas.',
  );
}
console.log(
  'OK: rodízio, quantidades variáveis, estoque, preservação de postados, importação idempotente e exclusão de arquivadas.',
);
assert.deepEqual(
  [0, 1, 2, 3].map((n) => model.nextSlotStatus(n)),
  [1, 2, 3, 0],
);
assert.deepEqual(
  [0, 1, 2, 3].map((n) => model.nextSlotStatus(n, 'previous')),
  [3, 0, 1, 2],
);
assert.equal(model.nextSlotStatus(4), 0);
assert.equal(model.nextSlotStatus(4, 'empty'), 0);
assert.equal(model.nextSlotStatus(2, 'empty'), 4);
const manualReadyState = model.blankOperation();
const manualProfile = { ...p, id: 'manual-ready' };
manualReadyState.plans[manualProfile.id] = {
  ...model.defaultPlan(manualProfile.id),
  enabled: true,
  posts: 1,
  start: '2026-10-01',
  rampDays: 0,
};
applyOperation(
  manualReadyState,
  'reference',
  { id: 'manual-ref', title: 'Manual', niche: 'ED' },
  [manualProfile],
);
const manualReadyKey = model.slotKey(manualProfile.id, '2026-10-27', 0);
applyOperation(
  manualReadyState,
  'slot',
  { key: manualReadyKey, ref: 'manual-ref', status: 1 },
  [manualProfile],
);
assert.equal(manualReadyState.slots[manualReadyKey].status, 1);
assert.equal(manualReadyState.inventory['manual-ref'], undefined);
applyOperation(
  manualReadyState,
  'slot',
  { key: manualReadyKey, ref: 'manual-ref', status: 0 },
  [manualProfile],
);
assert.equal(manualReadyState.inventory['manual-ref'], 1);
console.log(
  'OK: check manual de Pronto não exige estoque e volta ao estoque quando desfeito.',
);
const counterState = model.blankOperation();
const counterProfile = { ...p, id: 'counter-ready' };
counterState.plans[counterProfile.id] = {
  ...model.defaultPlan(counterProfile.id),
  enabled: true,
  posts: 2,
  start: testWeek,
  rampDays: 0,
};
applyOperation(
  counterState,
  'reference',
  { id: 'counter-ref', title: 'Contador', niche: 'ED' },
  [counterProfile],
);
applyOperation(
  counterState,
  'schedule',
  { week: testWeek, pages: [counterProfile.id], refs: ['counter-ref'] },
  [counterProfile],
);
for (let i = 0; i < 2; i++)
  applyOperation(
    counterState,
    'adjust-production',
    { ref: 'counter-ref', delta: 1, week: testWeek, date: testWeek },
    [counterProfile],
  );
const counterKeys = Object.keys(counterState.slots).filter(
  (key) => counterState.slots[key].ref === 'counter-ref',
);
assert.equal(
  counterKeys.filter((key) => counterState.slots[key].status === 1).length,
  2,
);
assert.equal(
  counterState.production.reduce((n, log) => n + log.quantity, 0),
  2,
);
const totalReady = () =>
  (counterState.inventory['counter-ref'] || 0) +
  counterKeys.filter((key) => counterState.slots[key].status === 1).length;
assert.equal(totalReady(), 2);
applyOperation(
  counterState,
  'slot',
  { key: counterKeys[0], ref: 'counter-ref', status: 2 },
  [counterProfile],
);
assert.equal(totalReady(), 1);
applyOperation(
  counterState,
  'slot',
  { key: counterKeys[0], ref: 'counter-ref', status: 1 },
  [counterProfile],
);
assert.equal(totalReady(), 2);
applyOperation(
  counterState,
  'adjust-production',
  {
    ref: 'counter-ref',
    delta: -1,
    week: testWeek,
    date: testWeek,
    pages: [counterProfile.id],
  },
  [counterProfile],
);
assert.equal(
  counterKeys.filter((key) => counterState.slots[key].status === 1).length,
  1,
);
assert.equal(
  counterState.production.reduce((n, log) => n + log.quantity, 0),
  1,
);
const looseStock = model.blankOperation();
applyOperation(
  looseStock,
  'reference',
  { id: 'loose-ref', title: 'Livre', niche: 'ED' },
  profiles,
);
applyOperation(
  looseStock,
  'adjust-production',
  { ref: 'loose-ref', delta: 1, week: testWeek, date: testWeek },
  profiles,
);
assert.equal(looseStock.inventory['loose-ref'], 1);
applyOperation(
  looseStock,
  'adjust-production',
  { ref: 'loose-ref', delta: -1, week: testWeek, date: testWeek },
  profiles,
);
assert.equal(looseStock.inventory['loose-ref'], undefined);
assert.equal(looseStock.production.length, 0);
assert.throws(() =>
  applyOperation(
    looseStock,
    'adjust-production',
    { ref: 'loose-ref', delta: -1, week: testWeek, date: testWeek },
    profiles,
  ),
);
console.log(
  'OK: contador soma produção, define o total e diminui ao marcar Postado.',
);
const boundaryState = model.blankOperation();
const boundaryProfile = { ...p, id: 'boundary-ready' };
boundaryState.plans[boundaryProfile.id] = {
  ...model.defaultPlan(boundaryProfile.id),
  enabled: true,
  posts: 1,
  start: model.todayBR(),
  rampDays: 0,
};
applyOperation(
  boundaryState,
  'reference',
  { id: 'boundary-ref', title: 'Virada da semana', niche: 'ED' },
  [boundaryProfile],
);
const boundaryToday = model.todayBR();
const boundaryTomorrow = model.addDays(boundaryToday, 1);
const boundaryTodayKey = model.slotKey(boundaryProfile.id, boundaryToday, 0);
const boundaryTomorrowKey = model.slotKey(
  boundaryProfile.id,
  boundaryTomorrow,
  0,
);
boundaryState.slots[boundaryTodayKey] = {
  ref: 'boundary-ref',
  status: 0,
};
boundaryState.slots[boundaryTomorrowKey] = {
  ref: 'boundary-ref',
  status: 0,
};
applyOperation(
  boundaryState,
  'adjust-production',
  {
    ref: 'boundary-ref',
    delta: 2,
    week: model.monday(boundaryToday),
    date: boundaryToday,
  },
  [boundaryProfile],
);
assert.equal(boundaryState.slots[boundaryTodayKey].status, 1);
assert.equal(boundaryState.slots[boundaryTomorrowKey].status, 1);
assert.equal(boundaryState.inventory['boundary-ref'], undefined);
console.log(
  'OK: estoque atravessa a virada da semana e cobre as vagas futuras.',
);
const emptyKey = model.slotKey(p.id, '2026-10-27', 0);
run('slot', { key: emptyKey, ref: 'a', status: 1 });
assert.equal(model.demandFor(s, profiles, ['2026-10-27']).readyCount, 1);
run('slot', { key: emptyKey, ref: 'a', status: 2 });
const totals = model.demandFor(s, profiles, ['2026-10-27']);
assert.equal(totals.postedCount, 1);
assert.equal(totals.readyCount, 0);
run('slot', { key: emptyKey, ref: 'a', status: 4 });
assert.equal(model.demandFor(s, profiles, ['2026-10-27']).postedCount, 0);
console.log('OK: clique esquerdo, Shift, botão direito e contagem de etapas.');
const stockState = model.blankOperation();
const sp = { ...p, id: 'stock-1' };
stockState.plans[sp.id] = {
  ...model.defaultPlan(sp.id),
  enabled: true,
  posts: 1,
  start: testWeek,
  rampDays: 0,
};
for (const id of ['sa', 'sb'])
  applyOperation(stockState, 'reference', { id, title: id, niche: 'ED' }, [sp]);
const stockRun = (a, i) => applyOperation(stockState, a, i, [sp]);
stockRun('schedule', { week: testWeek, pages: [sp.id], refs: ['sa'] });
stockRun('produce', { ref: 'sa', quantity: 2, week: testWeek, date: testWeek });
const stockDays = model.weekDays(testWeek);
const firstStockKey = model.slotKey(sp.id, stockDays[0], 0);
const secondStockKey = model.slotKey(sp.id, stockDays[1], 0);
assert.equal(stockState.slots[firstStockKey].status, 1);
assert.equal(stockState.slots[secondStockKey].status, 1);
stockRun('slot', { key: firstStockKey, ref: 'sa', status: 0 });
assert.equal(stockState.inventory.sa, 1);
stockRun('consume-stock', { week: testWeek });
assert.equal(stockState.slots[firstStockKey].status, 1);
assert.equal(stockState.inventory.sa, undefined);
stockRun('slot', { key: firstStockKey, ref: 'sa', status: 2 });
stockRun('slot', { key: firstStockKey, ref: 'sa', status: 1 });
assert.equal(stockState.inventory.sa, undefined);
stockRun('slot', { key: firstStockKey, ref: 'sa', status: 0 });
assert.equal(stockState.inventory.sa, 1);
delete stockState.inventory.sa;
stockRun('consume-stock', { week: testWeek });
assert.equal(stockState.slots[firstStockKey].status, 1);
assert.equal(stockState.slots[secondStockKey].status, 0);
stockState.slots[firstStockKey].status = 0;
stockState.inventory.sa = 1;
stockRun('schedule', {
  week: testWeek,
  pages: [sp.id],
  refs: ['sa'],
  keep: true,
});
assert.equal(stockState.slots[firstStockKey].status, 1);
assert.equal(stockState.slots[secondStockKey].status, 0);
assert.equal(stockState.inventory.sa, undefined);
console.log(
  'OK: prontos removidos voltam ao estoque, não há desconto duplo e a Grade consome primeiro as vagas mais próximas.',
);
const extraState = model.blankOperation();
const extraProfile = { ...p, id: 'extra-1' };
extraState.plans[extraProfile.id] = {
  ...model.defaultPlan(extraProfile.id),
  enabled: true,
  posts: 1,
  start: testWeek,
  rampDays: 0,
};
const extraRun = (action, input) =>
  applyOperation(extraState, action, input, [extraProfile]);
extraRun('reference', { id: 'extra-ref', title: 'Extra', niche: 'ED' });
extraRun('schedule', {
  week: testWeek,
  pages: [extraProfile.id],
  refs: ['extra-ref'],
});
extraState.inventory['extra-ref'] = 2;
const firstExtraDay = model.weekDays(testWeek)[0];
const extraKey = model.slotKey(extraProfile.id, firstExtraDay, 1);
extraRun('slot', { key: extraKey, ref: 'extra-ref', status: 0 });
assert.equal(extraState.slots[extraKey].extra, true);
assert.equal(extraState.slots[extraKey].status, 1);
assert.equal(extraState.inventory['extra-ref'], undefined);
extraRun('remove-extra-slot', { key: extraKey });
assert.equal(extraState.slots[extraKey], undefined);
assert.equal(extraState.inventory['extra-ref'], undefined);
assert.equal(
  extraState.slots[
    model.slotKey(extraProfile.id, model.addDays(firstExtraDay, 1), 0)
  ].status,
  1,
);
console.log(
  'OK: vídeo extra removido volta ao estoque e já ocupa a próxima vaga futura.',
);
delete imported.plans[p.id].countryGroup;
delete imported.plans[p.id].situation;
b.profiles[0].pais = 'tier1';
b.profiles[0].flag = 1;
const historical = JSON.stringify(imported.slots);
im();
assert.equal(imported.plans[p.id].countryGroup, 'tier1');
assert.equal(imported.plans[p.id].situation, 1);
assert.equal(JSON.stringify(imported.slots), historical);
run('plan', {
  profileId: p.id,
  posts: 2,
  start: '2026-10-01',
  countryGroup: 'basico',
  situation: 2,
});
assert.equal(s.plans[p.id].countryGroup, 'basico');
assert.equal(s.plans[p.id].situation, 2);
console.log(
  'OK: recuperação de países e situação sem alterar o histórico e edição dos campos.',
);
const biState = model.blankOperation();
const bp = { ...p, id: 'bi-1' },
  bp2 = { ...p, id: 'bi-2' };
for (const profile of [bp, bp2])
  biState.plans[profile.id] = {
    ...model.defaultPlan(profile.id),
    enabled: true,
    posts: 2,
    start: '2026-10-01',
    rampDays: 0,
  };
biState.slots[model.slotKey(bp.id, '2026-10-29', 0)] = { ref: 'a', status: 2 };
biState.slots[model.slotKey(bp.id, '2026-10-29', 1)] = { ref: '', status: 4 };
biState.slots[model.slotKey(bp2.id, '2026-10-29', 0)] = { ref: 'a', status: 1 };
biState.slots[model.slotKey(bp2.id, '2026-10-29', 1)] = { ref: '', status: 3 };
biState.slots[model.slotKey(bp.id, '2026-10-22', 0)] = { ref: 'a', status: 2 };
biState.inventory.a = 5;
biState.production = [
  { id: 'log', date: '2026-10-29', ref: 'a', quantity: 10 },
  { id: 'other', date: '2026-10-29', ref: 'outside', quantity: 999 },
];
let bi = model.operationBI(biState, [bp, bp2], '2026-10-26', '2026-10-29');
assert.equal(bi.planned, 27);
assert.equal(bi.today.planned, 3);
assert.equal(bi.today.empty, 1);
assert.equal(bi.today.posted, 1);
assert.equal(bi.today.ready, 1);
assert.equal(bi.today.problem, 1);
assert.equal(bi.previousPosted, 1);
assert.equal(bi.produced, 10);
assert.equal(bi.inventory, 5);
assert.equal(bi.record.quantity, 10);
bi = model.operationBI(biState, [bp], '2026-10-26', '2026-10-29');
assert.equal(bi.today.ready, 0);
assert.equal(bi.pages, 1);
assert.equal(bi.planned, 13);
bi = model.operationBI(biState, [], '2026-10-26', '2026-10-29');
assert.equal(bi.planned, 0);
assert.equal(bi.produced, 0);
assert.equal(bi.inventory, 0);
console.log(
  'OK: BI semanal, filtros de páginas, Sem vídeo fora da meta, histórico anterior e estoque compartilhado sem duplicação.',
);
const checklistState = model.blankOperation();
applyOperation(
  checklistState,
  'stock',
  {
    name: 'Página pronta',
    owner: 'Vania',
    niche: 'ED',
    created: '2026-11-01',
    checks: {
      nome: true,
      foto: true,
      capa: true,
      bio: true,
      endereco: true,
      tel: true,
      paises: true,
      acesso: true,
      aquecimento: true,
    },
  },
  profiles,
);
assert.deepEqual(Object.keys(checklistState.stock[0].checks), [
  'nome',
  'foto',
  'capa',
  'bio',
  'endereco',
  'tel',
  'paises',
]);
assert.equal(
  Object.values(checklistState.stock[0].checks).filter(Boolean).length,
  7,
);
console.log('OK: checklist de páginas usa os sete campos de preparação.');
const overviewState = model.blankOperation();
const overviewProfiles = [
  { ...p, id: 'overview-a', facebookProfile: 'Patricia Pereira' },
  { ...p, id: 'overview-b', facebookProfile: ' patricia pereira ' },
  { ...p, id: 'overview-c', facebookProfile: 'Vania Silva' },
  { ...p, id: 'archived', facebookProfile: 'Arquivada', active: false },
];
overviewState.plans['overview-a'] = {
  ...model.defaultPlan('overview-a'),
  enabled: true,
};
overviewState.plans['overview-b'] = {
  ...model.defaultPlan('overview-b'),
  enabled: false,
};
overviewState.plans.archived = {
  ...model.defaultPlan('archived'),
  enabled: true,
};
overviewState.stock = [
  {
    id: 'stock-a',
    name: 'A',
    owner: 'Patricia Pereira',
    niche: 'ED',
    created: '2026-11-01',
    checks: {},
  },
  {
    id: 'stock-b',
    name: 'B',
    owner: 'Elisabete',
    niche: 'ED',
    created: '2026-11-01',
    checks: {},
  },
  {
    id: 'stock-linked',
    name: 'Ativada',
    owner: 'Patricia Pereira',
    niche: 'ED',
    created: '2026-11-01',
    checks: {},
    linkedId: 'overview-a',
  },
];
overviewState.inventory = { refA: 4, refB: 3 };
const overview = model.operationOverview(overviewState, overviewProfiles);
assert.equal(overview.totalPages, 5);
assert.equal(overview.registered, 3);
assert.equal(overview.operationPages, 1);
assert.equal(overview.outsideGrade, 2);
assert.equal(overview.stockPages, 2);
assert.equal(overview.ownersCount, 3);
assert.equal(overview.videoInventory, 7);
assert.equal(
  overview.owners.find((r) => r.name === 'Patricia Pereira').registered,
  2,
);
assert.equal(
  overview.owners.reduce((n, r) => n + r.stock, 0),
  2,
);
const emptyOverview = model.operationOverview(model.blankOperation(), []);
assert.equal(emptyOverview.ownersCount, 0);
assert.equal(emptyOverview.stockPages, 0);
console.log(
  'OK: totais gerais do BI, responsáveis únicos, estoque sem páginas já ativadas e exclusão de arquivadas.',
);
