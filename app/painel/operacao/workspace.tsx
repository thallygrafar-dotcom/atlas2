'use client';
import {
  useEffect,
  useMemo,
  useRef,
  useState,
  type FormEvent,
  type ReactNode,
} from 'react';
import {
  Archive,
  BarChart3,
  CalendarDays,
  Check,
  ChevronLeft,
  ChevronRight,
  ClipboardList,
  Copy,
  EyeOff,
  Film,
  MessageSquareOff,
  Minus,
  Plus,
  Search,
  Settings2,
  ShieldCheck,
  Wallet,
  X,
} from 'lucide-react';
import {
  addDays,
  allowedSlots,
  defaultPlan,
  demandFor,
  nextSlotStatus,
  importCandidates,
  isInOperationQueue,
  monday,
  operationBI,
  slotKey,
  todayBR,
  weekDays,
  type Cost,
  type LegacyBackup,
  type OperationState,
  type OpsProfile,
  type Reference,
  type StockPage,
} from '@/lib/operations-model';
import './operations.css';
import './readability.css';
import './grade-clicks.css';
import { OperationBI } from './bi';
import { TestWorkspace } from './tests';
import type { LinkDomain, SavedProduct } from '@/db';
import { ArchiveReasonDialog } from '../archive-reason-dialog';

type Modal = {
  kind:
    | 'plan'
    | 'reference'
    | 'slot'
    | 'schedule'
    | 'stock'
    | 'activate'
    | 'cost'
    | 'production'
    | 'import';
  id?: string;
  key?: string;
} | null;
type Orders = {
  currency: string;
  status: string;
  amount: number;
  sales: number;
}[];
const dateLabel = (d: string) =>
  new Date(`${d}T12:00:00Z`).toLocaleDateString('pt-BR', {
    day: '2-digit',
    month: '2-digit',
  });
const money = (n: number, currency = 'BRL') =>
  n.toLocaleString('pt-BR', { style: 'currency', currency });
const statusNames = ['A fazer', 'Pronto', 'Postado', 'Problema', 'Sem vídeo'];
const stockChecklist = [
  { key: 'nome', label: 'Nome' },
  { key: 'foto', label: 'Foto' },
  { key: 'capa', label: 'Capa' },
  { key: 'bio', label: 'Bio' },
  { key: 'endereco', label: 'Endereço' },
  { key: 'tel', label: 'Tel' },
  { key: 'paises', label: 'Países' },
] as const;
const operationSections = [
  { key: 'bi', label: 'BI', icon: BarChart3 },
  { key: 'grade', label: 'Grade', icon: CalendarDays },
  { key: 'tests', label: 'Testes', icon: ClipboardList },
  { key: 'refs', label: 'Referências', icon: Film },
  { key: 'production', label: 'Vídeos para fazer', icon: ClipboardList },
] as const;
const [verification, messenger, zeroViews] = [
  {
    key: 'verification',
    label: 'Verificação',
    field: 'verificationPending',
    action: 'Enviar para verificação',
    icon: ShieldCheck,
  },
  {
    key: 'messenger',
    label: 'Messenger Bloqueado',
    field: 'messengerBlocked',
    action: 'Marcar Messenger bloqueado',
    icon: MessageSquareOff,
  },
  {
    key: 'zero-views',
    label: 'Views zerada',
    field: 'zeroViewsPending',
    action: 'Marcar views zerada',
    icon: EyeOff,
  },
] as const;
const operationQueues = [verification, messenger, zeroViews];
type Queue = (typeof operationQueues)[number];
type OperationTab = (typeof operationSections)[number]['key'] | Queue['key'];
const isOperationTab = (value: unknown): value is OperationTab =>
  [...operationSections, ...operationQueues].some((item) => item.key === value);
const operationViewKey = 'clickatlas-operation-view-v1';
type SavedOperationView = {
  tab?: OperationTab;
  week?: string;
  scrollY?: number;
  gradeLeft?: number;
};
const values = (event: FormEvent<HTMLFormElement>) =>
  Object.fromEntries(new FormData(event.currentTarget).entries());

export function OperationsWorkspace({
  initial,
  profiles: initialProfiles,
  mode,
  suggestedRate,
  domains = [],
  products = [],
  archivedPages = [],
}: {
  initial: { revision: number; state: OperationState };
  profiles: OpsProfile[];
  mode: 'operation' | 'stock' | 'finance';
  suggestedRate: number;
  domains?: LinkDomain[];
  products?: SavedProduct[];
  archivedPages?: { id: string; name: string; facebookProfile: string; subid: string }[];
}) {
  const [data, setData] = useState(initial);
  const [profiles, setProfiles] = useState(initialProfiles);
  const state = data.state;
  const [tab, setTab] = useState<OperationTab>('bi');
  const [week, setWeek] = useState(monday(todayBR()));
  const [viewReady, setViewReady] = useState(mode !== 'operation');
  const days = weekDays(week);
  const [owner, setOwner] = useState('');
  const [niche, setNiche] = useState('');
  const [search, setSearch] = useState('');
  const [countryGroup, setCountryGroup] = useState('');
  const [situation, setSituation] = useState('');
  const [automation, setAutomation] = useState('');
  const [mechanism, setMechanism] = useState('');
  const [pending, setPending] = useState('');
  const [modal, setModal] = useState<Modal>(null);
  const [activationDestination, setActivationDestination] = useState('producer');
  const [discarding, setDiscarding] = useState<OpsProfile | null>(null);
  const [archivingOwner, setArchivingOwner] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [message, setMessage] = useState('');
  const [backup, setBackup] = useState<LegacyBackup | null>(null);
  const [backupHash, setBackupHash] = useState('');
  const [mapping, setMapping] = useState<Record<string, string>>({});
  const [month, setMonth] = useState(todayBR().slice(0, 7));
  const [orders, setOrders] = useState<Orders>([]);
  const [ordersError, setOrdersError] = useState('');
  const [ordersLoading, setOrdersLoading] = useState(false);
  const [showArchiveRefs, setShowArchiveRefs] = useState(false);
  const [showArchivedCosts, setShowArchivedCosts] = useState(false);
  const [stockSearch, setStockSearch] = useState('');
  const [stockOwner, setStockOwner] = useState('');
  const [queueOwners, setQueueOwners] = useState<
    Partial<Record<Queue['key'], string>>
  >({});
  const [stockNiche, setStockNiche] = useState('');
  const [stockStatus, setStockStatus] = useState('preparation');
  const [productionView, setProductionView] = useState('reference');
  const modalRef = useRef<HTMLDialogElement>(null);
  const gradeRef = useRef<HTMLDivElement>(null);
  const restoredViewRef = useRef(false);
  const filtered = useMemo(
    () =>
      profiles.filter(
        (p) =>
          !isInOperationQueue(p) &&
          (!owner || p.facebookProfile === owner) &&
          (!niche || p.niche === niche) &&
          (!countryGroup ||
            (state.plans[p.id]?.countryGroup || '') === countryGroup) &&
          (!situation ||
            String(state.plans[p.id]?.situation || 0) === situation) &&
          (!automation ||
            !!state.plans[p.id]?.dmReady === (automation === 'yes')) &&
          (!mechanism || state.plans[p.id]?.mechanism === mechanism) &&
          `${p.name} ${p.offerName} ${p.facebookProfile} ${state.plans[p.id]?.mechanism || ''}`
            .toLocaleLowerCase('pt-BR')
            .includes(search.toLocaleLowerCase('pt-BR')),
      ),
    [
      profiles,
      owner,
      niche,
      search,
      countryGroup,
      situation,
      automation,
      mechanism,
      state.plans,
    ],
  );
  const scheduled = filtered.filter((p) => {
    const plan = state.plans[p.id];
    if (!plan?.enabled) return false;
    if (!pending) return true;
    return (pending === 'today' ? [todayBR()] : days).some((d) =>
      Array.from(
        { length: allowedSlots(plan, d) },
        (_, i) => state.slots[slotKey(p.id, d, i)]?.status || 0,
      ).some((status) => status !== 2 && status !== 4),
    );
  });
  const enabledProfiles = profiles.filter(
    (p) => !isInOperationQueue(p) && state.plans[p.id]?.enabled,
  );
  const verificationQueue = profiles.filter((p) => p.verificationAt);
  const messengerQueue = profiles
    .filter((p) => p.messengerBlockedAt)
    .sort((a, b) => a.messengerBlockedAt!.localeCompare(b.messengerBlockedAt!));
  const zeroViewsQueue = profiles.filter((p) => p.zeroViewsAt);
  const queuePages = {
    verification: verificationQueue,
    messenger: messengerQueue,
    'zero-views': zeroViewsQueue,
  };
  const queueTab = operationQueues.find((queue) => queue.key === tab)?.key;
  const currentQueue = queueTab ? queuePages[queueTab] : [];
  const currentQueueOwners = [
    ...new Set(
      currentQueue.map((page) => page.facebookProfile || 'Sem responsável'),
    ),
  ].sort((a, b) => a.localeCompare(b, 'pt-BR'));
  const selectedQueueOwner = queueTab ? queueOwners[queueTab] || '' : '';
  const visibleQueue = currentQueue.filter(
    (page) =>
      !selectedQueueOwner ||
      (page.facebookProfile || 'Sem responsável') === selectedQueueOwner,
  );
  const stockOwners = useMemo(
    () =>
      [...new Set(state.stock.map((p) => p.owner).filter(Boolean))].sort(
        (a, b) => a.localeCompare(b, 'pt-BR'),
      ),
    [state.stock],
  );
  const stockNiches = useMemo(
    () =>
      [...new Set(state.stock.map((p) => p.niche).filter(Boolean))].sort(
        (a, b) => a.localeCompare(b, 'pt-BR'),
      ),
    [state.stock],
  );
  const filteredStock = useMemo(() => {
    const term = stockSearch.trim().toLocaleLowerCase('pt-BR');
    return state.stock.filter((page) => {
      if (stockOwner && page.owner !== stockOwner) return false;
      if (stockNiche && page.niche !== stockNiche) return false;
      if (stockStatus === 'preparation' && page.linkedId) return false;
      if (stockStatus === 'linked' && !page.linkedId) return false;
      if (
        term &&
        !`${page.name} ${page.owner} ${page.niche}`
          .toLocaleLowerCase('pt-BR')
          .includes(term)
      )
        return false;
      return true;
    });
  }, [state.stock, stockNiche, stockOwner, stockSearch, stockStatus]);
  useEffect(() => {
    const grid = gradeRef.current;
    if (!grid || tab !== 'grade' || week !== monday(todayBR())) return;
    const current = grid.querySelector<HTMLElement>('thead .ops-today');
    const first = grid.querySelector<HTMLElement>('thead th');
    if (current && first) {
      grid.scrollLeft = Math.max(
        0,
        current.getBoundingClientRect().left -
          grid.getBoundingClientRect().left +
          grid.scrollLeft -
          first.getBoundingClientRect().width,
      );
    }
  }, [week, tab, scheduled.length]);
  useEffect(() => {
    if (mode !== 'operation') return;
    let saved: SavedOperationView = {};
    try {
      saved = JSON.parse(sessionStorage.getItem(operationViewKey) || '{}');
    } catch {
      saved = {};
    }
    const params = new URLSearchParams(window.location.search);
    const requestedTab = params.get('aba') || saved.tab;
    const requestedWeek = params.get('semana') || saved.week;
    const nextTab = isOperationTab(requestedTab) ? requestedTab : 'bi';
    const nextWeek =
      typeof requestedWeek === 'string' &&
      /^\d{4}-\d{2}-\d{2}$/.test(requestedWeek)
        ? monday(requestedWeek)
        : monday(todayBR());
    setTab(nextTab);
    setWeek(nextWeek);
    params.set('aba', nextTab);
    params.set('semana', nextWeek);
    window.history.replaceState(
      window.history.state,
      '',
      `${window.location.pathname}?${params.toString()}`,
    );
    setViewReady(true);
  }, [mode]);
  useEffect(() => {
    if (mode !== 'operation' || !viewReady || restoredViewRef.current) return;
    let saved: SavedOperationView = {};
    try {
      saved = JSON.parse(sessionStorage.getItem(operationViewKey) || '{}');
    } catch {
      saved = {};
    }
    restoredViewRef.current = true;
    const firstFrame = requestAnimationFrame(() => {
      requestAnimationFrame(() => {
        window.scrollTo({ top: Math.max(0, saved.scrollY || 0), left: 0 });
        if (gradeRef.current && tab === 'grade')
          gradeRef.current.scrollLeft = Math.max(0, saved.gradeLeft || 0);
      });
    });
    return () => cancelAnimationFrame(firstFrame);
  }, [mode, tab, viewReady]);
  useEffect(() => {
    if (mode !== 'operation' || !viewReady) return;
    const saveView = () => {
      try {
        sessionStorage.setItem(
          operationViewKey,
          JSON.stringify({
            tab,
            week,
            scrollY: window.scrollY,
            gradeLeft: gradeRef.current?.scrollLeft || 0,
          } satisfies SavedOperationView),
        );
      } catch {
        // A navegação continua funcionando mesmo se o navegador bloquear storage.
      }
    };
    window.addEventListener('pagehide', saveView);
    window.addEventListener('beforeunload', saveView);
    return () => {
      window.removeEventListener('pagehide', saveView);
      window.removeEventListener('beforeunload', saveView);
      saveView();
    };
  }, [mode, tab, viewReady, week]);
  const owners = [...new Set(profiles.map((p) => p.facebookProfile))].sort();
  const niches = [
    ...new Set(
      profiles
        .map((p) => p.niche)
        .concat(state.refs.map((r) => r.niche))
        .filter(Boolean),
    ),
  ].sort();
  const refs = state.refs.filter(
    (r) =>
      r.archived === showArchiveRefs &&
      (!niche || r.niche === niche) &&
      `${r.title} ${r.mechanism}`.toLowerCase().includes(search.toLowerCase()),
  );
  const { demand, noReference, readyCount, postedCount } = demandFor(
    state,
    tab === 'grade' ? scheduled : tab === 'bi' ? [] : filtered,
    days,
  );
  const filteredIds = new Set(filtered.map((p) => p.id));
  const futureReadyByReference: Record<string, number> = {};
  for (const [key, slot] of Object.entries(state.slots)) {
    const [profileId, day] = key.split('|');
    if (
      slot.status !== 1 ||
      !slot.ref ||
      day < todayBR() ||
      !filteredIds.has(profileId) ||
      !state.plans[profileId]?.enabled
    )
      continue;
    futureReadyByReference[slot.ref] =
      (futureReadyByReference[slot.ref] || 0) + 1;
  }
  const totalMissing = Object.values(demand).reduce((n, d) => n + d.missing, 0);
  const totalReady =
    tab === 'production'
      ? Object.values(futureReadyByReference).reduce((sum, n) => sum + n, 0)
      : readyCount;
  const totalPosted = postedCount;
  const producedTodayByReference = useMemo(() => {
    const result: Record<string, number> = {};
    for (const log of state.production) {
      if (log.date !== todayBR()) continue;
      result[log.ref] = (result[log.ref] || 0) + log.quantity;
    }
    return result;
  }, [state.production]);
  const productionReferences = state.refs
    .filter((r) => {
      const relevant =
        !!demand[r.id] ||
        (state.inventory[r.id] || 0) > 0 ||
        (futureReadyByReference[r.id] || 0) > 0 ||
        (producedTodayByReference[r.id] || 0) > 0;
      if (r.archived || !relevant || (niche && r.niche !== niche)) return false;
      if (!search) return true;
      return (
        !!demand[r.id] ||
        `${r.title} ${r.mechanism}`
          .toLocaleLowerCase('pt-BR')
          .includes(search.toLocaleLowerCase('pt-BR'))
      );
    })
    .sort(
      (a, b) =>
        (demand[b.id]?.missing || 0) - (demand[a.id]?.missing || 0) ||
        a.title.localeCompare(b.title, 'pt-BR'),
    );
  const productionInventory = productionReferences.reduce(
    (sum, r) => sum + (state.inventory[r.id] || 0),
    0,
  );
  const producedToday = productionReferences.reduce(
    (sum, r) => sum + (producedTodayByReference[r.id] || 0),
    0,
  );
  const filteredTodayStats =
    tab === 'grade'
      ? operationBI(state, scheduled, week, todayBR()).today
      : null;
  const filteredMissingToPost = Math.max(
    0,
    (filteredTodayStats?.planned || 0) - (filteredTodayStats?.posted || 0),
  );
  const historicalPosts = useMemo(() => {
    const counts: Record<string, number> = {};
    for (const [key, slot] of Object.entries(state.slots)) {
      if (slot.status !== 2) continue;
      const profileId = key.split('|')[0];
      counts[profileId] = (counts[profileId] || 0) + 1;
    }
    return counts;
  }, [state.slots]);
  const candidates = backup ? importCandidates(backup, profiles) : [];
  const linked = new Set(
    Object.values(state.plans)
      .map((p) => p.legacyId)
      .filter(Boolean),
  );
  const refName = (id: string) =>
    state.refs.find((r) => r.id === id)?.title || 'Sem referência';
  const planProfile =
    modal?.kind === 'plan'
      ? profiles.find((p) => p.id === modal.id)
      : undefined;
  const plan = planProfile
    ? state.plans[planProfile.id] || defaultPlan(planProfile.id)
    : undefined;
  const ref =
    modal?.kind === 'reference'
      ? state.refs.find((r) => r.id === modal.id)
      : undefined;
  const productionRef =
    modal?.kind === 'production'
      ? state.refs.find((r) => r.id === modal.id)
      : undefined;
  const productionTotal = productionRef
    ? (state.inventory[productionRef.id] || 0) +
      (futureReadyByReference[productionRef.id] || 0)
    : 0;
  const stock =
    modal?.kind === 'stock' || modal?.kind === 'activate'
      ? state.stock.find((p) => p.id === modal.id)
      : undefined;
  const cost =
    modal?.kind === 'cost'
      ? state.costs.find((c) => c.id === modal.id)
      : undefined;
  const slot =
    modal?.kind === 'slot' && modal.key ? state.slots[modal.key] : undefined;

  useEffect(() => {
    if (!modal) return;
    const dialog = modalRef.current;
    dialog?.showModal();
    const handler = (e: Event) => {
      e.preventDefault();
      if (!busy) setModal(null);
    };
    dialog?.addEventListener('cancel', handler);
    return () => dialog?.removeEventListener('cancel', handler);
  }, [modal, busy]);
  useEffect(() => {
    if (mode !== 'finance') return;
    const ctrl = new AbortController();
    setOrdersLoading(true);
    setOrdersError('');
    fetch(`/api/operacao?month=${month}`, {
      signal: ctrl.signal,
      cache: 'no-store',
    })
      .then(async (r) => {
        const j = await r.json();
        if (!r.ok) throw new Error(j.error);
        return j;
      })
      .then((j) => setOrders(j.orders))
      .catch((e) => {
        if (e.name !== 'AbortError') setOrdersError(e.message);
      })
      .finally(() => {
        if (!ctrl.signal.aborted) setOrdersLoading(false);
      });
    return () => ctrl.abort();
  }, [mode, month]);
  function open(next: Modal) {
    if (next?.kind === 'activate') setActivationDestination('producer');
    setError('');
    setMessage('');
    setModal(next);
  }
  async function moveQueuePage(
    page: OpsProfile,
    pending: boolean,
    queue: Queue = verification,
  ) {
    setBusy(true);
    setError('');
    setMessage('');
    try {
      const response = await fetch(`/api/profiles/${page.id}`, {
        method: 'PATCH',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ [queue.field]: pending }),
      });
      const result = await response.json();
      if (!response.ok)
        throw new Error(result.error || 'Não foi possível mover a página.');
      setProfiles((current) =>
        current.map((p) =>
          p.id === page.id
            ? {
                ...p,
                verificationAt: result.profile.verificationAt,
                messengerBlockedAt: result.profile.messengerBlockedAt,
                zeroViewsAt: result.profile.zeroViewsAt,
              }
            : p,
        ),
      );
      setMessage(
        pending
          ? `${page.name} foi para ${queue.label}.`
          : `${page.name} voltou à Grade.`,
      );
    } catch (cause) {
      setError(
        cause instanceof Error
          ? cause.message
          : 'Não foi possível mover a página.',
      );
    } finally {
      setBusy(false);
    }
  }

  async function act(
    action: string,
    input: Record<string, unknown>,
    close = true,
  ) {
    setBusy(true);
    setError('');
    setMessage('');
    try {
      const response = await fetch('/api/operacao', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ revision: data.revision, action, input }),
      });
      const json = await response.json();
      if (!response.ok)
        throw new Error(json.error || 'Não foi possível salvar.');
      setData(json);
      if (json.activatedProfile)
        setProfiles((current) =>
          current.some((p) => p.id === json.activatedProfile.id)
            ? current.map((p) =>
                p.id === json.activatedProfile.id
                  ? { ...p, ...json.activatedProfile }
                  : p,
              )
            : [...current, json.activatedProfile].sort((a, b) =>
                a.name.localeCompare(b.name, 'pt-BR'),
              ),
        );
      if (close) setModal(null);
      setMessage(
        action === 'activate-stock'
          ? 'Página colocada em operação. Ela já está no painel e na Grade.'
          : 'Salvo no Atlas.',
      );
      return true;
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Não foi possível salvar.');
      return false;
    } finally {
      setBusy(false);
    }
  }
  async function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const v = values(e);
    if (!modal) return;
    if (modal.kind === 'plan')
      await act('plan', {
        ...v,
        profileId: modal.id,
        enabled: v.enabled === 'on',
        dmReady: v.dmReady === 'on',
        windows: String(v.windows || '')
          .split('\n')
          .map((s) => s.trim())
          .filter(Boolean),
      });
    if (modal.kind === 'reference')
      await act('reference', { ...v, id: modal.id });
    if (modal.kind === 'production' && modal.id) {
      const total = Number(v.total);
      if (!Number.isInteger(total) || total < 0 || total > 10000) {
        setError('Informe um total entre 0 e 10.000.');
        return;
      }
      const current =
        (state.inventory[modal.id] || 0) +
        (futureReadyByReference[modal.id] || 0);
      const delta = total - current;
      if (!delta) {
        setModal(null);
        setMessage('O total já estava correto.');
        return;
      }
      await act('adjust-production', {
        ref: modal.id,
        delta,
        date: todayBR(),
        week,
        pages: filtered.map((p) => p.id),
      });
    }
    if (modal.kind === 'slot') await act('slot', { ...v, key: modal.key });
    if (modal.kind === 'stock')
      await act('stock', {
        ...v,
        id: modal.id,
        checks: Object.fromEntries(
          stockChecklist.map(({ key }) => [key, v[key] === 'on']),
        ),
      });
    if (modal.kind === 'activate')
      await act('activate-stock', { ...v, id: modal.id });
    if (modal.kind === 'cost') await act('cost', { ...v, id: modal.id });
    if (modal.kind === 'schedule') {
      const fd = new FormData(e.currentTarget);
      await act('schedule', {
        week,
        pages: fd.getAll('pages'),
        refs: fd.getAll('refs'),
        keep: fd.has('keep'),
        futureOnly: fd.has('futureOnly'),
      });
    }
  }
  function changeStage(key: string, direction: 'next' | 'previous' | 'empty') {
    if (busy) return;
    const slot = state.slots[key];
    void act(
      'slot',
      {
        key,
        ref: slot?.ref || '',
        status: nextSlotStatus(slot?.status || 0, direction),
      },
      false,
    );
  }
  function selectOperationTab(next: OperationTab) {
    setTab(next);
    setSearch('');
    const params = new URLSearchParams(window.location.search);
    params.set('aba', next);
    params.set('semana', week);
    window.history.replaceState(
      window.history.state,
      '',
      `${window.location.pathname}?${params.toString()}`,
    );
  }
  function selectWeek(next: string) {
    const normalized = monday(next);
    setWeek(normalized);
    const params = new URLSearchParams(window.location.search);
    params.set('aba', tab);
    params.set('semana', normalized);
    window.history.replaceState(
      window.history.state,
      '',
      `${window.location.pathname}?${params.toString()}`,
    );
  }
  function weekNav() {
    return (
      <div className="ops-week">
        <button
          aria-label="Semana anterior"
          onClick={() => selectWeek(addDays(week, -7))}
        >
          <ChevronLeft />
        </button>
        <button onClick={() => selectWeek(monday(todayBR()))}>
          {dateLabel(week)} — {dateLabel(addDays(week, 6))}
        </button>
        <button
          aria-label="Próxima semana"
          onClick={() => selectWeek(addDays(week, 7))}
        >
          <ChevronRight />
        </button>
      </div>
    );
  }
  function filters() {
    return (
      <div className="ops-filters">
        <label>
          <span>Buscar</span>
          <div className="ops-search">
            <Search />
            <input
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder={
                tab === 'refs' ? 'Nome da referência' : 'Página ou produto'
              }
            />
          </div>
        </label>
        {tab !== 'refs' && (
          <label>
            <span>Perfil responsável</span>
            <select value={owner} onChange={(e) => setOwner(e.target.value)}>
              <option value="">Todos os perfis ativos</option>
              {owners.map((o) => (
                <option key={o}>{o}</option>
              ))}
            </select>
            {owner && <button type="button" className="ops-archive-owner" onClick={() => setArchivingOwner(owner)} disabled={busy}><Archive aria-hidden="true" /> Arquivar perfil</button>}
          </label>
        )}
        <label>
          <span>Nicho</span>
          <select value={niche} onChange={(e) => setNiche(e.target.value)}>
            <option value="">Todos</option>
            {niches.map((n) => (
              <option key={n}>{n}</option>
            ))}
          </select>
        </label>
        {tab !== 'refs' && (
          <>
            <label>
              <span>Situação</span>
              <select
                value={situation}
                onChange={(e) => setSituation(e.target.value)}
              >
                <option value="">Todas</option>
                <option value="0">Tudo certo</option>
                <option value="1">Atenção</option>
                <option value="2">Ruim</option>
              </select>
            </label>
            <label>
              <span>Países</span>
              <select
                value={countryGroup}
                onChange={(e) => setCountryGroup(e.target.value)}
              >
                <option value="">Todos</option>
                <option value="tier1">Tier 1</option>
                <option value="basico">Básico</option>
                <option value="aberto">Aberto</option>
              </select>
            </label>
            <label>
              <span>Automação</span>
              <select
                value={automation}
                onChange={(e) => setAutomation(e.target.value)}
              >
                <option value="">Todas</option>
                <option value="yes">Com automação</option>
                <option value="no">Sem automação</option>
              </select>
            </label>
            <label>
              <span>Mecanismo</span>
              <select
                value={mechanism}
                onChange={(e) => setMechanism(e.target.value)}
              >
                <option value="">Todos</option>
                {Array.from(
                  new Set(
                    Object.values(state.plans)
                      .map((p) => p.mechanism)
                      .filter(Boolean),
                  ),
                )
                  .sort()
                  .map((m) => (
                    <option key={m}>{m}</option>
                  ))}
              </select>
            </label>
            <label>
              <span>Mostrar</span>
              <select
                value={pending}
                onChange={(e) => setPending(e.target.value)}
              >
                <option value="">Todas as páginas</option>
                <option value="today">Falta postar hoje</option>
                <option value="period">Falta postar no período</option>
              </select>
            </label>
            <div className="ops-filter-summary">
              <div className="ops-grade-stats" aria-live="polite">
                <div className="ops-page-count">
                  <strong>{scheduled.length}</strong>
                  <span>
                    páginas {tab === 'grade' ? 'na Grade' : 'selecionadas'}
                  </span>
                </div>
                {tab === 'grade' && (
                  <>
                    <div className="ops-page-count is-pending">
                      <strong>{filteredMissingToPost}</strong>
                      <span>
                        faltam postar
                        <small>hoje</small>
                      </span>
                    </div>
                    <div className="ops-page-count is-posted">
                      <strong>{filteredTodayStats?.posted || 0}</strong>
                      <span>
                        postados
                        <small>hoje</small>
                      </span>
                    </div>
                  </>
                )}
              </div>
              <button
                type="button"
                className="ops-subtle"
                onClick={() => {
                  setSearch('');
                  setOwner('');
                  setNiche('');
                  setCountryGroup('');
                  setSituation('');
                  setAutomation('');
                  setMechanism('');
                  setPending('');
                }}
              >
                Limpar filtros
              </button>
              <button
                type="button"
                className="ops-subtle"
                onClick={() => selectWeek(monday(todayBR()))}
              >
                Hoje
              </button>
            </div>
          </>
        )}
      </div>
    );
  }
  const costs = state.costs.filter(
    (c) => c.date.startsWith(month) && !!c.archived === showArchivedCosts,
  );
  const spent = state.costs
    .filter((c) => c.date.startsWith(month) && !c.archived)
    .reduce((n, c) => n + c.amount, 0);
  const accepted = orders.filter(
    (o) =>
      !/refund|cancel|chargeback|pending|declin|reject|refus|reembols|cancelad|pendente/i.test(
        o.status,
      ),
  );
  const usd = accepted
    .filter((o) => o.currency === 'USD')
    .reduce((n, o) => n + o.amount, 0);
  const brl = accepted
    .filter((o) => o.currency === 'BRL')
    .reduce((n, o) => n + o.amount, 0);
  const sales = accepted.reduce((n, o) => n + o.sales, 0);
  const rate = state.fx?.[month]?.rate || suggestedRate;
  const revenue = usd * rate + brl;
  return (
    <div className="ops-workspace">
      <section className="ops-intro">
        <div>
          <span className="section-kicker">
            {mode === 'finance'
              ? 'Gestão financeira'
              : mode === 'stock'
                ? 'Preparação'
                : 'Planejamento e produção'}
          </span>
          <h1>
            {mode === 'finance'
              ? 'Financeiro'
              : mode === 'stock'
                ? 'Estoque de páginas'
                : 'Operação'}
          </h1>
          <p>
            {mode === 'finance'
              ? 'Comissões do Atlas e custos da sua operação.'
              : mode === 'stock'
                ? 'Prepare as páginas antes de colocá-las na rotina de postagens.'
                : 'Da referência à postagem, usando as páginas já cadastradas no Atlas.'}
          </p>
        </div>
      </section>
      {(discarding || archivingOwner) && (
        <ArchiveReasonDialog
          page={discarding || { id: '', name: archivingOwner }}
          owner={archivingOwner ? { name: archivingOwner, count: profiles.filter(p => p.facebookProfile === archivingOwner).length } : undefined}
          onClose={() => { setDiscarding(null); setArchivingOwner(''); }}
          onSaved={() => {
            setProfiles(current => current.filter(p => archivingOwner ? p.facebookProfile !== archivingOwner : p.id !== discarding?.id));
            setMessage(archivingOwner ? `${archivingOwner} e suas páginas foram para Arquivados.` : `${discarding?.name} foi para Arquivados.`);
            if (archivingOwner) setOwner('');
            setDiscarding(null); setArchivingOwner('');
          }}
        />
      )}
      {error && !modal && (
        <FeedbackOverlay message={error} onClose={() => setError('')} />
      )}
      {message && (
        <div role="status" className="ops-success">
          <Check />
          {message}
        </div>
      )}
      {(mode === 'operation' || mode === 'stock') && (
        <nav className="ops-tabs" aria-label="Operação">
          {operationSections.map(({ key, label, icon: Icon }) =>
            mode === 'operation' ? (
              <button
                key={key}
                className={tab === key ? 'active' : ''}
                onClick={() => selectOperationTab(key)}
              >
                <Icon />
                {label}
              </button>
            ) : (
              <a
                key={key}
                className="ops-tab-link"
                href={`/painel/operacao?aba=${key}`}
              >
                <Icon />
                {label}
              </a>
            ),
          )}
          <a
            className={`ops-tab-link ${mode === 'stock' ? 'active' : ''}`}
            href="/painel/estoque"
          >
            <Archive /> Estoque de páginas
          </a>
          {operationQueues.map(({ key, label }) =>
            mode === 'operation' ? (
              <button
                type="button"
                key={key}
                className={tab === key ? 'active' : ''}
                onClick={() => selectOperationTab(key)}
              >
                {label} ({queuePages[key].length})
              </button>
            ) : (
              <a
                key={key}
                className="ops-tab-link"
                href={`/painel/operacao?aba=${key}`}
              >
                {label} ({queuePages[key].length})
              </a>
            ),
          )}
          <a className="ops-tab-link" href="/painel/arquivados">
            <Archive /> Arquivados
          </a>
        </nav>
      )}
      {mode === 'operation' && (
        <>
          <section className="ops-panel">
            <div className="ops-panel-heading">
              <div>
                <h2>
                  {tab === 'grade'
                    ? 'Grade de postagens'
                    : tab === 'tests' ? 'Planos de teste'
                    : tab === 'refs'
                      ? 'Biblioteca de referências'
                      : tab === 'bi'
                        ? 'BI da operação'
                        : (operationQueues.find(({ key }) => key === tab)
                            ?.label ?? 'Fila de produção')}
                </h2>
                <p>
                  {tab === 'grade'
                    ? `${scheduled.length} páginas na grade · ${totalPosted} postados nesta semana`
                    : tab === 'tests' ? 'Organize grupos e referências antes de aplicar à Grade.'
                    : tab === 'refs'
                      ? `${state.refs.filter((r) => !r.archived).length} referências disponíveis`
                      : tab === 'bi'
                        ? 'Páginas, perfis, estoque e execução de toda a operação.'
                        : tab === 'verification'
                          ? 'Verifique pelo celular e confirme quando puder voltar a publicar.'
                          : tab === 'messenger'
                            ? 'Confira o Messenger após 28 dias e confirme quando desbloquear.'
                            : tab === 'zero-views'
                              ? 'Acompanhe as páginas marcadas com zero visualizações.'
                              : `${totalMissing} a fazer · ${totalReady} prontos · ${noReference} vagas sem referência`}
                </p>
              </div>
              <div className="ops-actions">
                {(tab === 'grade' || tab === 'production') && weekNav()}
                {tab === 'grade' && (
                  <button
                    className="ops-primary"
                    onClick={() => open({ kind: 'schedule' })}
                  >
                    <CalendarDays /> Montar semana
                  </button>
                )}
                {tab === 'refs' && (
                  <button
                    className="ops-primary"
                    onClick={() => open({ kind: 'reference' })}
                  >
                    <Plus /> Nova referência
                  </button>
                )}
              </div>
            </div>
            {(tab === 'grade' || tab === 'refs' || tab === 'production') &&
              filters()}
            {tab === 'tests' && <TestWorkspace state={state} profiles={profiles} busy={busy} act={act} error={error} />}
            {queueTab && (
              <div className="ops-filters">
                <label>
                  <span>Perfil responsável</span>
                  <select
                    value={selectedQueueOwner}
                    onChange={(event) => {
                      const owner = event.target.value;
                      setQueueOwners((current) => ({
                        ...current,
                        [queueTab]: owner,
                      }));
                    }}
                  >
                    <option value="">Todos os perfis</option>
                    {selectedQueueOwner &&
                      !currentQueueOwners.includes(selectedQueueOwner) && (
                        <option value={selectedQueueOwner}>
                          {selectedQueueOwner}
                        </option>
                      )}
                    {currentQueueOwners.map((name) => (
                      <option key={name} value={name}>
                        {name}
                      </option>
                    ))}
                  </select>
                </label>
              </div>
            )}
            {queueTab && (
              <p className="ops-queue-count" aria-live="polite">
                {visibleQueue.length} de {currentQueue.length} páginas
              </p>
            )}
            {tab === 'zero-views' && (
              <div className="ops-verification">
                {visibleQueue.length === 0 && (
                  <p>Nenhuma página com views zerada neste filtro.</p>
                )}
                {visibleQueue.map((page) => (
                  <article className="ops-verification-row" key={page.id}>
                    <div>
                      <strong>{page.name}</strong>
                      <p>{page.facebookProfile}</p>
                      <small>
                        Marcada em{' '}
                        {new Date(page.zeroViewsAt!).toLocaleDateString(
                          'pt-BR',
                          {
                            timeZone: 'America/Sao_Paulo',
                          },
                        )}
                      </small>
                    </div>
                    <button
                      type="button"
                      className="ops-primary"
                      disabled={busy}
                      onClick={() => void moveQueuePage(page, false, zeroViews)}
                    >
                      <Check /> Voltar à Grade
                    </button>
                  </article>
                ))}
              </div>
            )}
            {tab === 'messenger' && (
              <div className="ops-verification">
                {visibleQueue.length === 0 && (
                  <p>Nenhuma página com Messenger bloqueado neste filtro.</p>
                )}
                {visibleQueue.map((page) => {
                  const started = new Date(page.messengerBlockedAt!);
                  const localDay = (date: Date) =>
                    date.toLocaleDateString('sv-SE', {
                      timeZone: 'America/Sao_Paulo',
                    });
                  const daysBlocked = Math.max(
                    0,
                    Math.round(
                      (Date.parse(todayBR()) - Date.parse(localDay(started))) /
                        86400000,
                    ),
                  );
                  const review = daysBlocked >= 28;
                  return (
                    <article className="ops-verification-row" key={page.id}>
                      <div>
                        <strong>{page.name}</strong>
                        <p>{page.facebookProfile}</p>
                        <small>
                          Desde{' '}
                          {started.toLocaleDateString('pt-BR', {
                            timeZone: 'America/Sao_Paulo',
                          })}{' '}
                          · {daysBlocked} {daysBlocked === 1 ? 'dia' : 'dias'}
                        </small>
                        <p>
                          <strong>
                            {review
                              ? 'Revisar desbloqueio'
                              : `Faltam ${28 - daysBlocked} dias para revisar`}
                          </strong>
                        </p>
                      </div>
                      <div className="ops-actions">
                        <button
                          type="button"
                          className="ops-primary"
                          disabled={busy}
                          onClick={() =>
                            void moveQueuePage(page, false, messenger)
                          }
                        >
                          <Check /> Messenger desbloqueado
                        </button>
                      </div>
                    </article>
                  );
                })}
              </div>
            )}
            {tab === 'verification' && (
              <div className="ops-verification">
                {visibleQueue.length === 0 && (
                  <p>Nenhuma página aguardando verificação neste filtro.</p>
                )}
                {visibleQueue.map((page) => (
                  <article className="ops-verification-row" key={page.id}>
                    <div>
                      <strong>{page.name}</strong>
                      <p>{page.facebookProfile}</p>
                      <small>
                        Enviada em{' '}
                        {new Date(page.verificationAt!).toLocaleDateString(
                          'pt-BR',
                          { timeZone: 'America/Sao_Paulo' },
                        )}
                      </small>
                    </div>
                    <div className="ops-actions">
                      <button
                        type="button"
                        className="ops-primary"
                        disabled={busy}
                        onClick={() => void moveQueuePage(page, false)}
                      >
                        <Check /> Verificação concluída
                      </button>
                      <button
                        type="button"
                        disabled={busy}
                        onClick={() => setDiscarding(page)}
                      >
                        Arquivar página
                      </button>
                    </div>
                  </article>
                ))}

              </div>
            )}
            {tab === 'bi' && (
              <OperationBI
                state={state}
                profiles={enabledProfiles}
                allProfiles={profiles}
                week={week}
                today={todayBR()}
              />
            )}
            {tab === 'grade' && (
              <>
                <div className="ops-legend">
                  {statusNames.map((name, i) => (
                    <span key={name}>
                      <i className={`ops-dot s${i}`} />
                      {name}
                    </span>
                  ))}
                  <button
                    className="ops-subtle"
                    disabled={busy}
                    onClick={() => {
                      if (
                        confirm(
                          'Limpar as vagas não postadas desta semana para as páginas filtradas? Os prontos voltam ao estoque.',
                        )
                      )
                        void act(
                          'clear-week',
                          { week, pages: scheduled.map((p) => p.id) },
                          false,
                        );
                    }}
                  >
                    Limpar não postados
                  </button>
                </div>
                <p className="ops-click-help">
                  No status: clique esquerdo avança · Shift + clique volta ·
                  botão direito marca ou desmarca “Sem vídeo”. Clique no nome da
                  referência para alterá-la.
                </p>
                {!scheduled.length ? (
                  <Empty
                    title="Escolha as páginas que entram na Grade"
                    text="Configure a rotina das páginas abaixo para incluí-las no planejamento."
                  />
                ) : (
                  <div className="ops-grid-scroll" ref={gradeRef}>
                    <table className="ops-grade">
                      <thead>
                        <tr>
                          <th>Página</th>
                          {days.map((d) => (
                            <th
                              key={d}
                              className={d === todayBR() ? 'ops-today' : ''}
                            >
                              {new Date(`${d}T12:00:00Z`).toLocaleDateString(
                                'pt-BR',
                                { weekday: 'short' },
                              )}
                              <small>{dateLabel(d)}</small>
                              {d === todayBR() && (
                                <span className="ops-today-label">HOJE</span>
                              )}
                            </th>
                          ))}
                        </tr>
                      </thead>
                      <tbody>
                        {scheduled.map((p) => {
                          const plan = state.plans[p.id];
                          return (
                            <tr key={p.id}>
                              <th>
                                <button
                                  className="ops-page-title"
                                  onClick={() =>
                                    open({ kind: 'plan', id: p.id })
                                  }
                                >
                                  <span
                                    className={`ops-niche ${p.niche === 'WL' ? 'pink' : ''}`}
                                  >
                                    {p.niche}
                                  </span>
                                  {p.name}
                                  <Settings2 />
                                </button>
                                <small>{p.facebookProfile}</small>
                                <small>{plan.posts} postagem(ns)/dia</small>
                                <span
                                  className={`ops-dm-status ${plan.dmReady ? 'ready' : 'missing'}`}
                                >
                                  {plan.dmReady
                                    ? '✓ Com automação'
                                    : '○ Sem automação'}
                                </span>
                                {plan.maturationStart && todayBR() >= plan.maturationStart && todayBR() <= addDays(plan.maturationStart, 1) && <span className="ops-page-observation">Maturação · hoje {todayBR() === plan.maturationStart ? 'V1' : 'V1 e V2'} · 3 vídeos/dia a partir de {dateLabel(addDays(plan.maturationStart, 2))}</span>}
                                <span className="ops-page-history">
                                  <strong>{p.sales || 0}</strong>{' '}
                                  {(p.sales || 0) === 1 ? 'venda' : 'vendas'}
                                  <i aria-hidden="true">·</i>
                                  <strong>
                                    {historicalPosts[p.id] || 0}
                                  </strong>{' '}
                                  {(historicalPosts[p.id] || 0) === 1
                                    ? 'postagem'
                                    : 'postagens'}
                                </span>
                                {plan.observation && (
                                  <span className="ops-page-observation">
                                    {plan.observation}
                                  </span>
                                )}
                                <div className="ops-page-queue-actions">
                                  {operationQueues.map((queue) => (
                                    <button
                                      key={queue.key}
                                      type="button"
                                      title={queue.action}
                                      aria-label={queue.action}
                                      disabled={busy}
                                      onClick={() =>
                                        void moveQueuePage(p, true, queue)
                                      }
                                    >
                                      <queue.icon aria-hidden="true" />
                                    </button>
                                  ))}
                                  <button type="button" title="Copiar link da página" aria-label={`Copiar link de ${p.name}`} disabled={!p.subid} onClick={async () => {
                                    try {
                                      const domain = domains.find(d => d.id === p.linkDomainId);
                                      const url = new URL(domain ? `https://${domain.hostname}/` : window.location.origin);
                                      url.searchParams.set('subid', p.subid || '');
                                      await navigator.clipboard.writeText(url.toString());
                                      setMessage('Link copiado.');
                                    } catch { setError('Não foi possível copiar o link.'); }
                                  }}><Copy aria-hidden="true" /></button>
                                  <button type="button" className="ops-archive-page" title="Arquivar página" aria-label={`Arquivar ${p.name}`} disabled={busy} onClick={() => setDiscarding(p)}><Archive aria-hidden="true" /></button>
                                </div>
                              </th>
                              {days.map((day) => {
                                const existingSlots = Object.keys(state.slots)
                                  .filter((key) =>
                                    key.startsWith(`${p.id}|${day}|`) && (!plan.resumedOn || day >= plan.resumedOn || state.slots[key].status === 2),
                                  )
                                  .map((key) => Number(key.split('|')[2]) + 1);
                                const daySlotCount = Math.max(
                                  allowedSlots(plan, day),
                                  ...existingSlots,
                                );
                                const extraKey = slotKey(
                                  p.id,
                                  day,
                                  daySlotCount,
                                );
                                return (
                                  <td
                                    key={day}
                                    className={
                                      day === todayBR() ? 'ops-today' : ''
                                    }
                                  >
                                    {Array.from(
                                      {
                                        length: daySlotCount,
                                      },
                                      (_, i) => {
                                        const key = slotKey(p.id, day, i);
                                        const s = state.slots[key];
                                        if (plan.resumedOn && day < plan.resumedOn && s?.status !== 2) return null;
                                        return (
                                          <div
                                            key={i}
                                            className={`ops-cell s${s?.status || 0}`}
                                          >
                                            <button
                                              type="button"
                                              className="ops-stage-toggle"
                                              disabled={busy}
                                              aria-label={`Etapa de ${p.name}, ${day}, V${i + 1}: ${statusNames[s?.status || 0]}`}
                                              title="Clique: próxima etapa. Shift + clique: voltar. Botão direito: sem vídeo."
                                              onClick={(event) =>
                                                changeStage(
                                                  key,
                                                  event.shiftKey
                                                    ? 'previous'
                                                    : 'next',
                                                )
                                              }
                                              onContextMenu={(event) => {
                                                event.preventDefault();
                                                changeStage(key, 'empty');
                                              }}
                                            >
                                              {s?.status === 4 ? (
                                                <strong className="ops-empty-label">
                                                  Sem vídeo
                                                </strong>
                                              ) : (
                                                <>
                                                  <span>
                                                    <b>V{i + 1}</b>
                                                    <em>
                                                      {
                                                        statusNames[
                                                          s?.status || 0
                                                        ]
                                                      }
                                                    </em>
                                                  </span>
                                                  {(s?.window || plan.windows[i]) && (
                                                    <small>
                                                      {s?.window || plan.windows[i]}
                                                    </small>
                                                  )}
                                                  {s?.views != null && (
                                                    <small className="ops-slot-views">
                                                      {s.views.toLocaleString('pt-BR')} views
                                                    </small>
                                                  )}
                                                </>
                                              )}
                                            </button>
                                            {s?.status !== 4 && (
                                              <button
                                                type="button"
                                                className="ops-ref-pick"
                                                onClick={() =>
                                                  open({ kind: 'slot', key })
                                                }
                                                title="Alterar referência desta vaga"
                                              >
                                                {s?.ref
                                                  ? refName(s.ref)
                                                  : '＋ Escolher referência'}
                                              </button>
                                            )}
                                          </div>
                                        );
                                      },
                                    )}
                                    {day >= plan.start && (!plan.resumedOn || day >= plan.resumedOn) && (
                                      <button
                                        type="button"
                                        className="ops-add-video"
                                        disabled={busy || daySlotCount >= 12}
                                        onClick={() =>
                                          open({ kind: 'slot', key: extraKey })
                                        }
                                      >
                                        <Plus />
                                        Adicionar vídeo
                                      </button>
                                    )}
                                    {plan.resumedOn && day < plan.resumedOn && daySlotCount === 0 && <small className="ops-muted">Antes da reativação</small>}
                                    {day < plan.start && (!plan.resumedOn || day >= plan.resumedOn) && (
                                      <small className="ops-muted">
                                        Antes do início
                                      </small>
                                    )}
                                  </td>
                                );
                              })}
                            </tr>
                          );
                        })}
                      </tbody>
                    </table>
                  </div>
                )}
                <details className="ops-configuration">
                  <summary>
                    Configurar páginas e participação na Grade (
                    {filtered.length})
                  </summary>
                  <div className="ops-page-configs">
                    {filtered.map((p) => (
                      <button
                        key={p.id}
                        onClick={() => open({ kind: 'plan', id: p.id })}
                      >
                        <span>
                          <strong>{p.name}</strong>
                          <small>
                            {p.facebookProfile} · {p.niche}
                          </small>
                        </span>
                        <span>
                          {state.plans[p.id]?.enabled
                            ? `${state.plans[p.id].posts}/dia`
                            : 'Fora da grade'}
                        </span>
                        <Settings2 />
                      </button>
                    ))}
                  </div>
                </details>
              </>
            )}
            {tab === 'refs' && (
              <>
                <label className="ops-check ops-inline">
                  <input
                    type="checkbox"
                    checked={showArchiveRefs}
                    onChange={(e) => setShowArchiveRefs(e.target.checked)}
                  />{' '}
                  Ver referências arquivadas
                </label>
                <div className="ops-cards">
                  {refs.map((r) => (
                    <article className="ops-ref-card" key={r.id}>
                      <div className="ops-card-top">
                        <span
                          className={`ops-niche ${r.niche === 'WL' ? 'pink' : ''}`}
                        >
                          {r.niche || 'Geral'}
                        </span>
                        <span className="ops-muted">
                          {r.operation || 'Principal'}
                        </span>
                      </div>
                      <h3>{r.title}</h3>
                      <p>{r.mechanism || 'Sem mecanismo'}</p>
                      <p className="ops-muted">
                        {
                          Object.values(state.slots).filter(
                            (s) => s.ref === r.id,
                          ).length
                        }{' '}
                        vagas no histórico · {state.inventory[r.id] || 0} em
                        estoque
                      </p>
                      <div className="ops-actions">
                        <button
                          onClick={() => open({ kind: 'reference', id: r.id })}
                        >
                          Abrir ficha
                        </button>
                        {r.url && (
                          <a
                            href={r.url}
                            target="_blank"
                            rel="noopener noreferrer"
                          >
                            Ver original ↗
                          </a>
                        )}
                        <button
                          className="ops-subtle"
                          disabled={busy}
                          onClick={() =>
                            void act('archive-reference', { id: r.id }, false)
                          }
                        >
                          {r.archived ? 'Restaurar' : 'Arquivar'}
                        </button>
                      </div>
                    </article>
                  ))}
                </div>
                {!refs.length && (
                  <Empty
                    title="Nenhuma referência aqui"
                    text="Cadastre uma referência para começar a montar a Grade."
                  />
                )}
              </>
            )}
            {tab === 'production' && (
              <>
                <div className="ops-production-summary">
                  <article className="pending">
                    <span>FALTA PRODUZIR</span>
                    <strong>{totalMissing}</strong>
                    <small>vídeos nesta semana</small>
                  </article>
                  <article className="ready">
                    <span>EM ESTOQUE</span>
                    <strong>{productionInventory}</strong>
                    <small>prontos ainda não distribuídos</small>
                  </article>
                  <article className="posted">
                    <span>FEITOS HOJE</span>
                    <strong>{producedToday}</strong>
                    <small>produção registrada em {dateLabel(todayBR())}</small>
                  </article>
                  <article className="unassigned">
                    <span>PRONTOS NA GRADE</span>
                    <strong>{totalReady}</strong>
                    <small>já separados para postagem</small>
                  </article>
                </div>
                <div className="ops-production-top">
                  <div className="ops-tabs">
                    <button
                      className={productionView === 'reference' ? 'active' : ''}
                      onClick={() => setProductionView('reference')}
                    >
                      Por referência
                    </button>
                    <button
                      className={productionView === 'day' ? 'active' : ''}
                      onClick={() => setProductionView('day')}
                    >
                      Por dia
                    </button>
                  </div>
                  <button
                    disabled={busy}
                    onClick={() => void act('consume-stock', { week }, false)}
                  >
                    Distribuir estoque na Grade
                  </button>
                </div>
                <div className="ops-production-explainer">
                  <strong>
                    {totalMissing > 0
                      ? `${totalMissing} vídeos ainda precisam ser feitos`
                      : 'Estoque suficiente para a Grade planejada'}
                  </strong>
                  <p>
                    Use − e + para corrigir a quantidade pronta de cada
                    referência. Cada + registra um vídeo nos feitos de hoje e
                    ocupa automaticamente a próxima vaga disponível da Grade.
                  </p>
                </div>
                {productionView === 'day' && (
                  <div className="ops-days">
                    {days.map((day) => {
                      const dayDemand = demandFor(state, filtered, [day]);
                      const missingDay = Object.values(dayDemand.demand).reduce(
                        (sum, item) => sum + item.missing,
                        0,
                      );
                      return (
                        <article
                          key={day}
                          className={`ops-day ${day === todayBR() ? 'is-today' : ''}`}
                        >
                          <h3>
                            {dateLabel(day)} ·{' '}
                            {day === todayBR() && (
                              <span className="ops-today-label inline">
                                HOJE
                              </span>
                            )}{' '}
                            {new Date(`${day}T12:00:00Z`).toLocaleDateString(
                              'pt-BR',
                              { weekday: 'short' },
                            )}
                          </h3>
                          <div
                            className={`ops-day-total ${missingDay ? 'pending' : 'ready'}`}
                          >
                            <strong>{missingDay}</strong>
                            <span>
                              {missingDay
                                ? 'vídeos a produzir'
                                : 'pendências de produção'}
                            </span>
                          </div>
                          {Object.entries(dayDemand.demand).map(([id, d]) => (
                            <p
                              key={id}
                              className={
                                d.missing ? 'ops-day-pending' : 'ops-day-done'
                              }
                            >
                              <strong>
                                {d.missing
                                  ? `${d.missing} A FAZER`
                                  : '✓ PRONTO'}
                              </strong>{' '}
                              · {refName(id)}{' '}
                              <small>
                                {d.ready + d.posted} prontos/postados
                              </small>
                            </p>
                          ))}
                          {dayDemand.noReference > 0 && (
                            <p>{dayDemand.noReference} vagas sem referência</p>
                          )}
                          {!Object.keys(dayDemand.demand).length &&
                            !dayDemand.noReference && <p>Sem demanda.</p>}
                        </article>
                      );
                    })}
                  </div>
                )}
                <div className="ops-production-list">
                  {productionReferences.map((r) => {
                    const d = demand[r.id];
                    const inventory = state.inventory[r.id] || 0;
                    const ready = futureReadyByReference[r.id] || 0;
                    const madeToday = producedTodayByReference[r.id] || 0;
                    const available = inventory + ready;
                    return (
                      <article
                        key={r.id}
                        className={`ops-production-row ${(d?.missing || 0) > 0 ? 'needs-production' : 'production-done'}`}
                      >
                        <div className="ops-quantity-badge">
                          <strong>{d?.missing || 0}</strong>
                          <span>{d?.missing ? 'A FAZER' : 'PRONTO'}</span>
                        </div>
                        <div className="ops-production-description">
                          <button
                            className="ops-page-title"
                            onClick={() =>
                              open({ kind: 'reference', id: r.id })
                            }
                          >
                            {r.title}
                          </button>
                          <p>
                            <strong className="ops-production-instruction">
                              {d?.missing
                                ? `Produzir ${d.missing} vídeo${d.missing === 1 ? '' : 's'}`
                                : 'Sem produção pendente'}
                            </strong>{' '}
                            · {d?.posted || 0} já postados
                          </p>
                          <div className="ops-production-metrics">
                            <span>
                              <strong>{inventory}</strong> em estoque
                            </span>
                            <span>
                              <strong>{ready}</strong> prontos na Grade
                            </span>
                            <span>
                              <strong>{madeToday}</strong> feitos hoje
                            </span>
                          </div>
                          {(d?.missing || 0) > 0 && (
                            <details>
                              <summary>Ver páginas e vagas pendentes</summary>
                              {(d?.keys || []).map((key) => {
                                const [id, date, i] = key.split('|');
                                return (
                                  <small key={key}>
                                    {profiles.find((p) => p.id === id)?.name} ·{' '}
                                    {dateLabel(date)} · V{Number(i) + 1}
                                  </small>
                                );
                              })}
                            </details>
                          )}
                        </div>
                        <div className="ops-production-stock">
                          <span>VÍDEOS PRONTOS</span>
                          <div>
                            <button
                              type="button"
                              aria-label={`Diminuir vídeos prontos de ${r.title}`}
                              disabled={busy || available <= 0}
                              onClick={() =>
                                void act(
                                  'adjust-production',
                                  {
                                    ref: r.id,
                                    delta: -1,
                                    date: todayBR(),
                                    week,
                                    pages: filtered.map((p) => p.id),
                                  },
                                  false,
                                )
                              }
                            >
                              <Minus />
                            </button>
                            <button
                              type="button"
                              className="ops-production-total"
                              aria-label={`Definir total de vídeos prontos de ${r.title}`}
                              disabled={busy}
                              onClick={() =>
                                open({ kind: 'production', id: r.id })
                              }
                            >
                              <strong>{available}</strong>
                            </button>
                            <button
                              type="button"
                              aria-label={`Acrescentar vídeo pronto de ${r.title}`}
                              disabled={busy}
                              onClick={() =>
                                void act(
                                  'adjust-production',
                                  {
                                    ref: r.id,
                                    delta: 1,
                                    date: todayBR(),
                                    week,
                                    pages: filtered.map((p) => p.id),
                                  },
                                  false,
                                )
                              }
                            >
                              <Plus />
                            </button>
                          </div>
                          <small>
                            − retira · número define o total · + produz 1
                          </small>
                        </div>
                      </article>
                    );
                  })}
                </div>
                {totalMissing === 0 && !!Object.keys(demand).length && (
                  <div className="ops-production-complete">
                    <Check />
                    <strong>
                      Produção em dia para as referências planejadas.
                    </strong>
                    <p>
                      {noReference
                        ? `Ainda há ${noReference} vagas sem referência para revisar na Grade.`
                        : 'Você pode acompanhar as postagens pela Grade.'}
                    </p>
                  </div>
                )}
                {!productionReferences.length && (
                  <Empty
                    title="A fila vem da Grade"
                    text="Distribua as referências na semana. As quantidades a produzir aparecerão aqui automaticamente."
                  />
                )}
                {noReference > 0 && (
                  <p className="ops-note">
                    Existem {noReference} vagas sem referência na semana.
                    Escolha as referências na Grade para elas entrarem na fila.
                  </p>
                )}
              </>
            )}
          </section>
        </>
      )}
      {mode === 'stock' && (
        <section className="ops-panel">
          <div className="ops-panel-heading">
            <div>
              <h2>Estoque de páginas</h2>
              <p>
                Filtre por perfil para conferir exatamente quantas páginas estão
                prontas ou em preparação para cada responsável.
              </p>
            </div>
            <button
              className="ops-primary"
              onClick={() => open({ kind: 'stock' })}
            >
              <Plus /> Nova página em estoque
            </button>
          </div>
          <div className="ops-stock-filters">
            <label>
              <span>Buscar página</span>
              <span className="ops-search-input">
                <Search />
                <input
                  value={stockSearch}
                  onChange={(e) => setStockSearch(e.target.value)}
                  placeholder="Nome da página"
                />
              </span>
            </label>
            <label>
              <span>Perfil responsável</span>
              <select
                value={stockOwner}
                onChange={(e) => setStockOwner(e.target.value)}
              >
                <option value="">Todos os perfis</option>
                {stockOwners.map((value) => (
                  <option key={value} value={value}>
                    {value}
                  </option>
                ))}
              </select>
            </label>
            <label>
              <span>Nicho</span>
              <select
                value={stockNiche}
                onChange={(e) => setStockNiche(e.target.value)}
              >
                <option value="">Todos os nichos</option>
                {stockNiches.map((value) => (
                  <option key={value} value={value}>
                    {value}
                  </option>
                ))}
              </select>
            </label>
            <label>
              <span>Status</span>
              <select
                value={stockStatus}
                onChange={(e) => setStockStatus(e.target.value)}
              >
                <option value="preparation">Em preparação</option>
                <option value="linked">Já vinculadas</option>
                <option value="all">Todas</option>
              </select>
            </label>
            <button
              className="ops-stock-clear"
              onClick={() => {
                setStockSearch('');
                setStockOwner('');
                setStockNiche('');
                setStockStatus('preparation');
              }}
            >
              Limpar filtros
            </button>
          </div>
          <div className="ops-stock-summary" aria-live="polite">
            <strong>{filteredStock.length}</strong>
            <span>
              {filteredStock.length === 1
                ? 'página encontrada'
                : 'páginas encontradas'}
            </span>
            <small>
              {filteredStock.filter((p) => !p.linkedId).length} em preparação ·{' '}
              {filteredStock.filter((p) => p.linkedId).length} vinculadas
            </small>
          </div>
          {!!filteredStock.length && (
            <div className="ops-stock-list">
              <div className="ops-stock-list-head" aria-hidden="true">
                <span>Página</span>
                <span>Perfil</span>
                <span>Nicho</span>
                <span>Criação</span>
                <span>Preparação</span>
                <span>Status</span>
                <span>Ações</span>
              </div>
              {filteredStock.map((p) => {
                const completed = stockChecklist.filter(
                  ({ key }) => p.checks[key],
                ).length;
                const linkedProfile = p.linkedId
                  ? profiles.find((profile) => profile.id === p.linkedId)
                  : undefined;
                const age = Math.max(
                  0,
                  Math.floor(
                    (new Date(`${todayBR()}T12:00:00Z`).getTime() -
                      new Date(`${p.created}T12:00:00Z`).getTime()) /
                      86400000,
                  ),
                );
                return (
                  <article
                    key={p.id}
                    className="ops-stock-row"
                    role="button"
                    tabIndex={0}
                    aria-label={`Editar preparação de ${p.name}`}
                    onClick={() => open({ kind: 'stock', id: p.id })}
                    onKeyDown={(event) => {
                      if (event.target !== event.currentTarget) return;
                      if (event.key === 'Enter' || event.key === ' ') {
                        event.preventDefault();
                        open({ kind: 'stock', id: p.id });
                      }
                    }}
                  >
                    <div className="ops-stock-name" data-label="Página">
                      <strong>{p.name}</strong>
                    </div>
                    <div data-label="Perfil">
                      {p.owner || 'Sem responsável'}
                    </div>
                    <div data-label="Nicho">
                      <span className="ops-niche">
                        {p.niche || 'A definir'}
                      </span>
                    </div>
                    <div data-label="Criação">
                      <strong>{dateLabel(p.created)}</strong>
                      <small>{age} dias</small>
                    </div>
                    <div className="ops-stock-progress" data-label="Preparação">
                      <span>
                        <strong>{completed}/7</strong> concluídos
                      </span>
                      <span className="ops-stock-progress-track">
                        <i
                          style={{
                            width: `${(completed / stockChecklist.length) * 100}%`,
                          }}
                        />
                      </span>
                    </div>
                    <div data-label="Status">
                      <span
                        className={`ops-stock-status ${p.linkedId ? 'linked' : 'preparation'}`}
                      >
                        {p.linkedId ? 'Vinculada' : 'Em preparação'}
                      </span>
                      {linkedProfile && <small>{linkedProfile.name}</small>}
                    </div>
                    <div className="ops-stock-actions" data-label="Ações">
                      <button
                        onClick={(event) => {
                          event.stopPropagation();
                          open({ kind: 'stock', id: p.id });
                        }}
                      >
                        Editar
                      </button>
                      {!p.linkedId && (
                        <button
                          className="ops-stock-activate"
                          onClick={(event) => {
                            event.stopPropagation();
                            open({ kind: 'activate', id: p.id });
                          }}
                        >
                          Colocar em operação
                        </button>
                      )}
                      <button
                        disabled={busy}
                        onClick={(event) => {
                          event.stopPropagation();
                          if (confirm(`Remover “${p.name}” do estoque?`)) {
                            void act('delete-stock', { id: p.id }, false);
                          }
                        }}
                      >
                        Excluir do estoque
                      </button>
                    </div>
                  </article>
                );
              })}
            </div>
          )}
          {!filteredStock.length && (
            <Empty
              title={
                state.stock.length
                  ? 'Nenhuma página neste filtro'
                  : 'Seu estoque de páginas'
              }
              text={
                state.stock.length
                  ? 'Altere ou limpe os filtros para ver outras páginas.'
                  : 'Cadastre aqui as páginas em preparação antes de ativá-las na operação.'
              }
            />
          )}
        </section>
      )}
      {mode === 'finance' && (
        <>
          <div className="ops-finance-toolbar">
            <label>
              <span>Período</span>
              <input
                type="month"
                value={month}
                onChange={(e) => {
                  if (e.target.value) setMonth(e.target.value);
                }}
              />
            </label>
            <button
              className="ops-primary"
              onClick={() => open({ kind: 'cost' })}
            >
              <Plus /> Lançar custo
            </button>
          </div>
          {ordersError && (
            <p role="alert" className="ops-error">
              {ordersError}
            </p>
          )}
          {ordersLoading ? (
            <p className="ops-note">Consultando comissões do período…</p>
          ) : (
            <div className="ops-kpis">
              <Kpi
                label="Comissão registrada"
                value={money(usd, 'USD')}
                note={`${money(brl)} registrados em reais · ${sales} vendas elegíveis`}
              />
              <Kpi
                label="Custos do período"
                value={money(spent)}
                note={`${state.costs.filter((c) => c.date.startsWith(month) && !c.archived).length} lançamentos`}
              />
              <Kpi
                label="Resultado estimado"
                value={rate ? money(revenue - spent) : 'Cotação necessária'}
                note={
                  rate
                    ? `Comissão convertida menos custos · ${state.fx?.[month] ? 'cotação fixada' : 'cotação atual, ainda não fixada'}`
                    : 'Fixe a cotação abaixo.'
                }
              />
              <Kpi
                label="Custo por venda"
                value={sales ? money(spent / sales) : '—'}
                note="Custos do mês / vendas elegíveis"
              />
            </div>
          )}
          <section className="ops-panel ops-finance-info">
            <h2>Conversão e recebimento</h2>
            <p>
              Os valores acima representam comissões registradas, não saldo
              recebido. Vendas pendentes, canceladas e reembolsadas ficam fora
              da estimativa. As vendas manuais do backup não são somadas.
            </p>
            <form
              className="ops-rate-form"
              onSubmit={(e) => {
                e.preventDefault();
                void act('fx', { month, rate: values(e).rate }, false);
              }}
            >
              <label>
                <span>USD → BRL utilizado em {month}</span>
                <input
                  key={month + '-' + rate}
                  name="rate"
                  type="number"
                  step="0.0001"
                  min="0.0001"
                  defaultValue={rate || ''}
                  required
                />
              </label>
              <button disabled={busy}>Fixar cotação do mês</button>
            </form>
            {state.fx?.[month] && (
              <small>
                Cotação fixada em {dateLabel(state.fx[month].date)}. Ela não
                muda com a cotação diária.
              </small>
            )}
            {orders.some((o) => !['USD', 'BRL'].includes(o.currency)) && (
              <p className="ops-note">
                Outras moedas não convertidas:{' '}
                {orders
                  .filter((o) => !['USD', 'BRL'].includes(o.currency))
                  .map((o) => `${o.currency} ${o.amount}`)
                  .join(' · ')}
                .
              </p>
            )}
          </section>
          <section className="ops-panel">
            <div className="ops-panel-heading">
              <div>
                <h2>Custos da operação</h2>
                <p>
                  Categorias e responsáveis, sem alterar as vendas do Atlas.
                </p>
              </div>
              <label className="ops-check">
                <input
                  type="checkbox"
                  checked={showArchivedCosts}
                  onChange={(e) => setShowArchivedCosts(e.target.checked)}
                />{' '}
                Arquivados
              </label>
            </div>
            <div className="ops-cost-categories">
              {[...new Set(costs.map((c) => c.category))].map((cat) => (
                <span key={cat}>
                  {cat}
                  <strong>
                    {money(
                      costs
                        .filter((c) => c.category === cat)
                        .reduce((n, c) => n + c.amount, 0),
                    )}
                  </strong>
                </span>
              ))}
            </div>
            <div className="ops-cost-list">
              {costs
                .sort((a, b) => b.date.localeCompare(a.date))
                .map((c) => (
                  <article key={c.id}>
                    <div>
                      <strong>{c.description}</strong>
                      <small>
                        {dateLabel(c.date)} · {c.category}
                        {c.owner ? ` · ${c.owner}` : ''}
                      </small>
                    </div>
                    <strong>{money(c.amount)}</strong>
                    <button onClick={() => open({ kind: 'cost', id: c.id })}>
                      Editar
                    </button>
                    <button
                      disabled={busy}
                      onClick={() =>
                        void act('archive-cost', { id: c.id }, false)
                      }
                    >
                      {c.archived ? 'Restaurar' : 'Arquivar'}
                    </button>
                  </article>
                ))}
            </div>
            {!costs.length && (
              <Empty
                title="Nenhum custo neste período"
                text="Lance uma despesa ou importe os custos do seu backup pela área Operação."
              />
            )}
          </section>
        </>
      )}
      {modal && (
        <dialog
          ref={modalRef}
          className={`ops-dialog ${modal.kind === 'import' || modal.kind === 'schedule' ? 'wide' : ''}`}
          onClick={(e) => {
            if (e.target === e.currentTarget && !busy) setModal(null);
          }}
        >
          {error && (
            <FeedbackOverlay message={error} onClose={() => setError('')} />
          )}
          <div className="ops-dialog-heading">
            <div>
              <span className="section-kicker">
                {modal.kind === 'import'
                  ? 'Conferência antes da importação'
                  : 'Operação'}
              </span>
              <h2>
                {modal.kind === 'plan'
                  ? planProfile?.name
                  : modal.kind === 'reference'
                    ? ref
                      ? 'Ficha da referência'
                      : 'Nova referência'
                    : modal.kind === 'slot'
                      ? 'Postagem da Grade'
                      : modal.kind === 'schedule'
                        ? 'Montar semana'
                        : modal.kind === 'stock'
                          ? 'Preparação da página'
                          : modal.kind === 'activate'
                            ? 'Colocar em operação'
                            : modal.kind === 'cost'
                              ? 'Custo da operação'
                              : modal.kind === 'production'
                                ? 'Total de vídeos prontos'
                                : 'Importar backup'}
              </h2>
            </div>
            <button
              aria-label="Fechar modal"
              disabled={busy}
              onClick={() => setModal(null)}
            >
              <X />
            </button>
          </div>
          <div className="ops-dialog-body">
            {modal.kind === 'import' && backup ? (
              <>
                <p className="ops-note">
                  Somente páginas ativas serão vinculadas. Nada será criado ou
                  substituído no cadastro de páginas do Atlas. Referências,
                  custos e páginas em preparação entram nas áreas novas. As
                  vendas manuais ficam de fora.
                </p>
                <div className="ops-import-summary">
                  <strong>{candidates.length} ativas no backup</strong>
                  <strong>
                    {Object.values(mapping).filter(Boolean).length} selecionadas
                  </strong>
                  <strong>{backup.videos.length} referências</strong>
                  <strong>{backup.custos?.length || 0} custos</strong>
                </div>
                <p>
                  Confira cada vínculo. Deixe “Não importar agora” nas páginas
                  sem correspondência. Você pode importar o mesmo backup depois
                  para vincular as restantes.
                </p>
                <div className="ops-import-mapping">
                  {candidates.map((c) => (
                    <label key={c.legacyId}>
                      <span>
                        <strong>{c.name}</strong>
                        <small>
                          {c.owner}
                          {linked.has(c.legacyId)
                            ? ' · já importada'
                            : c.exactOwner
                              ? ' · nome e responsável coincidem'
                              : ' · confira o responsável'}
                        </small>
                      </span>
                      <select
                        aria-label={`Vincular ${c.name} de ${c.owner}`}
                        value={mapping[c.legacyId] || ''}
                        onChange={(e) =>
                          setMapping({
                            ...mapping,
                            [c.legacyId]: e.target.value,
                          })
                        }
                      >
                        <option value="">Não importar agora</option>
                        {profiles.map((p) => (
                          <option key={p.id} value={p.id}>
                            {p.name} · {p.facebookProfile}
                          </option>
                        ))}
                      </select>
                    </label>
                  ))}
                </div>
                <div className="ops-dialog-footer">
                  <button disabled={busy} onClick={() => setModal(null)}>
                    Cancelar
                  </button>
                  <button
                    className="ops-primary"
                    disabled={busy}
                    onClick={() =>
                      void act('import', { backup, mapping, hash: backupHash })
                    }
                  >
                    {busy ? 'Importando…' : 'Confirmar vínculos e importar'}
                  </button>
                </div>
              </>
            ) : (
              <form
                onSubmit={submit}
                key={`${modal.kind}-${modal.id || modal.key || 'new'}`}
              >
                {modal.kind === 'plan' && plan && (
                  <>
                    <label className="ops-check">
                      <input
                        name="enabled"
                        type="checkbox"
                        defaultChecked={plan.enabled}
                      />{' '}
                      Participa da Grade
                    </label>
                    <div className="ops-form-grid">
                      <Field label="Postagens por dia">
                        <input
                          name="posts"
                          type="number"
                          min="1"
                          max="12"
                          defaultValue={plan.posts}
                          required
                        />
                      </Field>
                      <Field label="Início da rotina">
                        <input
                          name="start"
                          type="date"
                          defaultValue={plan.start}
                          required
                        />
                      </Field>
                      <Field label="Dias iniciais com 1 postagem">
                        <input
                          name="rampDays"
                          type="number"
                          min="0"
                          max="30"
                          defaultValue={plan.rampDays}
                        />
                      </Field>
                      <Field label="Mecanismo">
                        <input name="mechanism" defaultValue={plan.mechanism} />
                      </Field>
                      <Field label="Países">
                        <select
                          name="countryGroup"
                          defaultValue={plan.countryGroup || ''}
                        >
                          <option value="">Não definido</option>
                          <option value="tier1">Tier 1</option>
                          <option value="basico">Básico</option>
                          <option value="aberto">Aberto</option>
                        </select>
                      </Field>
                      <Field label="Situação">
                        <select
                          name="situation"
                          defaultValue={plan.situation || 0}
                        >
                          <option value={0}>Tudo certo</option>
                          <option value={1}>Atenção</option>
                          <option value={2}>Ruim</option>
                        </select>
                      </Field>
                    </div>
                    <Field label="Janelas de postagem — uma por linha, na ordem V1, V2…">
                      <textarea
                        name="windows"
                        rows={3}
                        defaultValue={plan.windows.join('\n')}
                        placeholder={'08:00–10:00\n15:00–17:00'}
                      />
                    </Field>
                    <label className="ops-check">
                      <input
                        name="dmReady"
                        type="checkbox"
                        defaultChecked={plan.dmReady}
                      />{' '}
                      Automação de DM preparada
                    </label>
                    <Field label="Observação do perfil">
                      <textarea
                        name="observation"
                        rows={3}
                        maxLength={500}
                        defaultValue={plan.observation || ''}
                        placeholder="O que você precisa lembrar sobre este perfil?"
                      />
                    </Field>
                    <Field label="Mensagem da automação">
                      <textarea name="dm" rows={5} defaultValue={plan.dm} />
                    </Field>
                    <p className="ops-note">
                      O link, produto e rastreamento continuam na ficha atual do
                      Atlas. Prontos retirados da Grade voltam ao estoque;
                      postagens anteriores são preservadas.
                    </p>
                  </>
                )}
                {modal.kind === 'reference' && (
                  <>
                    <div className="ops-form-grid">
                      <Field label="Nome da referência">
                        <input
                          name="title"
                          defaultValue={ref?.title}
                          required
                        />
                      </Field>
                      <Field label="Nicho">
                        <input
                          name="niche"
                          defaultValue={ref?.niche || niche}
                          list="ops-niches"
                        />
                      </Field>
                      <Field label="Mecanismo">
                        <input name="mechanism" defaultValue={ref?.mechanism} />
                      </Field>
                      <Field label="Operação">
                        <select
                          name="operation"
                          defaultValue={ref?.operation || ''}
                        >
                          <option value="">Principal</option>
                          <option value="vturb">Vturb</option>
                          <option value="low">Low Ticket</option>
                        </select>
                      </Field>
                    </div>
                    <Field label="Link do vídeo original (opcional)">
                      <input name="url" type="url" defaultValue={ref?.url} />
                    </Field>
                    <Field label="Copy em inglês">
                      <textarea
                        rows={6}
                        name="copyEn"
                        defaultValue={ref?.copyEn}
                      />
                    </Field>
                    <Field label="Tradução em português">
                      <textarea
                        rows={6}
                        name="copyPt"
                        defaultValue={ref?.copyPt}
                      />
                    </Field>
                    {ref && (
                      <div className="ops-ref-usage">
                        <strong>Uso no planejamento</strong>
                        <p>
                          {
                            Object.entries(state.slots).filter(
                              ([, s]) => s.ref === ref.id,
                            ).length
                          }{' '}
                          vagas no histórico.
                        </p>
                        <details>
                          <summary>Ver onde está planejada</summary>
                          {Object.entries(state.slots)
                            .filter(([, s]) => s.ref === ref.id)
                            .sort(([a], [b]) =>
                              b.split('|')[1].localeCompare(a.split('|')[1]),
                            )
                            .slice(0, 150)
                            .map(([key, s]) => {
                              const [id, d, i] = key.split('|');
                              return (
                                <small key={key}>
                                  {profiles.find((p) => p.id === id)?.name ||
                                    'Página anterior'}{' '}
                                  · {dateLabel(d)} · V{Number(i) + 1} ·{' '}
                                  {statusNames[s.status]}
                                </small>
                              );
                            })}
                        </details>
                      </div>
                    )}
                  </>
                )}
                {modal.kind === 'production' && productionRef && (
                  <>
                    <div className="ops-production-modal-summary">
                      <span>{productionRef.title}</span>
                      <strong>{productionTotal}</strong>
                      <small>total disponível agora</small>
                    </div>
                    <Field label="Novo total de vídeos prontos">
                      <input
                        name="total"
                        type="number"
                        min="0"
                        max="10000"
                        step="1"
                        defaultValue={productionTotal}
                        autoFocus
                        required
                      />
                    </Field>
                    <p className="ops-note">
                      Este é o total final, não uma soma. Se agora existem{' '}
                      <strong>{productionTotal}</strong> e você digitar 100, o
                      total ficará em <strong>100</strong>. A diferença entra
                      nos vídeos feitos de hoje e é distribuída nas próximas
                      vagas da Grade.
                    </p>
                    <p className="ops-note">
                      Quando uma vaga muda de <strong>Pronto</strong> para{' '}
                      <strong>Postado</strong>, um vídeo sai deste total
                      automaticamente.
                    </p>
                  </>
                )}
                {modal.kind === 'slot' && (
                  <>
                    <p className="ops-note">
                      {
                        profiles.find((p) => p.id === modal.key?.split('|')[0])
                          ?.name
                      }{' '}
                      · {dateLabel(modal.key!.split('|')[1])} · V
                      {Number(modal.key!.split('|')[2]) + 1}
                    </p>
                    <Field label="Referência">
                      <select name="ref" defaultValue={slot?.ref || ''}>
                        <option value="">Sem referência</option>
                        {state.refs
                          .filter((r) => !r.archived || r.id === slot?.ref)
                          .map((r) => (
                            <option key={r.id} value={r.id}>
                              {r.niche} · {r.title}
                            </option>
                          ))}
                      </select>
                    </Field>
                    <Field label="Situação">
                      <select name="status" defaultValue={slot?.status || 0}>
                        {statusNames.map((s, i) => (
                          <option key={s} value={i}>
                            {s}
                          </option>
                        ))}
                      </select>
                    </Field>
                    <p className="ops-note">
                      “Postado” é sua confirmação de publicação. O Atlas não
                      publica no Facebook.
                    </p>
                    {slot?.extra && slot.status !== 2 && (
                      <button
                        type="button"
                        className="ops-danger-secondary"
                        disabled={busy}
                        onClick={() =>
                          void act(
                            'remove-extra-slot',
                            { key: modal.key },
                            true,
                          )
                        }
                      >
                        Remover este vídeo extra
                      </button>
                    )}
                  </>
                )}
                {modal.kind === 'schedule' && (
                  <>
                    <p className="ops-note">
                      Semana de {dateLabel(week)} a{' '}
                      {dateLabel(addDays(week, 6))}. Cada página segue sua
                      quantidade de postagens. Vagas prontas e postadas são
                      preservadas.
                    </p>
                    <h3>Páginas da Grade</h3>
                    <div className="ops-pick-list">
                      {scheduled.map((p) => (
                        <label className="ops-check" key={p.id}>
                          <input
                            type="checkbox"
                            name="pages"
                            value={p.id}
                            defaultChecked
                          />
                          <span>
                            {p.name}
                            <small>
                              {p.facebookProfile} · {p.niche} ·{' '}
                              {state.plans[p.id].posts}/dia
                            </small>
                          </span>
                        </label>
                      ))}
                    </div>
                    {!scheduled.length && (
                      <p>
                        Configure primeiro as páginas que participam da Grade.
                      </p>
                    )}
                    <h3>Referências para distribuir</h3>
                    <div className="ops-pick-list">
                      {state.refs
                        .filter(
                          (r) => !r.archived && (!niche || r.niche === niche),
                        )
                        .map((r) => (
                          <label className="ops-check" key={r.id}>
                            <input name="refs" type="checkbox" value={r.id} />
                            <span>
                              {r.title}
                              <small>
                                {r.niche} · {r.operation || 'Principal'}
                              </small>
                            </span>
                          </label>
                        ))}
                    </div>
                    <label className="ops-check">
                      <input name="keep" type="checkbox" defaultChecked />{' '}
                      Manter referências já planejadas
                    </label>
                    <label className="ops-check">
                      <input name="futureOnly" type="checkbox" defaultChecked />{' '}
                      Somente de hoje em diante
                    </label>
                    <p className="ops-note">
                      O rodízio respeita o nicho e alterna a referência inicial
                      entre páginas. Vídeos prontos do estoque entram
                      automaticamente nas vagas mais próximas da mesma
                      referência. Se houver menos referências que postagens no
                      dia, poderá haver repetição.
                    </p>
                  </>
                )}
                {modal.kind === 'stock' && (
                  <>
                    <div className="ops-form-grid">
                      <Field label="Nome da página">
                        <input
                          name="name"
                          defaultValue={stock?.name}
                          required
                        />
                      </Field>
                      <Field label="Responsável">
                        <input
                          name="owner"
                          defaultValue={stock?.owner}
                          list="ops-owners"
                        />
                      </Field>
                      <Field label="Nicho">
                        <input
                          name="niche"
                          defaultValue={stock?.niche}
                          list="ops-niches"
                        />
                      </Field>
                      <Field label="Data de criação">
                        <input
                          name="created"
                          type="date"
                          defaultValue={stock?.created || todayBR()}
                          required
                        />
                      </Field>
                    </div>
                    <h3>Checklist de preparação</h3>
                    {stockChecklist.map(({ key, label }) => (
                      <label key={key} className="ops-check">
                        <input
                          type="checkbox"
                          name={key}
                          defaultChecked={stock?.checks[key]}
                        />
                        {label}
                      </label>
                    ))}
                  </>
                )}
                {modal.kind === 'activate' && (
                  <>
                    <p>
                      Colocar <strong>{stock?.name}</strong> em operação?
                    </p>
                    <p>
                      O Atlas cadastra a página automaticamente em{' '}
                      <strong>Páginas por perfil do Facebook</strong> e na{' '}
                      <strong>Grade</strong>, com o responsável{' '}
                      <strong>{stock?.owner || 'Sem grupo'}</strong> e nicho{' '}
                      <strong>{stock?.niche || 'ED'}</strong>.
                    </p>
                    <div className="ops-form-grid">
                      <Field label="Como colocar em operação?">
                        <select name="mode" required defaultValue="">
                          <option value="" disabled>Escolha uma opção</option>
                          <option value="new">Criar uma nova página</option>
                          {archivedPages.some(p => p.name.trim().toLocaleLowerCase() === stock?.name.trim().toLocaleLowerCase()) && <option value="restore">Recuperar uma página arquivada</option>}
                        </select>
                      </Field>
                      {archivedPages.some(p => p.name.trim().toLocaleLowerCase() === stock?.name.trim().toLocaleLowerCase()) && <Field label="Arquivada para recuperar (se escolher recuperar)">
                        <select name="restoreId" defaultValue="">
                          <option value="">Selecione o cadastro arquivado</option>
                          {archivedPages.filter(p => p.name.trim().toLocaleLowerCase() === stock?.name.trim().toLocaleLowerCase()).map(p => <option key={p.id} value={p.id}>{p.name} · {p.facebookProfile} · {p.subid}</option>)}
                        </select>
                      </Field>}
                      <Field label="Domínio do link">
                        <select name="domainId" required defaultValue="">
                          <option value="" disabled>Selecione o domínio</option>
                          {domains.map(d => <option key={d.id} value={d.id}>{d.hostname}</option>)}
                        </select>
                      </Field>
                      <Field label="Destino após a Bridge">
                        <select name="destination" value={activationDestination} onChange={event => setActivationDestination(event.target.value)}>
                          <option value="producer">Produto salvo</option>
                          <option value="vsl">VSL própria (segunda URL)</option>
                        </select>
                      </Field>
                      {activationDestination === 'producer' ? <Field label="Produto">
                        <select name="productId" required defaultValue="">
                          <option value="" disabled>Selecione o produto salvo</option>
                          {products.map(p => <option key={p.id} value={p.id}>{p.name}</option>)}
                        </select>
                      </Field> : <>
                        <Field label="URL da sua VSL"><input type="url" name="vslUrl" required placeholder="https://seusite.com/vsl" /></Field>
                        <Field label="Link de checkout / afiliado (opcional)"><input type="url" name="checkoutUrl" placeholder="https://…" /></Field>
                      </>}
                    </div>
                    <p className="ops-note">A rotina começa hoje: 1º dia V1; 2º dia V1 e V2; do 3º dia em diante V1, V2 e V3. O domínio será usado como Bridge Page. Depois dela, o visitante segue para o produto salvo ou para a URL da sua VSL, conforme a opção escolhida. Ao recuperar, o histórico e o SubID são mantidos, com o responsável do estoque e o domínio/produto escolhidos aqui. Ao criar outra, o nome é preservado e um SubID já ocupado recebe -2, -3…</p>
                  </>
                )}
                {modal.kind === 'cost' && (
                  <>
                    <div className="ops-form-grid">
                      <Field label="Data">
                        <input
                          type="date"
                          name="date"
                          defaultValue={cost?.date || todayBR()}
                          required
                        />
                      </Field>
                      <Field label="Valor em R$">
                        <input
                          type="number"
                          step="0.01"
                          min="0.01"
                          name="amount"
                          defaultValue={cost?.amount}
                          required
                        />
                      </Field>
                      <Field label="Categoria">
                        <select
                          name="category"
                          defaultValue={cost?.category || 'perfil'}
                        >
                          {[
                            'perfil',
                            'curso',
                            'ferramenta',
                            'tráfego',
                            'outro',
                          ].map((c) => (
                            <option key={c}>{c}</option>
                          ))}
                        </select>
                      </Field>
                      <Field label="Responsável (opcional)">
                        <input
                          name="owner"
                          list="ops-owners"
                          defaultValue={cost?.owner}
                        />
                      </Field>
                    </div>
                    <Field label="Descrição">
                      <input
                        name="description"
                        defaultValue={cost?.description}
                        required
                      />
                    </Field>
                  </>
                )}
                <div className="ops-dialog-footer">
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => setModal(null)}
                  >
                    {modal.kind === 'activate' ? 'Não' : 'Cancelar'}
                  </button>
                  <button className="ops-primary" disabled={busy}>
                    {busy
                      ? 'Salvando…'
                      : modal.kind === 'activate'
                        ? 'Sim, colocar em operação'
                        : modal.kind === 'schedule'
                          ? 'Distribuir semana'
                          : modal.kind === 'production'
                            ? 'Definir total'
                            : 'Salvar'}
                  </button>
                </div>
              </form>
            )}
          </div>
        </dialog>
      )}
      <datalist id="ops-niches">
        {niches.map((n) => (
          <option key={n} value={n} />
        ))}
      </datalist>
      <datalist id="ops-owners">
        {owners.map((o) => (
          <option key={o} value={o} />
        ))}
      </datalist>
    </div>
  );
}
function Field({ label, children }: { label: string; children: ReactNode }) {
  return (
    <label className="ops-field">
      <span>{label}</span>
      {children}
    </label>
  );
}
function FeedbackOverlay({
  message,
  onClose,
}: {
  message: string;
  onClose: () => void;
}) {
  return (
    <div className="ops-feedback-overlay" role="presentation">
      <section
        className="ops-feedback-card"
        role="alertdialog"
        aria-modal="true"
        aria-labelledby="ops-feedback-title"
      >
        <span className="section-kicker">Atenção</span>
        <h2 id="ops-feedback-title">Não foi possível concluir</h2>
        <p>{message}</p>
        <button className="ops-primary" type="button" onClick={onClose}>
          Entendi
        </button>
      </section>
    </div>
  );
}
function Empty({ title, text }: { title: string; text: string }) {
  return (
    <div className="ops-empty">
      <Archive />
      <h3>{title}</h3>
      <p>{text}</p>
    </div>
  );
}
function Kpi({
  label,
  value,
  note,
}: {
  label: string;
  value: string;
  note: string;
}) {
  return (
    <article>
      <span>{label}</span>
      <strong>{value}</strong>
      <p>{note}</p>
    </article>
  );
}
