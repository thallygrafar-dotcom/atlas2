'use client';
import { useEffect, useRef, useState, type FormEvent } from 'react';
import { Plus, FlaskConical, Pencil, CalendarDays, Trash2, Check } from 'lucide-react';
import { addDays, balancedTestGroups, isInOperationQueue, testFormatsForDay, testConfigurationAt, todayBR, type OperationState, type OpsProfile, type TestPlan } from '@/lib/operations-model';
import './tests.css';
type Props = { error?: string; state: OperationState; profiles: OpsProfile[]; busy: boolean; act: (action: string, input: Record<string, unknown>, close?: boolean) => Promise<boolean> };
const dateLabel = (s: string) => new Date(`${s}T12:00:00Z`).toLocaleDateString('pt-BR');
const colors = ['#4f74ed','#9661dd','#219b91','#d26330','#ce397d','#689c28'];
function Format({index, title, tooltip}: {index: number; title?: string; tooltip?: string}) {
  return <span className="ops-test-format" style={{'--format-color': colors[index % colors.length]} as React.CSSProperties} title={tooltip || title}>F{index + 1}{title && <span>{title}</span>}</span>;
}
export function TestWorkspace(props: Props) {
  const tests = props.state.tests || [];
  const [selected, setSelected] = useState('');
  const [editing, setEditing] = useState<TestPlan | null | undefined>(undefined);
  const [applying, setApplying] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [replaceTodo, setReplaceTodo] = useState(false);
  const [day, setDay] = useState(0);
  const test = tests.find(t => t.id === selected) || tests.at(-1);
  const pageMap = new Map(props.profiles.map(p => [p.id, p]));
  const shownDate = test ? addDays(test.start,Math.min(day,test.days-1)) : todayBR();
  const shown = test ? testConfigurationAt(test,shownDate) : undefined;
  const columns = test ? Math.max(test.groups.length,...(test.history || []).map(h=>h.config.groups.length)) : 0;
  const pages = test?.groups.reduce((n,g) => n + g.pages.length, 0) || 0;
  const production = shown ? shown.formats.map((f,index) => ({...f,index,count: 0,groups: [] as string[]})) : [];
  if (test && shown) shown.groups.forEach((g, gi) => testFormatsForDay(shown, Math.min(day, test.days - 1), gi).forEach(fi => {
    production[fi].count += g.pages.length; production[fi].groups.push(g.name);
  }));
  return <div className="ops-tests">
    <div className="ops-test-toolbar"><p>Planeje primeiro. A Grade só muda quando você confirmar a aplicação.</p><button className="ops-primary" onClick={() => setEditing(null)}><Plus /> Novo teste</button></div>
    {!tests.length ? <div className="ops-test-empty"><FlaskConical /><h3>Seu próximo teste começa aqui</h3><p>Escolha as referências, separe as páginas em grupos e visualize o rodízio.</p></div> : <>
      <label className="ops-test-picker">Teste<select value={test?.id || ''} onChange={e => {setSelected(e.target.value); setDay(0);}}>{tests.map(t => <option key={t.id} value={t.id}>{t.name} · {t.appliedAt ? 'Aplicado' : 'Planejamento'}</option>)}</select></label>
      {test && <>
        <div className="ops-test-toolbar"><div><h3>{test.name}</h3><p>{dateLabel(test.start)} a {dateLabel(addDays(test.start,test.days - 1))} · {test.appliedAt ? 'Aplicado à Grade' : 'Somente planejamento'}</p>{test.updatedFrom && <p>Última alteração na Grade a partir de {dateLabel(test.updatedFrom)}. Dias anteriores preservados.</p>}</div><div className="ops-actions"><button onClick={() => setEditing(test)} disabled={props.busy}><Pencil /> Editar plano</button>{!test.appliedAt && <><button className="ops-primary" onClick={() => {setApplying(true);setReplaceTodo(false);}} disabled={props.busy}><CalendarDays /> Aplicar à Grade</button></>}<button className="ops-test-delete" disabled={props.busy} onClick={() => setDeleting(true)}><Trash2 /> Excluir plano</button></div></div>
        <div className="ops-test-metrics">{[[pages,'páginas'],[test.groups.length,'grupos'],[test.formats.length,'formatos'],[pages * test.windows.length,'vídeos por dia']].map(([n,label]) => <div key={label}><strong>{n}</strong><span>{label}</span></div>)}</div>
        <section className="ops-test-section"><h3>Referências do teste</h3><div className="ops-test-bank">{test.formats.map((f,i) => <Format key={i} index={i} title={f.title} />)}</div></section>
        <section className="ops-test-section"><h3>Grupos fixos de páginas</h3><p>As páginas de cada perfil são distribuídas entre os grupos, mantendo os totais equilibrados.</p><div className="ops-test-groups">{test.groups.map(g => <details key={g.name}><summary>{g.name}<strong>{g.pages.length} páginas</strong></summary><ul>{g.pages.map(id => <li key={id}>{pageMap.get(id)?.name || test.pageNames?.[id]?.name || 'Página indisponível'}<small>{pageMap.get(id)?.facebookProfile || test.pageNames?.[id]?.owner}{pageMap.get(id) && (!pageMap.get(id)!.active || isInOperationQueue(pageMap.get(id)!)) ? ' · Fora da Grade' : ''}</small></li>)}</ul></details>)}</div></section>
        <section className="ops-test-section"><h3>Rodízio do teste</h3><p>As alterações valem apenas a partir da data escolhida. Cada dia mostra a versão do plano que vale naquela data. Passe o mouse no código para ver a referência.</p><div className="ops-test-table-scroll"><table><thead><tr><th>Dia</th>{Array.from({length:columns},(_,i)=><th key={i}>Grupo {String.fromCharCode(65+i)}</th>)}</tr></thead><tbody>{Array.from({length:test.days},(_,d)=>{const date=addDays(test.start,d);const config=testConfigurationAt(test,date);return <tr key={d}><th>Dia {d+1}<small>{dateLabel(date)}</small>{test.history?.some(h=>h.until===date)&&<span className="ops-test-cycle">Plano atualizado</span>}</th>{Array.from({length:columns},(_,gi)=><td key={gi}>{config.groups[gi]?<><small className="ops-test-group-size">{config.groups[gi].pages.length} páginas</small>{testFormatsForDay(config,d,gi).map((fi,i)=><div className="ops-test-assignment" key={i}><Format index={fi} tooltip={config.formats[fi].title}/><span>{config.windows[i]}</span></div>)}</>:'—'}</td>)}</tr>;})}</tbody></table></div></section>
        <section className="ops-test-section"><div className="ops-test-toolbar"><div><h3>Produção do dia</h3><p>{shown ? shown.groups.reduce((n,g)=>n+g.pages.length,0)*shown.windows.length : 0} vídeos previstos. Quantidades exatas por formato e grupo.</p></div><label>Dia<select value={Math.min(day,test.days-1)} onChange={e => setDay(Number(e.target.value))}>{Array.from({length:test.days},(_,d) => <option key={d} value={d}>Dia {d+1} · {dateLabel(addDays(test.start,d))}</option>)}</select></label></div><div className="ops-test-table-scroll"><table><thead><tr><th>Formato</th><th>Referência</th><th>Quantidade prevista</th><th>Vai para</th><th>Quantidade de vídeos prontos</th></tr></thead><tbody>{production.map(f => <tr key={f.index}><td><Format index={f.index}/></td><td>{f.title}</td><td><strong>{f.count}</strong></td><td>{f.groups.join(' · ') || 'Sem lote neste dia'}</td><td><ReadyCounter key={`${test.id}:${f.refId || f.index}`} test={test} refId={f.refId} {...props} /></td></tr>)}</tbody></table></div><p className="ops-test-note">O campo mostra os prontos deste teste mais o estoque da referência, sem contar postados. Confirmar distribui nas próximas vagas A fazer do teste e marca Pronto na Grade. Sobras ficam no estoque. Referências repetidas compartilham o mesmo total.</p></section>
      </>}
    </>}
    {editing !== undefined && <TestEditor key={editing?.id || 'new'} {...props} initial={editing} onClose={() => setEditing(undefined)} onSaved={() => {setSelected(editing?.id || '');setDay(0);setEditing(undefined);}} />}
    {deleting && test && <TestDialog title="Excluir plano de teste" onClose={() => !props.busy && setDeleting(false)}><p>Excluir o plano <strong>{test.name}</strong>?</p><p>O planejamento será removido da lista. As referências, as postagens já aplicadas à Grade e o histórico serão preservados.</p>{props.error && <p role="alert" className="form-error">{props.error}</p>}<div className="ops-actions"><button disabled={props.busy} onClick={() => setDeleting(false)}>Cancelar</button><button className="ops-test-delete" disabled={props.busy} onClick={async () => {if(await props.act('delete-test',{id:test.id},false)){setDeleting(false);setSelected('');}}}>Confirmar exclusão</button></div></TestDialog>}
    {applying && test && <TestDialog title="Aplicar teste à Grade" onClose={() => !props.busy && setApplying(false)}><p><strong>{test.name}</strong>: {pages} páginas, {test.days} dias, {pages * test.days * test.windows.length} postagens.</p><p>Os horários e a quantidade diária serão usados somente nas datas do teste. Prontos, postados, problemas e “Sem vídeo” não serão substituídos.</p><label className="ops-test-check"><input type="checkbox" checked={replaceTodo} onChange={e => setReplaceTodo(e.target.checked)}/> Substituir referências existentes apenas nas vagas “A fazer” dessas datas.</label>{props.error && <p role="alert" className="form-error">{props.error}</p>}<div className="ops-actions"><button disabled={props.busy} onClick={() => setApplying(false)}>Cancelar</button><button className="ops-primary" disabled={props.busy} onClick={async () => {if(await props.act('apply-test',{id:test.id,replaceTodo},false)) setApplying(false);}}>Confirmar aplicação</button></div></TestDialog>}
  </div>;
}
function TestDialog({title,onClose,children}: {title:string;onClose:()=>void;children:React.ReactNode}) {
  const ref=useRef<HTMLDialogElement>(null);
  useEffect(()=>{ref.current?.showModal();},[]);
  return <dialog ref={ref} className="ops-test-dialog" onCancel={e=>{e.preventDefault();onClose();}} aria-label={title}><header><h2>{title}</h2><button aria-label="Fechar" type="button" onClick={onClose}>×</button></header>{children}</dialog>;
}
function TestEditor({state,profiles,busy,act,initial,onClose,onSaved,error:serverError}: Props & {initial:TestPlan|null;onClose:()=>void;onSaved:()=>void}) {
  const eligible=profiles.filter(p=>p.active && !isInOperationQueue(p) && state.plans[p.id]?.enabled);
  const [name,setName]=useState(initial?.name || '');
  const [start,setStart]=useState(initial?.start || todayBR());
  const [days,setDays]=useState(initial?.days || 7);
  const [effectiveFrom,setEffectiveFrom]=useState(initial?.start && initial.start>todayBR()?initial.start:todayBR());
  const [confirmed,setConfirmed]=useState(false);
  const [formats,setFormats]=useState(initial?.formats || Array.from({length:6},()=>({title:'',refId:''})));
  const [windows,setWindows]=useState(initial?.windows || ['09:30','21:00']);
  const [groupCount,setGroupCount]=useState(initial?.groups.length || 3);
  const [selected,setSelected]=useState<string[]>(initial?.groups.flatMap(g=>g.pages).filter(id=>eligible.some(p=>p.id===id)) || eligible.map(p=>p.id));
  const [owner,setOwner]=useState(''); const [niche,setNiche]=useState(''); const [search,setSearch]=useState('');
  const [error,setError]=useState('');
  const visible=eligible.filter(p=>(!owner||p.facebookProfile===owner)&&(!niche||p.niche===niche)&&`${p.name} ${p.facebookProfile}`.toLocaleLowerCase().includes(search.toLocaleLowerCase()));
  const groups=groupCount>0&&groupCount<=selected.length ? balancedTestGroups(selected,groupCount,Object.fromEntries(eligible.map(p=>[p.id,p.facebookProfile]))):[];
  function resizeFormats(n:number) { if(n>=1&&n<=24) setFormats(old=>Array.from({length:n},(_,i)=>old[i]||{title:'',refId:''})); }
  async function submit(e:FormEvent) {e.preventDefault();setError('');if(!selected.length||groupCount>selected.length){setError('Selecione páginas suficientes para os grupos.');return;}if(formats.length % windows.length){setError('A quantidade de formatos precisa ser múltipla das postagens por dia.');return;} if(await act('save-test',{id:initial?.id,name,start,days,formats,windows,groups:groupCount,pages:selected,effectiveFrom},false)) onSaved();else setError('Não foi possível salvar. Confira os campos e o aviso do Atlas.');}
  return <TestDialog title={initial?'Editar plano de teste':'Novo teste'} onClose={()=>!busy&&onClose()}><form onSubmit={submit}>
    <div className="ops-test-form-grid"><label>Nome do teste<input required maxLength={120} value={name} onChange={e=>setName(e.target.value)} placeholder="Ex.: Teste de receitas — novembro"/></label><label>Data de início<input type="date" required readOnly={!!initial?.appliedAt} value={start} onChange={e=>setStart(e.target.value)}/></label><label>Duração (dias)<input type="number" min={1} max={31} required value={days} onChange={e=>setDays(Number(e.target.value))}/></label><label>Quantidade de formatos<input type="number" min={1} max={24} value={formats.length} onChange={e=>resizeFormats(Number(e.target.value))}/></label><label>Postagens por página/dia<input type="number" min={1} max={12} value={windows.length} onChange={e=>{const n=Number(e.target.value);if(n>=1&&n<=12)setWindows(old=>Array.from({length:n},(_,i)=>old[i]||`${String(8+i).padStart(2,'0')}:00`));}}/></label><label>Quantidade de grupos<input type="number" min={1} max={26} required value={groupCount} onChange={e=>setGroupCount(Number(e.target.value))}/></label></div>
    {initial?.appliedAt && <div className="ops-test-distribution"><label>Atualizar grade a partir de<input type="date" required min={todayBR()} max={addDays(start,days-1)} value={effectiveFrom} onChange={e=>{setEffectiveFrom(e.target.value);setConfirmed(false);}}/></label><p>Somente esta data em diante será atualizada. Dias anteriores e vídeos postados serão preservados. Prontos que mudarem de referência voltam ao estoque.</p><label className="ops-test-check"><input type="checkbox" required checked={confirmed} onChange={e=>setConfirmed(e.target.checked)}/> Confirmo atualizar a Grade a partir desta data.</label></div>}
    <h3>Horários</h3><div className="ops-test-windows">{windows.map((w,i)=><label key={i}>Postagem {i+1}<input type="time" required value={w} onChange={e=>setWindows(old=>old.map((v,j)=>j===i?e.target.value:v))}/></label>)}</div>
    <h3>Formatos / referências</h3><p>Escolha uma referência salva ou dê nome a uma nova. Novas referências são cadastradas ao aplicar o teste.</p><div className="ops-test-format-fields">{formats.map((f,i)=><div key={i}><Format index={i}/><select aria-label={`Referência F${i+1}`} value={f.refId||''} onChange={e=>{const ref=state.refs.find(r=>r.id===e.target.value);setFormats(old=>old.map((v,j)=>j===i?{refId:ref?.id||'',title:ref?.title||''}:v));}}><option value="">Novo formato / nome manual</option>{state.refs.filter(r=>!r.archived).map(r=><option key={r.id} value={r.id}>{r.title}</option>)}</select><input aria-label={`Nome F${i+1}`} required maxLength={160} disabled={!!f.refId} placeholder="Nome da referência" value={f.title} onChange={e=>setFormats(old=>old.map((v,j)=>j===i?{...v,title:e.target.value}:v))}/></div>)}</div>
    <h3>Páginas participantes <span className="ops-test-count">{selected.length} selecionadas</span></h3><p>Apenas páginas ativas da Grade. Arquivadas, estoque e filas de verificação ou bloqueio ficam de fora.</p><div className="ops-test-form-grid"><label>Buscar página<input value={search} onChange={e=>setSearch(e.target.value)}/></label><label>Perfil<select value={owner} onChange={e=>setOwner(e.target.value)}><option value="">Todos</option>{[...new Set(eligible.map(p=>p.facebookProfile))].sort().map(o=><option key={o}>{o}</option>)}</select></label><label>Nicho<select value={niche} onChange={e=>setNiche(e.target.value)}><option value="">Todos</option><option>ED</option><option>WL</option></select></label></div><div className="ops-actions"><button type="button" onClick={()=>setSelected(eligible.map(p=>p.id))}>Todas da Grade</button><button type="button" onClick={()=>setSelected(old=>[...new Set([...old,...visible.map(p=>p.id)])])}>Selecionar filtradas ({visible.length})</button><button type="button" onClick={()=>setSelected([])}>Limpar seleção</button></div><div className="ops-test-page-list">{visible.map(p=><label className="ops-test-check" key={p.id}><input type="checkbox" checked={selected.includes(p.id)} onChange={e=>setSelected(old=>e.target.checked?[...old,p.id]:old.filter(id=>id!==p.id))}/><span>{p.name}<small>{p.facebookProfile} · {p.niche}</small></span></label>)}</div>
    <div className="ops-test-distribution"><strong>Divisão automática por perfil</strong><p>{groups.length?groups.map(g=>`${g.name}: ${g.pages.length}`).join(' · '):'Selecione ao menos uma página por grupo.'}</p><p>{selected.length * windows.length} vídeos/dia · {selected.length * windows.length * days} no teste</p></div>{(error||serverError)&&<p role="alert" className="form-error">{serverError || error}</p>}<footer className="ops-actions"><button type="button" disabled={busy} onClick={onClose}>Cancelar</button><button type="submit" className="ops-primary" disabled={busy}>{busy?'Salvando…':initial?.appliedAt?'Salvar e atualizar Grade':'Salvar planejamento'}</button></footer>
  </form></TestDialog>;
}

function ReadyCounter({test,refId,state,profiles,busy,act,error}: Props & {test:TestPlan;refId?:string}) {
  const ids = new Set(test.groups.flatMap(g=>g.pages));
  const availableIds = new Set(profiles.filter(p=>p.active && !isInOperationQueue(p) && state.plans[p.id]?.enabled).map(p=>p.id));
  const ready = Object.entries(state.slots).filter(([key,s])=>{const [id,day]=key.split('|');return s.testId===test.id && s.ref===refId && s.status===1 && day>=todayBR() && availableIds.has(id);}).length;
  const stock = refId ? state.inventory[refId] || 0 : 0;
  const current = ready + stock;
  const [quantity,setQuantity]=useState(String(current));
  const [reducing,setReducing]=useState(false);
  const [saved,setSaved]=useState(false);
  useEffect(()=>{setQuantity(String(current));},[current]);
  const total=Number(quantity);
  const valid=quantity!=='' && Number.isInteger(total) && total>=0 && total<=10000;
  async function save(confirmReduction=false){
    if(!valid||!refId)return;
    if(total<current&&!confirmReduction){setReducing(true);return;}
    if(await act('set-test-ready',{id:test.id,ref:refId,total,confirmReduction},false)){setReducing(false);setSaved(true);}
  }
  return <div className="ops-test-ready"><div><input aria-label={`Quantidade pronta de ${state.refs.find(r=>r.id===refId)?.title || 'referência'}`} type="number" min="0" max="10000" disabled={busy||!test.appliedAt} value={quantity} onChange={e=>{setQuantity(e.target.value);setSaved(false);}}/><button type="button" disabled={busy||!test.appliedAt||!valid} onClick={()=>void save()}><Check /> {saved?'Atualizado':'Confirmar'}</button></div><small>{test.appliedAt ? `${ready} prontos na Grade · ${stock} em estoque` : 'Aplique o teste para registrar os vídeos.'}</small>{reducing&&<TestDialog title="Corrigir quantidade pronta" onClose={()=>!busy&&setReducing(false)}><p>Alterar o total de {current} para {total}? A correção retira primeiro do estoque e depois desmarca os prontos mais distantes deste teste. Postagens publicadas são preservadas.</p>{error&&<p role="alert" className="form-error">{error}</p>}<div className="ops-actions"><button onClick={()=>setReducing(false)} disabled={busy}>Cancelar</button><button onClick={()=>void save(true)} disabled={busy}>Confirmar correção</button></div></TestDialog>}</div>;
}
