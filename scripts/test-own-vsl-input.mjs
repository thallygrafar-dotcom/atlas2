import fs from 'node:fs';import os from 'node:os';import path from 'node:path';import ts from 'typescript';import assert from 'node:assert/strict';
const dir=fs.mkdtempSync(path.join(os.tmpdir(),'atlas-vsl-input-'));
for(const name of ['config','profile-input']){const s=fs.readFileSync(new URL(`../lib/${name}.ts`,import.meta.url),'utf8');fs.writeFileSync(path.join(dir,`${name}.mjs`),ts.transpileModule(s,{compilerOptions:{module:ts.ModuleKind.ESNext,target:ts.ScriptTarget.ES2022}}).outputText.replaceAll("'@/lib/config'","'./config.mjs'"));}
const {parseProfileInput}=await import(`file://${dir}/profile-input.mjs`);
const input={name:'Example',flowType:'vturb',bridgeUrl:'https://bridge.test',vslUrl:'https://vsl.test',affiliateUrl:'',producerLinks:[{productName:'VSL própria',url:'',weight:100}]};
const page=parseProfileInput(input);assert.equal(page.destinationType,'vsl');assert.equal(page.vslUrl,'https://vsl.test');assert.deepEqual(page.producerLinks,[]);assert.equal(page.affiliateUrl,'');
assert.throws(()=>parseProfileInput({...input,flowType:'bridge'}),/afiliado/);
assert.throws(()=>parseProfileInput({...input,vslUrl:'javascript:alert(1)'}),/VSL/);
console.log('OK: edição de VSL própria sem produto/checkout mantém destino e valida URLs.');
