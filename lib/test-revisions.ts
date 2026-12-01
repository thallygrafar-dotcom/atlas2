import { addDays, normalizeName, testConfigurationAt, testConfigurationSnapshot, testFormatsForDay, todayBR, type OperationState, type OpsProfile, type TestPlan } from './operations-model';

/** Replaces only the selected test's future plan, retaining exact prior slot history. */
export function reviseAppliedTest(state: OperationState, old: TestPlan, next: TestPlan, from: string, profiles: OpsProfile[]) {
  if (from < todayBR()) throw new Error('Escolha uma data de atualização a partir de hoje.');
  if (next.start !== old.start) throw new Error('Mantenha a data inicial do teste aplicado. Use a data de atualização para mudar a Grade.');
  const end = addDays(next.start, next.days - 1);
  if (from < next.start || from > end) throw new Error('A data de atualização deve estar dentro do novo período do teste.');
  const retainedHistory = (old.history || []).filter(h => h.until < from);
  const previous = testConfigurationSnapshot(testConfigurationAt(old, addDays(from, -1)));
  next.history = [...retainedHistory, {until: from, config: previous}];
  next.appliedAt = old.appliedAt;
  next.updatedFrom = from;
  next.rotationStart = from;
  const ownedDays = new Set(Object.entries(state.slots).filter(([,s])=>s.testId===old.id).map(([key])=>key.split('|').slice(0,2).join('|')));
  const active = new Set(profiles.filter(p=>p.active && state.plans[p.id]?.enabled && !p.verificationAt && !p.messengerBlockedAt && !p.zeroViewsAt).map(p=>p.id));
  const newPages = new Set(next.groups.flatMap(g=>g.pages));
  const oldPages = new Set([...old.groups,...(old.history || []).flatMap(h=>h.config.groups)].flatMap(g=>g.pages));
  const replacement = new Map<string,{format:number; window:string}>();
  for (const [gi,group] of next.groups.entries()) for(const id of group.pages) {
    if (!active.has(id)) throw new Error(`${next.pageNames?.[id]?.name || id} não está mais na Grade. Edite as páginas participantes.`);
    for(let d=0;d<next.days;d++) {
      const day=addDays(next.start,d); if(day<from) continue;
      testFormatsForDay(next,d,gi).forEach((format,i)=>replacement.set(`${id}|${day}|${i}`,{format,window:next.windows[i]}));
    }
  }
  for (const [key] of replacement) {
    const [id,day]=key.split('|');
    const slot=state.slots[key];
    const owner=state.plans[id]?.testDayOwners?.[day];
    if ((slot?.testId && slot.testId!==old.id) || (owner && owner!==old.id))
      throw new Error(`Outro teste já ocupa ${next.pageNames?.[id]?.name || id} em ${day}.`);
  }
  // Resolve references after validating dates, page membership, and other tests.
  for(const format of next.formats) {
    const existing = format.refId ? state.refs.find(r=>r.id===format.refId) : state.refs.find(r=>!r.archived && normalizeName(r.title)===normalizeName(format.title));
    if (format.refId && (!existing || existing.archived)) throw new Error(`A referência ${format.title} não está disponível.`);
    if(existing) format.refId=existing.id;
    else {
      format.refId=crypto.randomUUID();
      state.refs.push({id:format.refId,title:format.title,url:'',niche:'',mechanism:'',copyEn:'',copyPt:'',operation:'',archived:false});
    }
  }
  const affected = Object.keys(state.slots).filter(key=>{
    const [id,day]=key.split('|');const slot=state.slots[key];
    return day>=from && (slot.testId===old.id || (newPages.has(id) && day<=end && !slot.testId));
  });
  for(const key of affected) {
    const slot=state.slots[key];const target=replacement.get(key);
    if(slot.status===2 || slot.status===3 || slot.status===4) {
      // Keep completed/protected items, even when the new daily count is smaller.
      if(!target) state.slots[key]={...slot,extra:true};
      replacement.delete(key);continue;
    }
    if(target && slot.ref===next.formats[target.format].refId) {
      state.slots[key]={...slot,window:target.window,testId:old.id};
      replacement.delete(key);continue;
    }
    if(slot.status===1 && slot.ref) state.inventory[slot.ref]=(state.inventory[slot.ref]||0)+1;
    delete state.slots[key];
  }
  // Clear old per-day overrides only when they belong to this test and only from the cutover.
  for(const id of oldPages) {
    const plan=state.plans[id];if(!plan)continue;
    for(const day of Object.keys(plan.testDays || {})) {
      if(day<from)continue;
      const owner=plan.testDayOwners?.[day];
      const legacyOwned=!owner && ownedDays.has(`${id}|${day}`);
      if(owner===old.id || legacyOwned) {delete plan.testDays![day];if(plan.testDayOwners)delete plan.testDayOwners[day];}
    }
  }
  for(const id of newPages) {
    const plan=state.plans[id];plan.testDays ||= {};plan.testDayOwners ||= {};
    for(let d=0;d<next.days;d++) {const day=addDays(next.start,d);if(day>=from){plan.testDays[day]=next.windows.length;plan.testDayOwners[day]=old.id;if(plan.pageDailySlots)delete plan.pageDailySlots[day];}}
  }
  for(const [key,target] of replacement) state.slots[key]={ref:next.formats[target.format].refId!,status:0,window:target.window,testId:old.id};
  // Returned ready videos may cover new slots of the same reference; never rearrange prior days.
  const pending=Object.keys(state.slots).filter(key=>key.split('|')[1]>=from && state.slots[key].testId===old.id && state.slots[key].status===0)
    .sort((a,b)=>{const [ai,ad,an]=a.split('|');const [bi,bd,bn]=b.split('|');return ad.localeCompare(bd)||Number(an)-Number(bn)||ai.localeCompare(bi);});
  for(const key of pending) {const slot=state.slots[key];if((state.inventory[slot.ref]||0)>0){state.inventory[slot.ref]--;slot.status=1;if(!state.inventory[slot.ref])delete state.inventory[slot.ref];}}
  state.tests = (state.tests || []).map(t=>t.id===old.id?next:t);
  // Deliberately no changes to production logs: prepared videos moved to stock remain produced.
}
