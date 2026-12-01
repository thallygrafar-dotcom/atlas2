import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import assert from 'node:assert/strict';
import ts from 'typescript';
const dir=fs.mkdtempSync(path.join(os.tmpdir(),'atlas-test-plans-'));
for(const name of ['operations-model','test-revisions','operations-actions']) {
 const js=ts.transpileModule(fs.readFileSync(new URL(`../lib/${name}.ts`,import.meta.url),'utf8'),{compilerOptions:{module:ts.ModuleKind.ESNext,target:ts.ScriptTarget.ES2022}}).outputText.replaceAll("'./operations-model'","'./operations-model.mjs'").replaceAll("'./test-revisions'","'./test-revisions.mjs'");
 fs.writeFileSync(path.join(dir,`${name}.mjs`),js);
}
const m=await import(`file://${dir}/operations-model.mjs`);
const {applyOperation}=await import(`file://${dir}/operations-actions.mjs`);
const pages=Array.from({length:86},(_,i)=>({id:`p${i}`,name:`Page ${String(i).padStart(3,'0')}`,facebookProfile:'Ana',niche:'ED',offerName:'X',active:true}));
function setup() { const s=m.blankOperation();for(const p of pages)s.plans[p.id]=m.defaultPlan(p.id);return s; }
const input={name:'Seis referências',start:m.addDays(m.todayBR(),7),days:7,windows:['09:30','21:00'],formats:Array.from({length:6},(_,i)=>({title:`Formato ${i+1}`})),groups:3,pages:pages.map(p=>p.id)};
const s=setup();applyOperation(s,'save-test',input,pages);const test=s.tests[0];
assert.deepEqual(test.groups.map(g=>g.pages.length),[29,29,28]);
assert.equal(new Set(test.groups.flatMap(g=>g.pages)).size,86);
assert.deepEqual(s.slots,{});assert.equal(s.refs.length,0);
assert.deepEqual(m.testFormatsForDay(test,0,0),[0,1]);
assert.deepEqual(m.testFormatsForDay(test,1,0),[2,3]);
assert.deepEqual(m.testFormatsForDay(test,2,0),[4,5]);
assert.deepEqual(m.testFormatsForDay(test,3,0),[1,0]);
assert.deepEqual(m.testFormatsForDay(test,6,0),[0,1]);
for(let g=0;g<3;g++)assert.equal(new Set([0,1,2].flatMap(d=>m.testFormatsForDay(test,d,g))).size,6);
const production=[0,0,0,0,0,0];test.groups.forEach((g,gi)=>m.testFormatsForDay(test,0,gi).forEach(fi=>production[fi]+=g.pages.length));assert.deepEqual(production,[29,29,29,29,28,28]);
applyOperation(s,'apply-test',{id:test.id},pages);
assert.equal(Object.keys(s.slots).length,1204);assert.equal(s.refs.length,6);assert.ok(test.appliedAt);
assert.equal(m.allowedSlots(s.plans.p0,input.start),2);assert.equal(m.allowedSlots(s.plans.p0,m.addDays(input.start,7)),1);
assert.equal(s.slots[m.slotKey('p0',input.start,0)].window,'09:30');
assert.equal(s.slots[m.slotKey('p0',input.start,0)].testId,test.id);
applyOperation(s,'slot',{key:m.slotKey('p0',input.start,0),ref:s.slots[m.slotKey('p0',input.start,0)].ref,status:2},pages);
assert.equal(s.slots[m.slotKey('p0',input.start,0)].window,'09:30');
assert.throws(()=>applyOperation(s,'apply-test',{id:test.id},pages),/já foi aplicado/);
for(const status of [1,2,3,4]) {
 const state=setup();applyOperation(state,'save-test',input,pages);
 const key=m.slotKey('p0',input.start,0);state.slots[key]={status,ref:'old'};const before=JSON.stringify(state);
 assert.throws(()=>applyOperation(state,'apply-test',{id:state.tests[0].id,replaceTodo:true},pages),/Conflito/);
 assert.equal(JSON.stringify(state),before);
}
const todo=setup();applyOperation(todo,'save-test',input,pages);todo.slots[m.slotKey('p0',input.start,0)]={status:0,ref:'old'};
assert.throws(()=>applyOperation(todo,'apply-test',{id:todo.tests[0].id},pages),/Conflito/);
applyOperation(todo,'apply-test',{id:todo.tests[0].id,replaceTodo:true},pages);
assert.notEqual(todo.slots[m.slotKey('p0',input.start,0)].ref,'old');
assert.throws(()=>applyOperation(setup(),'save-test',{...input,groups:87},pages),/Quantidade|grupo/);
assert.throws(()=>applyOperation(setup(),'save-test',{...input,formats:input.formats.slice(0,5)},pages),/múltipla/);
assert.throws(()=>applyOperation(setup(),'save-test',input,pages.map((p,i)=>i? p:{...p,verificationAt:'yes'})),/Grade/);
const retired=setup();applyOperation(retired,'save-test',input,pages);assert.throws(()=>applyOperation(retired,'apply-test',{id:retired.tests[0].id},pages.map((p,i)=>i?p:{...p,active:false})),/ativa/);
console.log('OK: 86 páginas em 29/29/28, cobertura dos 6 formatos, inversão de horários, 172 vídeos/dia, plano sem alterar Grade, aplicação única e conflitos preservados.');
const ownerSizes=[22,19,15,12,10,8];
let cursor=0;
const mixed=ownerSizes.flatMap((size,owner)=>Array.from({length:size},()=>({...pages[cursor++],facebookProfile:`Perfil ${owner}`})));
const grouped=setup();applyOperation(grouped,'save-test',input,mixed);
const groups=grouped.tests[0].groups;
assert.deepEqual(groups.map(g=>g.pages.length),[29,29,28]);
for(let owner=0;owner<ownerSizes.length;owner++){
 const counts=groups.map(g=>g.pages.filter(id=>mixed.find(p=>p.id===id).facebookProfile===`Perfil ${owner}`).length);
 assert.ok(Math.max(...counts)-Math.min(...counts)<=1,`${owner}: ${counts}`);
 if(owner===0)assert.deepEqual([...counts].sort((a,b)=>b-a),[8,7,7]);
}
const beforeDelete={slots:JSON.stringify(s.slots),refs:JSON.stringify(s.refs),plans:JSON.stringify(s.plans)};
applyOperation(s,'delete-test',{id:test.id},pages);
assert.equal(s.tests.length,0);
assert.equal(JSON.stringify(s.slots),beforeDelete.slots);
assert.equal(JSON.stringify(s.refs),beforeDelete.refs);
assert.equal(JSON.stringify(s.plans),beforeDelete.plans);
applyOperation(grouped,'delete-test',{id:grouped.tests[0].id},mixed);
assert.equal(grouped.tests.length,0);
assert.throws(()=>applyOperation(grouped,'delete-test',{id:'missing'},mixed),/não encontrado/);
console.log('OK: perfil com 22 páginas distribuído em 8/7/7, totais 29/29/28; exclusão do plano preserva Grade, referências e histórico.');
for(let trial=1;trial<=100;trial++){
 const ids=Array.from({length:86},(_,i)=>String(i));
 const owners=Object.fromEntries(ids.map((id,i)=>[id,`owner-${(i*i+trial*i)%13}`]));
 const balanced=m.balancedTestGroups(ids,3,owners);
 assert.deepEqual(balanced.map(g=>g.pages.length),[29,29,28]);
 for(const owner of new Set(Object.values(owners))){
  const counts=balanced.map(g=>g.pages.filter(id=>owners[id]===owner).length);
  assert.ok(Math.max(...counts)-Math.min(...counts)<=1,`${owner}: ${counts}`);
 }
}

const repeated=setup();applyOperation(repeated,'save-test',{...input,formats:input.formats.map(()=>({title:'Mesmo nome'}))},pages);assert.equal(repeated.tests[0].formats.length,6);
assert.throws(()=>applyOperation(setup(),'save-test',{...input,formats:input.formats.map((f,i)=>i===2?{title:''}:f)},pages),/formato F3/);
console.log('OK: nomes repetidos aceitos e campo vazio identifica o formato correto.');
const productionState=setup();applyOperation(productionState,'save-test',input,pages);const productionTest=productionState.tests[0];applyOperation(productionState,'apply-test',{id:productionTest.id},pages);
const productionRef=productionTest.formats[0].refId;
const refKeys=Object.keys(productionState.slots).filter(k=>productionState.slots[k].ref===productionRef);
productionState.slots[refKeys[0]].status=2;
productionState.slots[refKeys[1]].status=3;
productionState.slots[refKeys[2]].status=4;
const savedWindow=productionState.slots[refKeys[3]].window;
const setReady=total=>applyOperation(productionState,'set-test-ready',{id:productionTest.id,ref:productionRef,total},pages);
setReady(10);
assert.equal(refKeys.filter(k=>productionState.slots[k].status===1).length,10);
assert.equal(productionState.slots[refKeys[0]].status,2);assert.equal(productionState.slots[refKeys[1]].status,3);assert.equal(productionState.slots[refKeys[2]].status,4);
assert.equal(productionState.slots[refKeys[3]].window,savedWindow);
const produced=productionState.production.reduce((n,p)=>n+p.quantity,0);setReady(10);assert.equal(productionState.production.reduce((n,p)=>n+p.quantity,0),produced);
assert.throws(()=>setReady(5),/Confirme/);
applyOperation(productionState,'set-test-ready',{id:productionTest.id,ref:productionRef,total:5,confirmReduction:true},pages);
assert.equal(refKeys.filter(k=>productionState.slots[k].status===1).length,5);
setReady(500);
const readyCount=refKeys.filter(k=>productionState.slots[k].status===1).length;
assert.equal(readyCount+(productionState.inventory[productionRef]||0),500);
assert.equal(productionState.slots[refKeys[0]].status,2);
const draft=setup();applyOperation(draft,'save-test',input,pages);assert.throws(()=>applyOperation(draft,'set-test-ready',{id:draft.tests[0].id,ref:'x',total:10},pages),/Aplique/);
console.log('OK: total pronto refletido na Grade, sem duplicar confirmações; postados/problemas/Sem vídeo preservados, sobra em estoque e redução exige confirmação.');
const revisionState=setup();for(const p of pages)revisionState.plans[p.id].posts=2;
applyOperation(revisionState,'save-test',input,pages);let revisionTest=revisionState.tests[0];applyOperation(revisionState,'apply-test',{id:revisionTest.id},pages);
const cut=m.addDays(input.start,2);
const beforeHistory=Object.fromEntries(Object.entries(revisionState.slots).filter(([key])=>key.split('|')[1]<cut).map(([key,s])=>[key,structuredClone(s)]));
const changedReadyKey=m.slotKey('p0',cut,0);revisionState.slots[changedReadyKey].status=1;const returnedRef=revisionState.slots[changedReadyKey].ref;
const futurePosted=m.slotKey('p1',cut,1);revisionState.slots[futurePosted].status=2;const protectedPosted=structuredClone(revisionState.slots[futurePosted]);
applyOperation(revisionState,'save-test',{...input,id:revisionTest.id,effectiveFrom:cut,windows:['09:00','14:00','21:00'],formats:input.formats.map((f,i)=>({title:`Novo formato ${i+1}`}))},pages);
revisionTest=revisionState.tests[0];
for(const [key,slot] of Object.entries(beforeHistory))assert.deepEqual(revisionState.slots[key],slot);
assert.equal(m.allowedSlots(revisionState.plans.p0,input.start),2);assert.equal(m.allowedSlots(revisionState.plans.p0,cut),3);assert.equal(revisionState.plans.p0.posts,2);
assert.equal(m.allowedSlots(revisionState.plans.p0,m.addDays(input.start,7)),2);
assert.deepEqual(revisionState.slots[futurePosted],protectedPosted);
assert.equal(revisionState.inventory[returnedRef],1);
assert.equal(m.testConfigurationAt(revisionTest,m.addDays(cut,-1)).windows.length,2);assert.equal(m.testConfigurationAt(revisionTest,cut).windows.length,3);
assert.deepEqual(m.testFormatsForDay(m.testConfigurationAt(revisionTest,cut),2,0),[0,1,2]);
assert.equal(revisionState.slots[m.slotKey('p0',cut,2)].window,'21:00');assert.equal(revisionState.slots[m.slotKey('p0',cut,2)].status,0);
assert.equal(Object.keys(revisionState.slots).filter(k=>k.startsWith(`p0|${cut}|`)).length,3);
const cut2=m.addDays(input.start,4);const priorSecond=JSON.stringify(Object.fromEntries(Object.entries(revisionState.slots).filter(([k])=>k.split('|')[1]<cut2)));
applyOperation(revisionState,'save-test',{...input,id:revisionTest.id,effectiveFrom:cut2,windows:['10:00']},pages);
revisionTest=revisionState.tests[0];assert.equal(m.testConfigurationAt(revisionTest,m.addDays(cut2,-1)).windows.length,3);assert.equal(m.testConfigurationAt(revisionTest,cut2).windows.length,1);
assert.equal(JSON.stringify(Object.fromEntries(Object.entries(revisionState.slots).filter(([k])=>k.split('|')[1]<cut2))),priorSecond);
assert.equal(Object.keys(revisionState.slots).filter(k=>k.startsWith(`p0|${cut2}|`)).length,1);
const cut3=m.addDays(input.start,3);const priorThird=JSON.stringify(Object.fromEntries(Object.entries(revisionState.slots).filter(([k])=>k.split('|')[1]<cut3)));
applyOperation(revisionState,'save-test',{...input,id:revisionTest.id,effectiveFrom:cut3,windows:['08:00','20:00']},pages);
revisionTest=revisionState.tests[0];assert.equal(m.testConfigurationAt(revisionTest,cut).windows.length,3);assert.equal(m.testConfigurationAt(revisionTest,cut3).windows.length,2);
assert.equal(JSON.stringify(Object.fromEntries(Object.entries(revisionState.slots).filter(([k])=>k.split('|')[1]<cut3))),priorThird);
const unchanged=JSON.stringify(revisionState);
assert.throws(()=>applyOperation(revisionState,'save-test',{...input,id:revisionTest.id,effectiveFrom:m.addDays(m.todayBR(),-1)},pages),/a partir de hoje/);
assert.equal(JSON.stringify(revisionState),unchanged);
console.log('OK: edição de aplicado por data, 3 vagas sobre configuração de 2, passado intacto, postados protegidos, prontos devolvidos ao estoque e versões históricas preservadas.');
const pageOverride=setup();applyOperation(pageOverride,'save-test',{...input,start:m.addDays(m.todayBR(),-2)},pages);const activeTest=pageOverride.tests[0];
// Fixture an already-applied test with past and future dates.
activeTest.appliedAt=new Date().toISOString();
for(const p of pages) for(let d=0;d<7;d++){const day=m.addDays(activeTest.start,d);(pageOverride.plans[p.id].testDays ||= {})[day]=2;(pageOverride.plans[p.id].testDayOwners ||= {})[day]=activeTest.id;pageOverride.slots[m.slotKey(p.id,day,0)]={ref:'',status:0,testId:activeTest.id};pageOverride.slots[m.slotKey(p.id,day,1)]={ref:'',status:0,testId:activeTest.id};}
const oldDay=m.addDays(m.todayBR(),-1);const oldSlots=JSON.stringify(Object.fromEntries(Object.entries(pageOverride.slots).filter(([k])=>k.split('|')[1]<m.todayBR())));
const oldPlan=structuredClone(pageOverride.plans.p0);
applyOperation(pageOverride,'plan',{...oldPlan,profileId:'p0',posts:3},pages);
assert.equal(m.allowedSlots(pageOverride.plans.p0,m.todayBR()),3);
assert.equal(m.allowedSlots(pageOverride.plans.p0,m.addDays(m.todayBR(),1)),3);
assert.equal(m.allowedSlots(pageOverride.plans.p0,oldDay),2);
assert.equal(JSON.stringify(Object.fromEntries(Object.entries(pageOverride.slots).filter(([k])=>k.split('|')[1]<m.todayBR()))),oldSlots);
// Re-saving an already configured 3/day page repairs the older conflicting test override.
pageOverride.plans.p1.posts=3;applyOperation(pageOverride,'plan',{...pageOverride.plans.p1,profileId:'p1',posts:3},pages);
assert.equal(m.allowedSlots(pageOverride.plans.p1,m.todayBR()),3);
// A subsequent explicit test revision takes precedence again for its updated future dates.
applyOperation(pageOverride,'save-test',{...input,id:activeTest.id,start:activeTest.start,effectiveFrom:m.todayBR(),windows:['09:00','15:00','21:00']},pages);
assert.equal(m.allowedSlots(pageOverride.plans.p0,m.todayBR()),3);
assert.equal(pageOverride.plans.p0.pageDailySlots?.[m.todayBR()],undefined);
console.log('OK: página 3/dia cria V1/V2/V3 sobre teste 2/dia; passado preservado, configuração já salva reparada e edição de teste continua prioritária.');
