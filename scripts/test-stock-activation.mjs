import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import assert from 'node:assert/strict';
import ts from 'typescript';
const dir=fs.mkdtempSync(path.join(os.tmpdir(),'atlas-stock-activation-'));
for(const name of ['operations-model','config','operations-activation']) {
 const source=fs.readFileSync(new URL(`../lib/${name}.ts`,import.meta.url),'utf8');
 const output=ts.transpileModule(source,{compilerOptions:{module:ts.ModuleKind.ESNext,target:ts.ScriptTarget.ES2022}}).outputText.replaceAll("'./config'","'./config.mjs'").replaceAll("'./operations-model'","'./operations-model.mjs'");
 fs.writeFileSync(path.join(dir,`${name}.mjs`),output);
}
const {activateStockInTransaction:activate}=await import(`file://${dir}/operations-activation.mjs`);
const {blankOperation,defaultPlan,allowedSlots,todayBR,addDays}=await import(`file://${dir}/operations-model.mjs`);
function state(){const s=blankOperation();s.stock.push({id:'stock-1',name:'Míriam Eastwood',owner:'Patricia Pereira',niche:'WL',created:'2026-11-01',checks:{photo:true}});return s;}
const input={mode:'new',domainId:'domain-1',productId:'product-1'};
function connection({archived=[],used=[],fail=false,domain=true,product=true}={}) {
 const inserts=[],updates=[],queries=[];
 return {inserts,updates,queries,async execute(sql,params){
   queries.push({sql,params});
   if(sql.startsWith('UPDATE')){if(fail)throw new Error('database failure');updates.push({sql,params});return [{},[]];}
   if(sql.startsWith('INSERT')){if(fail)throw new Error('database failure');inserts.push({sql,params});return [{},[]];}
   if(sql.includes('FROM link_domains'))return [domain?[{id:'domain-1',hostname:'example.test'}]:[],[]];
   if(sql.includes('FROM saved_products'))return [product?[{id:'product-1',name:'Produto A',affiliate_url:'https://affiliate.test/offer'}]:[],[]];
   if(sql.includes('WHERE subid'))return [used.includes(params[0])?[{id:'other'}]:[],[]];
   return [archived.filter(p=>p.id===params[0] && p.name===params[1] && !p.active),[]];
 }};
}
let s=state(),db=connection(),p=await activate(s,'stock-1',db,input);
assert.equal(db.inserts.length,1);assert.equal(p.name,'Míriam Eastwood');assert.equal(p.facebookProfile,'Patricia Pereira');assert.equal(p.niche,'WL');assert.equal(s.stock[0].linkedId,p.id);assert.equal(s.plans[p.id].enabled,true);assert.equal(p.subid,'miriam-eastwood');assert.equal(p.linkDomainId,'domain-1');assert.equal(p.offerName,'Produto A');assert.ok(db.inserts[0].params.includes('https://example.test/'));assert.ok(db.inserts[0].params.includes('https://affiliate.test/offer'));
await assert.rejects(()=>activate(s,'stock-1',db,input),/já foi/);assert.equal(db.inserts.length,1);
s=state();db=connection({used:['miriam-eastwood','miriam-eastwood-2']});p=await activate(s,'stock-1',db,input);assert.equal(p.subid,'miriam-eastwood-3');assert.equal(p.name,'Míriam Eastwood');
const archived={id:'archived-id',name:'Míriam Eastwood',active:0,subid:'old-link',niche:'WL',facebook_profile:'Outro responsável'};
s=state();s.plans[archived.id]={...defaultPlan(archived.id),posts:3,enabled:false};s.slots['archived-id|2026-10-29|0']={ref:'ref-a',status:2};const history=JSON.stringify(s.slots);
db=connection({archived:[archived]});p=await activate(s,'stock-1',db,{...input,mode:'restore',restoreId:archived.id});
assert.equal(db.inserts.length,0);assert.equal(db.updates.length,1);assert.equal(p.id,archived.id);assert.equal(p.subid,'old-link');assert.equal(p.facebookProfile,'Patricia Pereira');assert.equal(s.plans[p.id].posts,3);assert.equal(s.plans[p.id].enabled,true);assert.equal(JSON.stringify(s.slots),history);assert.ok(!db.updates[0].sql.includes('subid ='));
s=state();db=connection({archived:[archived],used:['miriam-eastwood']});p=await activate(s,'stock-1',db,input);assert.notEqual(p.id,archived.id);assert.equal(db.updates.length,0);assert.equal(p.subid,'miriam-eastwood-2');
for(const options of [{domain:false},{product:false},{fail:true}]) {s=state();db=connection(options);await assert.rejects(()=>activate(s,'stock-1',db,input));assert.equal(s.stock[0].linkedId,undefined);assert.equal(Object.keys(s.plans).length,0);}
await assert.rejects(()=>activate(state(),'stock-1',connection(),{}),/Escolha/);
await assert.rejects(()=>activate(state(),'stock-1',connection({archived:[{...archived,active:1}]}),{...input,mode:'restore',restoreId:archived.id}),/não está mais disponível/);
await assert.rejects(()=>activate(state(),'stock-1',connection({archived:[{...archived,name:'Outra'}]}),{...input,mode:'restore',restoreId:archived.id}));
await assert.rejects(()=>activate(state(),'missing',connection(),input),/não encontrada/);
console.log('OK: escolha explícita, criação independente de homônimas, sufixos sequenciais, recuperação por ID arquivado com histórico, responsável do estoque, domínio/produto, validação e reenvio sem duplicar.');

s=state();db=connection();p=await activate(s,'stock-1',db,input);
let plan=s.plans[p.id];const today=todayBR();assert.equal(plan.posts,3);
assert.deepEqual([0,1,2,3,7].map(n=>allowedSlots(plan,addDays(today,n))),[1,2,3,3,3]);
plan.testDays={[today]:3,[addDays(today,1)]:3};assert.equal(allowedSlots(plan,today),1);assert.equal(allowedSlots(plan,addDays(today,1)),2);
assert.equal(allowedSlots(plan,addDays(today,-1)),0);
s=state();s.plans[archived.id]={...defaultPlan(archived.id),start:addDays(today,-7),posts:2,enabled:false};
db=connection({archived:[archived]});p=await activate(s,'stock-1',db,{...input,mode:'restore',restoreId:archived.id});plan=s.plans[p.id];
assert.equal(allowedSlots(plan,addDays(today,-1)),2);assert.deepEqual([0,1,2].map(n=>allowedSlots(plan,addDays(today,n))),[1,2,3]);
console.log('OK: maturação automática 1/2/3 por data de entrada, limite durante testes e passado preservado.');

s=state();db=connection({product:false});p=await activate(s,'stock-1',db,{mode:'new',domainId:'domain-1',destination:'vsl',vslUrl:'https://my-vsl.test/watch'});
assert.equal(db.queries.filter(q=>q.sql.includes('FROM saved_products')).length,0);
let args=db.inserts[0].params;assert.equal(args[6],'vturb');assert.equal(args[8],'vsl');assert.equal(args[9],'https://my-vsl.test/watch');assert.equal(args[10],'');assert.equal(args[11],'[]');
assert.equal(s.plans[p.id].posts,3);
s=state();db=connection({archived:[archived],product:false});p=await activate(s,'stock-1',db,{mode:'restore',restoreId:archived.id,domainId:'domain-1',destination:'vsl',vslUrl:'https://my-vsl.test/watch',checkoutUrl:'https://checkout.test/offer'});
args=db.updates[0].params;assert.equal(args[7],'vturb');assert.equal(args[8],'vsl');assert.equal(args[9],'https://my-vsl.test/watch');assert.equal(args[5],'https://checkout.test/offer');assert.equal(p.subid,archived.subid);
for(const url of ['', 'javascript:alert(1)', 'ftp://host/file'])await assert.rejects(()=>activate(state(),'stock-1',connection(),{...input,destination:'vsl',vslUrl:url}),/VSL/);
await assert.rejects(()=>activate(state(),'stock-1',connection(),{...input,destination:'vsl',vslUrl:'https://vsl.test',checkoutUrl:'bad'}),/checkout/);
console.log('OK: VSL própria sem produto salvo, fluxo Bridge→VSL, checkout opcional, recuperação e validação de URLs.');
