import assert from 'node:assert/strict';
import fs from 'node:fs';
import ts from 'typescript';
const source = fs.readFileSync(new URL('../db/index.ts', import.meta.url), 'utf8');
const helper = source.slice(source.indexOf('export async function restoreOwnerPages('));
const compiled = ts.transpileModule(helper, { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 } }).outputText;
async function run(count, expected, failUpdate = false) {
  const calls = [];
  const conn = {
    async beginTransaction() { calls.push('begin'); },
    async execute(sql, args) {
      calls.push({ sql, args });
      if (sql.startsWith('SELECT')) return [Array.from({length: count}, (_, i) => ({id: String(i)}))];
      if (failUpdate) throw new Error('database failure');
      return [{affectedRows: count}];
    },
    async commit() { calls.push('commit'); },
    async rollback() { calls.push('rollback'); },
    release() { calls.push('release'); },
  };
  const exports = {};
  new Function('exports', 'ensureDatabaseSchema', 'database', 'UNATTRIBUTED_PROFILE_ID', compiled)(exports, async () => {}, () => ({getConnection: async () => conn}), 'unattributed');
  let error;
  let result;
  try { result = await exports.restoreOwnerPages('Amanda', expected); } catch (e) { error = e; }
  return {calls, error, result};
}
const success = await run(3, 3);
assert.equal(success.result, 3);
assert.match(success.calls[1].sql, /FOR UPDATE/);
assert.match(success.calls[2].sql, /active = 1/);
assert.match(success.calls[2].sql, /facebook_profile = \? AND active = 0 AND id <> \?/);
assert.deepEqual(success.calls[2].args.slice(2), ['Amanda', 'unattributed']);
assert.ok(!/subid|offer_name|archive_reason|archive_detail|facebook_profile =.*SET/.test(success.calls[2].sql.split('WHERE')[0]));
assert.match(success.calls[1].sql, /active = 0/);
assert.deepEqual(success.calls.slice(-2), ['commit', 'release']);
for (const [count, expected] of [[2, 3], [0, 0]]) {
  const conflict = await run(count, expected);
  assert.ok(conflict.error);
  assert.equal(conflict.calls.filter(x => x.sql?.startsWith('UPDATE')).length, 0);
  assert.deepEqual(conflict.calls.slice(-2), ['rollback', 'release']);
}
const failure = await run(3, 3, true);
assert.ok(failure.error);
assert.ok(!failure.calls.includes('commit'));
assert.deepEqual(failure.calls.slice(-2), ['rollback', 'release']);
console.log('OK: reativação de perfil atômica, apenas arquivadas do responsável, conflito impede alterações, links/histórico intactos e falhas fazem rollback.');
