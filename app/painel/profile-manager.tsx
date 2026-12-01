'use client';

import { useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { useRouter } from 'next/navigation';
import { ArchiveReasonDialog } from './archive-reason-dialog';
import {
  Archive,
  ArrowRight,
  Check,
  CheckCircle2,
  ChevronRight,
  Clipboard,
  Code2,
  Copy,
  Globe2,
  Link2,
  Package,
  Pencil,
  Plus,
  RotateCcw,
  Search,
  ShoppingCart,
  Trash2,
  Users,
  WalletCards,
  X,
} from 'lucide-react';
import type {
  AccessConnectionType,
  LinkDomain,
  Profile,
  ProfileAccess,
  ProfileMetrics,
  SavedProduct,
} from '@/db';
import { normalizeSlug, validHttpUrl } from '@/lib/config';
import type { PeriodKey } from '@/lib/period';

type ProducerLinkForm = {
  productName: string;
  url: string;
  weight: number;
};

type FormState = {
  name: string;
  niche: 'ED' | 'WL';
  facebookProfile: string;
  linkDomainId: string;
  subid: string;
  flowType: 'bridge' | 'redirect' | 'vturb';
  bridgeUrl: string;
  destinationType: 'vsl' | 'producer';
  vslUrl: string;
  affiliateUrl: string;
  producerLinks: ProducerLinkForm[];
  geoRedirectEnabled: boolean;
  worldwideUrl: string;
  offerName: string;
  tags: string;
};

type ProfileSortField = 'visitors' | 'passage' | 'checkouts' | 'sales';
type SortDirection = 'asc' | 'desc';
type AccessFilter = 'all' | 'passed' | 'checkout' | 'sale';

const profilePeriods: Array<[PeriodKey, string]> = [
  ['today', 'Hoje'],
  ['yesterday', 'Ontem'],
  ['7d', '7 dias'],
  ['30d', '30 dias'],
];

const emptyForm: FormState = {
  name: '',
  niche: 'ED',
  facebookProfile: '',
  linkDomainId: '',
  subid: '',
  flowType: 'bridge',
  bridgeUrl: '',
  destinationType: 'vsl',
  vslUrl: '',
  affiliateUrl: '',
  producerLinks: [{ productName: '', url: '', weight: 100 }],
  geoRedirectEnabled: false,
  worldwideUrl: '',
  offerName: '',
  tags: '',
};

type ProfileDefaults = Pick<
  FormState,
  | 'linkDomainId'
  | 'flowType'
  | 'bridgeUrl'
  | 'destinationType'
  | 'vslUrl'
  | 'affiliateUrl'
  | 'producerLinks'
  | 'offerName'
>;

const PROFILE_DEFAULTS_KEY = 'clickatlas:profile-defaults';

function profileDefaults(form: FormState): ProfileDefaults {
  return {
    linkDomainId: form.linkDomainId,
    flowType: form.flowType,
    bridgeUrl: form.bridgeUrl,
    destinationType: form.destinationType,
    vslUrl: form.vslUrl,
    affiliateUrl: form.affiliateUrl,
    producerLinks: form.producerLinks,
    offerName: form.offerName,
  };
}

function storedProfileDefaults(): ProfileDefaults | null {
  try {
    const stored = window.localStorage.getItem(PROFILE_DEFAULTS_KEY);
    return stored ? (JSON.parse(stored) as ProfileDefaults) : null;
  } catch {
    return null;
  }
}

function profileForm(profile: ProfileMetrics): FormState {
  return {
    name: profile.name,
    niche: profile.niche,
    facebookProfile: profile.facebookProfile,
    linkDomainId: profile.linkDomainId,
    subid: profile.subid,
    flowType: profile.flowType,
    bridgeUrl: profile.bridgeUrl,
    destinationType: profile.destinationType,
    vslUrl:
      profile.flowType === 'redirect'
        ? profile.vslUrl || profile.affiliateUrl
        : profile.vslUrl,
    affiliateUrl: profile.affiliateUrl,
    producerLinks: profile.producerLinks.length
      ? profile.producerLinks.map((link) => ({
          productName: link.productName,
          url: link.url,
          weight: link.weight,
        }))
      : [
          {
            productName: profile.offerName,
            url:
              profile.flowType === 'redirect'
                ? profile.vslUrl || profile.affiliateUrl
                : profile.affiliateUrl,
            weight: 100,
          },
        ],
    geoRedirectEnabled: profile.geoRedirectEnabled,
    worldwideUrl: profile.worldwideUrl,
    offerName: profile.offerName,
    tags: profile.tags.join(', '),
  };
}

function percent(value: number) {
  return `${value.toLocaleString('pt-BR', { maximumFractionDigits: 2 })}%`;
}

function offerTagTone(offerName: string) {
  let hash = 0;
  for (const character of offerName) {
    hash = (hash * 31 + character.charCodeAt(0)) | 0;
  }
  return `tone-${(hash >>> 0) % 8}`;
}

function percentage(numerator: number, denominator: number) {
  return denominator ? Math.min((numerator / denominator) * 100, 100) : 0;
}

function money(value: number, currency: 'USD' | 'BRL' = 'USD') {
  return new Intl.NumberFormat('pt-BR', {
    style: 'currency',
    currency,
  }).format(value);
}

function countryFlag(code: string) {
  if (!/^[A-Z]{2}$/.test(code) || code === 'XX') return '🌐';
  return String.fromCodePoint(
    ...Array.from(code).map((character) => 127397 + character.charCodeAt(0)),
  );
}

function countryName(code: string) {
  if (code === 'XX') return 'Não identificado';
  try {
    return (
      new Intl.DisplayNames(['pt-BR'], { type: 'region' }).of(code) ?? code
    );
  } catch {
    return code;
  }
}

function formatTime(value: string) {
  return new Intl.DateTimeFormat('pt-BR', {
    dateStyle: 'short',
    timeStyle: 'short',
    timeZone: 'America/Sao_Paulo',
  }).format(new Date(value));
}

export function ProfileManager({
  profiles,
  linkDomains,
  products,
  period,
  periodLabel,
  from,
  to,
  usdBrlRate,
}: {
  profiles: ProfileMetrics[];
  linkDomains: LinkDomain[];
  products: SavedProduct[];
  period: PeriodKey;
  periodLabel: string;
  from: string;
  to: string;
  usdBrlRate: number;
}) {
  const router = useRouter();
  const [mounted, setMounted] = useState(false);
  const [customBridge, setCustomBridge] = useState(false);
  const [archiving, setArchiving] = useState<ProfileMetrics | null>(null);
  const [selected, setSelected] = useState<ProfileMetrics | null>(null);
  const [selectedAccessFilter, setSelectedAccessFilter] =
    useState<AccessFilter>('all');
  const [editing, setEditing] = useState<ProfileMetrics | null | undefined>();
  const [integrating, setIntegrating] = useState<ProfileMetrics | null>(null);
  const [form, setForm] = useState<FormState>(emptyForm);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const [saveMessage, setSaveMessage] = useState('');
  const [tagDraft, setTagDraft] = useState('');
  const [savedProducts, setSavedProducts] = useState(products);
  const [productLibraryOpen, setProductLibraryOpen] = useState(false);
  const [catalogProductName, setCatalogProductName] = useState('');
  const [catalogProductUrl, setCatalogProductUrl] = useState('');
  const [catalogSaving, setCatalogSaving] = useState(false);
  const [catalogError, setCatalogError] = useState('');
  const [catalogMessage, setCatalogMessage] = useState('');
  const [bulkProducerOpen, setBulkProducerOpen] = useState(false);
  const [bulkAffiliateUrl, setBulkAffiliateUrl] = useState('');
  const [bulkOfferName, setBulkOfferName] = useState('');
  const [bulkSaving, setBulkSaving] = useState(false);
  const [bulkError, setBulkError] = useState('');
  const [copied, setCopied] = useState('');
  const [facebookFilter, setFacebookFilter] = useState('all');
  const [tagFilter, setTagFilter] = useState('all');
  const [searchTerm, setSearchTerm] = useState('');
  const [archivedOpen, setArchivedOpen] = useState(false);
  const [archiveSearch, setArchiveSearch] = useState('');
  const [sortField, setSortField] = useState<ProfileSortField>('visitors');
  const [sortDirection, setSortDirection] = useState<SortDirection>('desc');
  const [defaultSaved, setDefaultSaved] = useState(false);
  const [subidCustomized, setSubidCustomized] = useState(false);
  useEffect(() => setMounted(true), []);
  useEffect(() => setSavedProducts(products), [products]);
  const facebookProfiles = useMemo(
    () =>
      Array.from(
        new Set(
          profiles
            .filter((profile) => profile.active)
            .map((profile) => profile.facebookProfile),
        ),
      ).sort((a, b) => a.localeCompare(b, 'pt-BR')),
    [profiles],
  );
  const reusableTags = useMemo(
    () =>
      Array.from(
        new Set(
          profiles
            .filter((profile) => profile.active)
            .flatMap((profile) => profile.tags),
        ),
      ).sort((a, b) => a.localeCompare(b, 'pt-BR')),
    [profiles],
  );
  const producerProfiles = useMemo(
    () =>
      profiles.filter(
        (profile) => profile.active && profile.destinationType === 'producer',
      ),
    [profiles],
  );
  const filteredProfiles = useMemo(() => {
    const normalizedSearch = searchTerm.trim().toLocaleLowerCase('pt-BR');
    const byStatus = profiles.filter((profile) => profile.active);
    const bySearch = normalizedSearch
      ? byStatus.filter(
          (profile) =>
            profile.name
              .toLocaleLowerCase('pt-BR')
              .includes(normalizedSearch) ||
            profile.subid.toLocaleLowerCase('pt-BR').includes(normalizedSearch),
        )
      : byStatus;
    const byFacebook =
      facebookFilter === 'all'
        ? bySearch
        : bySearch.filter(
            (profile) => profile.facebookProfile === facebookFilter,
          );
    const filtered =
      tagFilter === 'all'
        ? byFacebook
        : byFacebook.filter((profile) => profile.tags.includes(tagFilter));
    const valueFor = (profile: ProfileMetrics) => {
      if (sortField === 'visitors') return profile.bridgeViews;
      if (sortField === 'passage') return profile.bridgeToVsl;
      if (sortField === 'checkouts') return profile.checkouts;
      return profile.sales;
    };

    return [...filtered].sort((first, second) => {
      const difference = valueFor(second) - valueFor(first);
      if (difference)
        return sortDirection === 'desc' ? difference : -difference;
      return first.name.localeCompare(second.name, 'pt-BR');
    });
  }, [
    facebookFilter,
    profiles,
    searchTerm,
    sortDirection,
    sortField,
    tagFilter,
  ]);

  const selectedTags = form.tags
    .split(',')
    .map((tag) => tag.trim())
    .filter(Boolean);

  function changeSort(field: ProfileSortField) {
    if (field === sortField) {
      setSortDirection((current) => (current === 'desc' ? 'asc' : 'desc'));
      return;
    }
    setSortField(field);
    setSortDirection('desc');
  }

  function domainBridge(domainId: string) {
    const domain = linkDomains.find((item) => item.id === domainId);
    return domain ? `https://${domain.hostname}/` : '';
  }

  function hasCustomBridge(url: string, domainId: string) {
    const automatic = domainBridge(domainId);
    return !!url && url !== automatic && `${url}/` !== automatic;
  }

  const automaticBridge = domainBridge(form.linkDomainId);
  const effectiveBridge =
    customBridge || !automaticBridge ? form.bridgeUrl : automaticBridge;

  function openCreate() {
    const defaults = storedProfileDefaults();
    const defaultDomain =
      defaults?.linkDomainId &&
      linkDomains.some((domain) => domain.id === defaults.linkDomainId)
        ? defaults.linkDomainId
        : linkDomains[0]?.id || '';
    setCustomBridge(hasCustomBridge(defaults?.bridgeUrl || '', defaultDomain));
    setEditing(null);
    setForm({
      ...emptyForm,
      ...defaults,
      linkDomainId: defaultDomain,
    });
    setSubidCustomized(false);
    setDefaultSaved(false);
    setError('');
    setSaveMessage('');
    setTagDraft('');
  }

  function openEdit(profile: ProfileMetrics) {
    setCustomBridge(hasCustomBridge(profile.bridgeUrl, profile.linkDomainId));
    setEditing(profile);
    setForm(profileForm(profile));
    setSubidCustomized(true);
    setDefaultSaved(false);
    setError('');
    setSaveMessage('');
    setTagDraft('');
  }

  function openProfile(profile: ProfileMetrics, filter: AccessFilter = 'all') {
    setSelectedAccessFilter(filter);
    setSelected(profile);
  }

  function openBulkProducerEdit() {
    setBulkAffiliateUrl(producerProfiles[0]?.affiliateUrl || '');
    setBulkOfferName(producerProfiles[0]?.offerName || '');
    setBulkError('');
    setBulkProducerOpen(true);
  }

  async function submitBulkProducer(event: { preventDefault(): void }) {
    event.preventDefault();
    setBulkSaving(true);
    setBulkError('');
    try {
      const response = await fetch('/api/profiles/producer-link', {
        method: 'PATCH',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({
          affiliateUrl: bulkAffiliateUrl,
          offerName: bulkOfferName,
        }),
      });
      const result = (await response.json()) as {
        updated?: number;
        error?: string;
      };
      if (!response.ok) {
        throw new Error(result.error || 'Não foi possível trocar os links.');
      }
      setBulkProducerOpen(false);
      router.refresh();
    } catch (cause) {
      setBulkError(cause instanceof Error ? cause.message : String(cause));
    } finally {
      setBulkSaving(false);
    }
  }

  function closeForm() {
    setEditing(undefined);
    setError('');
    setSaveMessage('');
    setTagDraft('');
  }

  function addTags(value = tagDraft) {
    const additions = value
      .split(',')
      .map((tag) => tag.trim())
      .filter(Boolean);
    if (!additions.length) return;
    const tags = Array.from(new Set([...selectedTags, ...additions])).slice(
      0,
      20,
    );
    setField('tags', tags.join(', '));
    setTagDraft('');
  }

  function removeTag(tag: string) {
    setField('tags', selectedTags.filter((item) => item !== tag).join(', '));
  }

  function setField<Field extends keyof FormState>(
    field: Field,
    value: FormState[Field],
  ) {
    if (field === 'subid') setSubidCustomized(true);
    if (!['name', 'facebookProfile', 'subid'].includes(field)) {
      setDefaultSaved(false);
    }
    setForm((current) => ({
      ...current,
      [field]: value,
      ...(field === 'name' && !editing && !subidCustomized
        ? { subid: normalizeSlug(String(value), '') }
        : {}),
    }));
  }

  function updateProducerLink(
    index: number,
    field: keyof ProducerLinkForm,
    value: string | number,
  ) {
    setDefaultSaved(false);
    setForm((current) => ({
      ...current,
      producerLinks: current.producerLinks.map((link, linkIndex) =>
        linkIndex === index ? { ...link, [field]: value } : link,
      ),
    }));
  }

  function updateProducerProduct(index: number, productName: string) {
    const normalizedName = productName.trim().toLocaleLowerCase('pt-BR');
    const savedProduct = savedProducts.find(
      (product) =>
        product.name.trim().toLocaleLowerCase('pt-BR') === normalizedName,
    );
    setDefaultSaved(false);
    setForm((current) => ({
      ...current,
      producerLinks: current.producerLinks.map((link, linkIndex) =>
        linkIndex === index
          ? {
              ...link,
              productName,
              ...(savedProduct ? { url: savedProduct.affiliateUrl } : {}),
            }
          : link,
      ),
    }));
  }

  function openProductLibrary(product?: SavedProduct) {
    setCatalogProductName(product?.name || '');
    setCatalogProductUrl(product?.affiliateUrl || '');
    setCatalogError('');
    setCatalogMessage('');
    setProductLibraryOpen(true);
  }

  async function submitCatalogProduct(event: { preventDefault(): void }) {
    event.preventDefault();
    setCatalogSaving(true);
    setCatalogError('');
    setCatalogMessage('');
    try {
      const response = await fetch('/api/products', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({
          name: catalogProductName,
          affiliateUrl: catalogProductUrl,
        }),
      });
      const result = (await response.json()) as {
        product?: SavedProduct;
        error?: string;
      };
      if (!response.ok || !result.product) {
        throw new Error(result.error || 'Não foi possível salvar o produto.');
      }
      setSavedProducts((current) =>
        [
          ...current.filter((item) => item.id !== result.product!.id),
          result.product!,
        ].sort((first, second) =>
          first.name.localeCompare(second.name, 'pt-BR'),
        ),
      );
      setCatalogProductName(result.product.name);
      setCatalogProductUrl(result.product.affiliateUrl);
      setCatalogMessage('Produto salvo. Ele já pode ser usado nos destinos.');
    } catch (cause) {
      setCatalogError(cause instanceof Error ? cause.message : String(cause));
    } finally {
      setCatalogSaving(false);
    }
  }

  function addProducerLink() {
    setDefaultSaved(false);
    setForm((current) => {
      const nextCount = current.producerLinks.length + 1;
      const evenWeight = Math.floor(100 / nextCount);
      const links = [
        ...current.producerLinks,
        { productName: '', url: '', weight: evenWeight },
      ].map((link, index) => ({
        ...link,
        weight:
          index === nextCount - 1
            ? 100 - evenWeight * (nextCount - 1)
            : evenWeight,
      }));
      return { ...current, producerLinks: links };
    });
  }

  function removeProducerLink(index: number) {
    setDefaultSaved(false);
    setForm((current) => {
      if (current.producerLinks.length === 1) return current;
      const remaining = current.producerLinks.filter(
        (_, linkIndex) => linkIndex !== index,
      );
      const evenWeight = Math.floor(100 / remaining.length);
      return {
        ...current,
        producerLinks: remaining.map((link, linkIndex) => ({
          ...link,
          weight:
            linkIndex === remaining.length - 1
              ? 100 - evenWeight * (remaining.length - 1)
              : evenWeight,
        })),
      };
    });
  }

  function validateProducerLinks() {
    if (form.flowType === 'vturb' && form.producerLinks.every(link => !link.url.trim())) return '';
    if (
      !form.producerLinks.length ||
      form.producerLinks.some(
        (link) =>
          !link.productName.trim() ||
          !validHttpUrl(link.url) ||
          !Number.isFinite(link.weight) ||
          link.weight <= 0,
      )
    ) {
      return 'Preencha o produto, a URL e a porcentagem de todos os grupos.';
    }
    const total = form.producerLinks.reduce(
      (sum, link) => sum + Number(link.weight),
      0,
    );
    return Math.abs(total - 100) > 0.01
      ? 'A soma das porcentagens dos links precisa ser 100%.'
      : '';
  }

  function saveAsDefault() {
    const producerError = validateProducerLinks();
    if (
      (form.flowType !== 'redirect' && !validHttpUrl(effectiveBridge)) ||
      (form.flowType === 'vturb' && !validHttpUrl(form.vslUrl)) ||
      producerError
    ) {
      setError(
        producerError ||
          'Preencha as URLs da configuração antes de salvar o padrão.',
      );
      return;
    }
    window.localStorage.setItem(
      PROFILE_DEFAULTS_KEY,
      JSON.stringify(
        profileDefaults({
          ...form,
          bridgeUrl: customBridge || !automaticBridge ? form.bridgeUrl : '',
        }),
      ),
    );
    setError('');
    setDefaultSaved(true);
  }

  function setFlowType(flowType: FormState['flowType']) {
    setDefaultSaved(false);
    setForm((current) => ({
      ...current,
      flowType,
      destinationType: flowType === 'bridge' ? 'producer' : 'vsl',
      ...(flowType === 'redirect' && !current.producerLinks[0]?.url
        ? {
            producerLinks: [
              {
                productName: current.offerName,
                url: current.vslUrl || current.affiliateUrl,
                weight: 100,
              },
            ],
          }
        : {}),
    }));
  }

  async function submit(event: { preventDefault(): void }) {
    event.preventDefault();
    setSaving(true);
    setError('');
    setSaveMessage('');
    try {
      const producerError = validateProducerLinks();
      if (producerError) throw new Error(producerError);
      const submittedTags = Array.from(
        new Set([
          ...selectedTags,
          ...tagDraft
            .split(',')
            .map((tag) => tag.trim())
            .filter(Boolean),
        ]),
      ).slice(0, 20);
      const response = await fetch(
        editing ? `/api/profiles/${editing.id}` : '/api/profiles',
        {
          method: editing ? 'PUT' : 'POST',
          headers: { 'content-type': 'application/json' },
          body: JSON.stringify({
            ...form,
            bridgeUrl: effectiveBridge,
            affiliateUrl: form.producerLinks[0]?.url || form.affiliateUrl,
            offerName: form.producerLinks[0]?.productName || form.offerName,
            vslUrl:
              form.flowType === 'redirect'
                ? form.producerLinks[0]?.url || form.vslUrl
                : form.vslUrl,
            tags: submittedTags.join(', '),
          }),
        },
      );
      const result = (await response.json()) as {
        profile?: Profile;
        error?: string;
      };
      if (!response.ok) {
        throw new Error(result.error || 'Não foi possível salvar.');
      }
      if (result.profile) {
        const savedProfile: ProfileMetrics = editing
          ? { ...editing, ...result.profile }
          : {
              ...result.profile,
              bridgeViews: 0,
              bridgeToVsl: 0,
              vslViews: 0,
              vslToCheckout: 0,
              checkouts: 0,
              sales: 0,
              commission: 0,
              passageRate: 0,
              escapeRate: 0,
              checkoutRate: 0,
              conversionRate: 0,
              countries: [],
              accesses: [],
              trafficSeries: [],
            };
        setEditing(savedProfile);
        setForm(profileForm(savedProfile));
        setSubidCustomized(true);
      }
      setSaveMessage(
        editing ? 'Alterações salvas.' : 'Página criada com sucesso.',
      );
      router.refresh();
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : String(cause));
    } finally {
      setSaving(false);
    }
  }

  async function setActive(profile: ProfileMetrics, active: boolean) {
    if (!active) {
      setArchiving(profile);
      return;
    }
    const response = await fetch(`/api/profiles/${profile.id}`, {
      method: 'PATCH',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ active: true }),
    });
    if (response.ok) {
      setSelected(null);
      router.refresh();
    }
  }

  async function copy(value: string, key: string) {
    await navigator.clipboard.writeText(value);
    setCopied(key);
    window.setTimeout(() => setCopied(''), 1600);
  }

  function publicOrigin(profile: ProfileMetrics) {
    const domain = linkDomains.find((item) => item.id === profile.linkDomainId);
    return domain ? `https://${domain.hostname}` : window.location.origin;
  }

  function publicEntry(profile: ProfileMetrics) {
    const url = new URL(publicOrigin(profile));
    url.searchParams.set('subid', profile.subid);
    return url.toString();
  }

  return (
    <section className="profiles-section">
      {archiving && (
        <ArchiveReasonDialog
          page={archiving}
          onClose={() => setArchiving(null)}
          onSaved={() => {
            setArchiving(null);
            setSelected(null);
            router.refresh();
          }}
        />
      )}
      <div className="profiles-heading">
        <div>
          <span className="section-kicker">Páginas</span>
          <h2>
            Páginas por perfil do Facebook{' '}
            <small>{filteredProfiles.length}</small>
          </h2>
          <p>
            Clique em uma linha para ver o funil, a geografia e cada acesso.
          </p>
        </div>
        <div className="profiles-heading-actions">
          <button
            className="archived-pages-button"
            type="button"
            onClick={() => {
              setArchiveSearch('');
              setArchivedOpen(true);
            }}
          >
            <Archive /> Arquivadas
          </button>
          <button className="primary-button" type="button" onClick={openCreate}>
            <Plus /> Nova página
          </button>
        </div>
      </div>

      <div className="profiles-toolbar">
        <div className="profiles-filter-group">
          <label className="profile-search">
            <span>Buscar página</span>
            <span className="profile-search-input">
              <Search />
              <input
                type="search"
                value={searchTerm}
                onChange={(event) => setSearchTerm(event.target.value)}
                placeholder="Nome ou SubID"
              />
            </span>
          </label>
          <label className="profile-filter">
            <span>Filtrar por perfil</span>
            <select
              value={facebookFilter}
              onChange={(event) => setFacebookFilter(event.target.value)}
            >
              <option value="all">Todos os perfis</option>
              {facebookProfiles.map((name) => (
                <option value={name} key={name}>
                  {name}
                </option>
              ))}
            </select>
          </label>
          <label className="profile-filter profile-tag-filter">
            <span>Filtrar por tag</span>
            <select
              value={tagFilter}
              onChange={(event) => setTagFilter(event.target.value)}
            >
              <option value="all">Todas as tags</option>
              {reusableTags.map((tag) => (
                <option value={tag} key={tag}>
                  {tag}
                </option>
              ))}
            </select>
          </label>
          <label className="profile-sort-control">
            <span>Classificar por</span>
            <select
              value={sortField}
              onChange={(event) => {
                setSortField(event.target.value as ProfileSortField);
                setSortDirection('desc');
              }}
            >
              <option value="visitors">Mais visitantes</option>
              <option value="passage">Mais passagens</option>
              <option value="checkouts">Mais checkouts</option>
              <option value="sales">Mais vendas</option>
            </select>
          </label>
        </div>
        <div className="bulk-product-action">
          <span>Ação em massa</span>
          <button
            className="secondary-button bulk-producer-button"
            type="button"
            onClick={openBulkProducerEdit}
            disabled={!producerProfiles.length}
          >
            <Link2 /> Atualizar produto
          </button>
        </div>
      </div>

      <div className="profile-list-wrap">
        <div className="profile-list-heading">
          <span>Nome da página</span>
          <span>URL</span>
          <SortHeader
            active={sortField === 'visitors'}
            direction={sortDirection}
            label="Visitantes"
            onClick={() => changeSort('visitors')}
          />
          <SortHeader
            active={sortField === 'passage'}
            direction={sortDirection}
            label="Passagem"
            onClick={() => changeSort('passage')}
          />
          <span>Passou / Fuga</span>
          <SortHeader
            active={sortField === 'checkouts'}
            direction={sortDirection}
            label="Checkout"
            onClick={() => changeSort('checkouts')}
          />
          <SortHeader
            active={sortField === 'sales'}
            direction={sortDirection}
            label="Vendas"
            onClick={() => changeSort('sales')}
          />
          <span />
        </div>
        <div className="profile-list">
          {filteredProfiles.map((profile) => (
            <div
              className={`profile-list-row${profile.active ? '' : ' inactive-row'}`}
              key={profile.id}
              role="button"
              tabIndex={0}
              onClick={() => openProfile(profile)}
              onKeyDown={(event) => {
                if (event.target !== event.currentTarget) return;
                if (event.key === 'Enter' || event.key === ' ') {
                  event.preventDefault();
                  openProfile(profile);
                }
              }}
            >
              <span className="profile-list-name">
                <span className="profile-name-title">
                  <i
                    className={`profile-niche-badge niche-${profile.niche.toLowerCase()}`}
                  >
                    {profile.niche}
                  </i>
                  <strong>{profile.name}</strong>
                  {profile.offerName && (
                    <i
                      className={`profile-offer-tag ${offerTagTone(profile.offerName)}`}
                    >
                      {profile.offerName}
                    </i>
                  )}
                </span>
                <small>
                  {profile.facebookProfile} · subid={profile.subid}
                </small>
                {!!profile.tags.length && (
                  <span className="profile-tags">
                    {profile.tags.map((tag) => (
                      <i key={tag}>{tag}</i>
                    ))}
                  </span>
                )}
              </span>
              <span className="profile-url-cell" data-label="URL">
                <button
                  className="profile-url-copy"
                  type="button"
                  onClick={(event) => {
                    event.stopPropagation();
                    void copy(publicEntry(profile), `row-url-${profile.id}`);
                  }}
                  aria-label={`Copiar URL de ${profile.name}`}
                >
                  {copied === `row-url-${profile.id}` ? <Check /> : <Copy />}
                  {copied === `row-url-${profile.id}` ? 'Copiada' : 'Copiar'}
                </button>
              </span>
              <span data-label="Visitantes">
                <b>{profile.bridgeViews.toLocaleString('pt-BR')}</b>
              </span>
              <span data-label="Passagem">
                <b>{profile.bridgeToVsl.toLocaleString('pt-BR')}</b>
              </span>
              <span className="profile-rate-cell" data-label="Passou / Fuga">
                <span
                  className="profile-rate-bar"
                  aria-label={`${percent(profile.passageRate)} passou e ${percent(profile.escapeRate)} fugiu`}
                >
                  <i
                    className="passed"
                    style={{ width: `${profile.passageRate}%` }}
                  />
                  <i
                    className="escaped"
                    style={{ width: `${profile.escapeRate}%` }}
                  />
                </span>
                <small className="profile-rate-labels">
                  <b className="passed">
                    {percent(profile.passageRate)} passou
                  </b>
                  <b className="escaped">{percent(profile.escapeRate)} fuga</b>
                </small>
              </span>
              <span data-label="Checkout">
                <button
                  className="profile-metric-button"
                  type="button"
                  onClick={(event) => {
                    event.stopPropagation();
                    openProfile(profile, 'checkout');
                  }}
                  aria-label={`Ver os ${profile.checkouts} checkouts de ${profile.name}`}
                >
                  {profile.checkouts.toLocaleString('pt-BR')}
                </button>
              </span>
              <span data-label="Venda">
                <button
                  className="profile-metric-button"
                  type="button"
                  onClick={(event) => {
                    event.stopPropagation();
                    openProfile(profile, 'sale');
                  }}
                  aria-label={`Ver as ${profile.sales} vendas de ${profile.name}`}
                >
                  {profile.sales.toLocaleString('pt-BR')}
                </button>
              </span>
              <ChevronRight />
            </div>
          ))}
        </div>

        {!filteredProfiles.length && (
          <div className="profiles-empty">
            <Link2 />
            <strong>
              {profiles.length
                ? 'Nenhuma página encontrada'
                : 'Nenhuma página cadastrada'}
            </strong>
            <span>
              {profiles.length
                ? 'Altere a busca ou os filtros.'
                : 'Crie a primeira página para começar o rastreamento.'}
            </span>
          </div>
        )}
      </div>

      {mounted &&
        archivedOpen &&
        createPortal(
          <div
            className="modal-backdrop"
            role="presentation"
            onMouseDown={(event) => {
              if (event.target === event.currentTarget) setArchivedOpen(false);
            }}
          >
            <dialog
              open
              className="modal-card product-library-modal archived-pages-modal"
              aria-labelledby="archived-pages-title"
            >
              <div className="modal-heading">
                <div>
                  <span className="section-kicker">Páginas</span>
                  <h2 id="archived-pages-title">Arquivadas</h2>
                </div>
                <button
                  type="button"
                  aria-label="Fechar arquivadas"
                  onClick={() => setArchivedOpen(false)}
                >
                  <X />
                </button>
              </div>
              <div className="profile-form">
                <label>
                  <span>Buscar arquivada</span>
                  <input
                    type="search"
                    value={archiveSearch}
                    onChange={(event) => setArchiveSearch(event.target.value)}
                    placeholder="Nome da página ou perfil"
                  />
                </label>
                <div className="archived-pages-list">
                  {profiles
                    .filter(
                      (profile) =>
                        !profile.active &&
                        `${profile.name} ${profile.facebookProfile}`
                          .toLocaleLowerCase('pt-BR')
                          .includes(
                            archiveSearch.trim().toLocaleLowerCase('pt-BR'),
                          ),
                    )
                    .map((profile) => (
                      <div key={profile.id} className="archived-page-row">
                        <span className="archived-page-icon">
                          <Archive />
                        </span>
                        <span className="archived-page-info">
                          <strong>{profile.name}</strong>
                          <small>
                            {profile.facebookProfile} · {profile.offerName}
                          </small>
                        </span>
                        <button
                          className="archived-page-restore"
                          type="button"
                          onClick={() => setActive(profile, true)}
                          aria-label={`Desarquivar ${profile.name}`}
                        >
                          <RotateCcw />
                          <span>Desarquivar</span>
                        </button>
                      </div>
                    ))}
                  {!profiles.some(
                    (profile) =>
                      !profile.active &&
                      `${profile.name} ${profile.facebookProfile}`
                        .toLocaleLowerCase('pt-BR')
                        .includes(
                          archiveSearch.trim().toLocaleLowerCase('pt-BR'),
                        ),
                  ) && <p>Nenhuma página arquivada encontrada.</p>}
                </div>
              </div>
            </dialog>
          </div>,
          document.body,
        )}

      {mounted &&
        selected &&
        createPortal(
          <ProfileDetailModal
            profile={selected}
            initialAccessFilter={selectedAccessFilter}
            period={period}
            periodLabel={periodLabel}
            from={from}
            to={to}
            usdBrlRate={usdBrlRate}
            copied={copied}
            close={() => setSelected(null)}
            copyEntry={() =>
              copy(publicEntry(selected), `entry-${selected.id}`)
            }
            openEdit={() => openEdit(selected)}
            openIntegration={() => setIntegrating(selected)}
            toggleActive={() => setActive(selected, !selected.active)}
          />,
          document.body,
        )}

      {mounted &&
        editing !== undefined &&
        createPortal(
          <div
            className="modal-backdrop"
            role="presentation"
            onMouseDown={(event) => {
              if (event.target === event.currentTarget) closeForm();
            }}
          >
            <dialog open className="modal-card form-modal">
              <div className="modal-heading">
                <div>
                  <span className="section-kicker">Configuração</span>
                  <h2>{editing ? 'Editar página' : 'Nova página'}</h2>
                </div>
                <button type="button" onClick={closeForm} aria-label="Fechar">
                  <X />
                </button>
              </div>
              <form className="profile-form" onSubmit={submit}>
                <div className="form-grid profile-identity-grid">
                  <label>
                    <span>Nicho</span>
                    <select
                      required
                      value={form.niche}
                      onChange={(event) =>
                        setField('niche', event.target.value as 'ED' | 'WL')
                      }
                    >
                      <option value="ED">ED</option>
                      <option value="WL">WL</option>
                    </select>
                    <small>ED aparece em azul e WL em rosa.</small>
                  </label>
                  <label>
                    <span>Nome da página</span>
                    <input
                      required
                      value={form.name}
                      onChange={(event) => setField('name', event.target.value)}
                      placeholder="Ex.: Laura Bennett"
                    />
                  </label>
                  <label>
                    <span className="field-label">
                      SubID
                      <span
                        className="field-help"
                        tabIndex={0}
                        role="img"
                        aria-label="O SubID identifica esta página nos links, checkouts e vendas."
                        data-tooltip={`Será enviado como subid=${form.subid || 'nome-da-pagina'}.`}
                      >
                        ?
                      </span>
                    </span>
                    <input
                      required
                      value={form.subid}
                      onChange={(event) =>
                        setField('subid', normalizeSlug(event.target.value, ''))
                      }
                      placeholder="tiktok-sono-01"
                    />
                  </label>
                </div>
                <label>
                  <span>Perfil do Facebook (grupo)</span>
                  <input
                    list="facebook-profile-groups"
                    required
                    value={form.facebookProfile}
                    onChange={(event) =>
                      setField('facebookProfile', event.target.value)
                    }
                    placeholder="Ex.: Thally Cardoso"
                  />
                  <datalist id="facebook-profile-groups">
                    {facebookProfiles.map((name) => (
                      <option value={name} key={name} />
                    ))}
                  </datalist>
                  <small>
                    Escolha um grupo existente ou digite um nome novo. Assim
                    você pode organizar várias páginas no mesmo perfil do
                    Facebook.
                  </small>
                </label>
                <div className="tag-field">
                  <span>Tags</span>
                  {!!selectedTags.length && (
                    <div className="tag-editor-selected">
                      {selectedTags.map((tag) => (
                        <button
                          type="button"
                          key={tag}
                          onClick={() => removeTag(tag)}
                          aria-label={`Remover tag ${tag}`}
                        >
                          {tag} <X />
                        </button>
                      ))}
                    </div>
                  )}
                  <div className="tag-editor-input">
                    <input
                      value={tagDraft}
                      onChange={(event) => setTagDraft(event.target.value)}
                      onKeyDown={(event) => {
                        if (event.key === 'Enter' || event.key === ',') {
                          event.preventDefault();
                          addTags();
                        }
                      }}
                      placeholder="Digite uma tag"
                    />
                    <button type="button" onClick={() => addTags()}>
                      <Plus /> Adicionar
                    </button>
                  </div>
                  {!!reusableTags.filter((tag) => !selectedTags.includes(tag))
                    .length && (
                    <div className="tag-editor-suggestions">
                      <small>Usar novamente:</small>
                      {reusableTags
                        .filter((tag) => !selectedTags.includes(tag))
                        .map((tag) => (
                          <button
                            type="button"
                            key={tag}
                            onClick={() => addTags(tag)}
                          >
                            + {tag}
                          </button>
                        ))}
                    </div>
                  )}
                  <small>
                    Adicione quantas precisar. Clique no × para remover uma tag.
                  </small>
                </div>
                <label>
                  <span>Domínio público do link</span>
                  <select
                    value={form.linkDomainId}
                    onChange={(event) =>
                      setField('linkDomainId', event.target.value)
                    }
                  >
                    <option value="">clickatlas.com.br (provisório)</option>
                    {linkDomains.map((domain) => (
                      <option value={domain.id} key={domain.id}>
                        {domain.hostname}
                      </option>
                    ))}
                  </select>
                  <small>
                    O link enviado ao visitante será{' '}
                    <code>
                      https://
                      {linkDomains.find((item) => item.id === form.linkDomainId)
                        ?.hostname || 'clickatlas.com.br'}
                      /?subid={form.subid || 'subid-da-pagina'}
                    </code>
                    . Cadastre outros domínios no botão <b>Domínios</b> do topo.
                  </small>
                </label>
                <fieldset className="destination-field">
                  <legend>Tipo da página</legend>
                  <div className="destination-options">
                    <label
                      className={
                        form.flowType === 'bridge' ? 'selected' : undefined
                      }
                    >
                      <input
                        type="radio"
                        name="flowType"
                        value="bridge"
                        checked={form.flowType === 'bridge'}
                        onChange={() => setFlowType('bridge')}
                      />
                      <span>
                        <strong>Bridge Page + link da VSL</strong>
                        <small>
                          Abre a Bridge e rastreia o clique que leva para a VSL.
                        </small>
                      </span>
                    </label>
                    <label
                      className={
                        form.flowType === 'redirect' ? 'selected' : undefined
                      }
                    >
                      <input
                        type="radio"
                        name="flowType"
                        value="redirect"
                        checked={form.flowType === 'redirect'}
                        onChange={() => setFlowType('redirect')}
                      />
                      <span>
                        <strong>Redirect</strong>
                        <small>
                          Registra Visitante + VSL e redireciona imediatamente.
                        </small>
                      </span>
                    </label>
                    <label
                      className={
                        form.flowType === 'vturb' ? 'selected' : undefined
                      }
                    >
                      <input
                        type="radio"
                        name="flowType"
                        value="vturb"
                        checked={form.flowType === 'vturb'}
                        onChange={() => setFlowType('vturb')}
                      />
                      <span>
                        <strong>VTurb</strong>
                        <small>
                          Mantém o fluxo Bridge → VSL própria → checkout.
                        </small>
                      </span>
                    </label>
                  </div>
                </fieldset>
                {form.flowType !== 'redirect' && (
                  <>
                    {automaticBridge && (
                      <label>
                        <span>
                          <input
                            type="checkbox"
                            checked={customBridge}
                            onChange={(event) => {
                              setCustomBridge(event.target.checked);
                              setField(
                                'bridgeUrl',
                                event.target.checked ? automaticBridge : '',
                              );
                            }}
                          />{' '}
                          Usar outro endereço para a Bridge Page
                        </span>
                        {!customBridge && (
                          <small>A Bridge Page usará {automaticBridge}</small>
                        )}
                      </label>
                    )}
                    {(!automaticBridge || customBridge) && (
                      <label>
                        <span>URL da Bridge Page</span>
                        <input
                          type="url"
                          required
                          value={form.bridgeUrl}
                          onChange={(event) =>
                            setField('bridgeUrl', event.target.value)
                          }
                          placeholder="https://seusite.com/bridge"
                        />
                      </label>
                    )}
                  </>
                )}
                {form.flowType === 'vturb' && (
                  <label>
                    <span>URL da VSL no VTurb</span>
                    <input
                      type="url"
                      required
                      value={form.vslUrl}
                      onChange={(event) =>
                        setField('vslUrl', event.target.value)
                      }
                      placeholder="https://seusite.com/vsl"
                    />
                    <small>
                      Esta página abrirá quando o visitante clicar no botão da
                      Bridge Page.
                    </small>
                  </label>
                )}
                <fieldset className="producer-links-fieldset">
                  <div className="producer-links-heading">
                    <div>
                      <strong>
                        {form.flowType === 'redirect'
                          ? 'Destinos do Redirect / teste A/B'
                          : 'Links do produto / teste A/B'}
                      </strong>
                      <small>
                        Cadastre um ou mais destinos. O ClickAtlas distribui os
                        acessos conforme as porcentagens e acrescenta{' '}
                        <code>subid</code> e <code>subid2</code>.
                      </small>
                    </div>
                    <div className="producer-links-actions">
                      <button
                        className="secondary-button product-library-button"
                        type="button"
                        onClick={() => openProductLibrary()}
                      >
                        <Package /> Produtos salvos
                      </button>
                      <button
                        className="secondary-button add-producer-link"
                        type="button"
                        onClick={addProducerLink}
                        disabled={form.producerLinks.length >= 10}
                      >
                        <Plus /> Adicionar link
                      </button>
                    </div>
                  </div>
                  <datalist id="saved-product-names">
                    {savedProducts.map((product) => (
                      <option value={product.name} key={product.id} />
                    ))}
                  </datalist>
                  <div className="producer-links-list">
                    {form.producerLinks.map((link, index) => (
                      <div className="producer-link-row" key={index}>
                        <b className="producer-variant-label">
                          Grupo {String.fromCharCode(65 + index)}
                        </b>
                        <label>
                          <span>Nome do produto</span>
                          <input
                            list="saved-product-names"
                            required={form.flowType !== 'vturb' || form.producerLinks.some(item => item.url.trim())}
                            value={link.productName}
                            onChange={(event) =>
                              updateProducerProduct(index, event.target.value)
                            }
                            placeholder="Nome do produto"
                          />
                          <small>
                            Escolha um produto salvo para preencher o link.
                          </small>
                        </label>
                        <label>
                          <span>Link</span>
                          <input
                            type="url"
                            required={form.flowType !== 'vturb' || form.producerLinks.some(item => item.url.trim())}
                            value={link.url}
                            onChange={(event) =>
                              updateProducerLink(
                                index,
                                'url',
                                event.target.value,
                              )
                            }
                            placeholder="https://destino.com/..."
                          />
                        </label>
                        <label className="producer-weight-field">
                          <span>Porcentagem</span>
                          <span className="producer-weight-input">
                            <input
                              type="number"
                              min="0.01"
                              max="100"
                              step="0.01"
                              required
                              value={link.weight}
                              onChange={(event) =>
                                updateProducerLink(
                                  index,
                                  'weight',
                                  Number(event.target.value),
                                )
                              }
                            />
                            <i>%</i>
                          </span>
                        </label>
                        {form.producerLinks.length > 1 && (
                          <button
                            className="remove-producer-link"
                            type="button"
                            onClick={() => removeProducerLink(index)}
                            aria-label={`Remover grupo ${String.fromCharCode(65 + index)}`}
                          >
                            <Trash2 />
                          </button>
                        )}
                      </div>
                    ))}
                  </div>
                  <div
                    className={`producer-weight-total${
                      Math.abs(
                        form.producerLinks.reduce(
                          (sum, link) => sum + Number(link.weight || 0),
                          0,
                        ) - 100,
                      ) < 0.01
                        ? ' valid'
                        : ' invalid'
                    }`}
                  >
                    Total:{' '}
                    <b>
                      {form.producerLinks
                        .reduce(
                          (sum, link) => sum + Number(link.weight || 0),
                          0,
                        )
                        .toLocaleString('pt-BR', {
                          maximumFractionDigits: 2,
                        })}
                      %
                    </b>
                  </div>
                </fieldset>
                <fieldset className="geo-redirect-field">
                  <label className="geo-redirect-toggle">
                    <input
                      type="checkbox"
                      checked={form.geoRedirectEnabled}
                      onChange={(event) =>
                        setField('geoRedirectEnabled', event.target.checked)
                      }
                    />
                    <span>
                      <strong>Redirecionar visitantes fora do Tier 1</strong>
                      <small>
                        Opcional e individual desta página. Tier 1: Estados
                        Unidos, Austrália, Canadá, Nova Zelândia, Irlanda e
                        Reino Unido.
                      </small>
                    </span>
                  </label>
                  {form.geoRedirectEnabled && (
                    <label>
                      <span>Destino para outros países</span>
                      <input
                        type="url"
                        required
                        value={form.worldwideUrl}
                        onChange={(event) =>
                          setField('worldwideUrl', event.target.value)
                        }
                        placeholder="https://oferta-que-entrega-mundialmente.com/..."
                      />
                      <small>
                        País não identificado continua no destino principal. O
                        ClickAtlas acrescenta <code>subid</code> e{' '}
                        <code>subid2</code> nos dois destinos.
                      </small>
                    </label>
                  )}
                </fieldset>
                {error && <p className="form-error">{error}</p>}
                {saveMessage && <p className="form-success">{saveMessage}</p>}
                <div className="modal-actions">
                  <button
                    type="button"
                    className="secondary-button save-default-button"
                    onClick={saveAsDefault}
                  >
                    {defaultSaved ? <Check /> : <RotateCcw />}
                    {defaultSaved
                      ? 'Configuração padrão salva'
                      : 'Salvar configuração como padrão'}
                  </button>
                  <button
                    type="button"
                    className="secondary-button"
                    onClick={closeForm}
                  >
                    Cancelar
                  </button>
                  <button
                    type="submit"
                    className="primary-button"
                    disabled={saving}
                  >
                    {saving ? 'Salvando…' : 'Salvar página'}
                  </button>
                </div>
              </form>
            </dialog>
          </div>,
          document.body,
        )}

      {mounted &&
        productLibraryOpen &&
        createPortal(
          <div
            className="modal-backdrop product-library-backdrop"
            role="presentation"
            onMouseDown={(event) => {
              if (event.target === event.currentTarget) {
                setProductLibraryOpen(false);
              }
            }}
          >
            <dialog open className="modal-card product-library-modal">
              <div className="modal-heading">
                <div>
                  <span className="section-kicker">Biblioteca</span>
                  <h2>Produtos salvos</h2>
                </div>
                <button
                  type="button"
                  onClick={() => setProductLibraryOpen(false)}
                  aria-label="Fechar produtos salvos"
                >
                  <X />
                </button>
              </div>
              <form className="profile-form" onSubmit={submitCatalogProduct}>
                <p className="product-library-note">
                  Salve o produto uma vez. Nos destinos, basta escolher o nome
                  para o link de afiliado aparecer automaticamente.
                </p>
                <div className="form-grid two-columns">
                  <label>
                    <span>Nome do produto</span>
                    <input
                      required
                      value={catalogProductName}
                      onChange={(event) =>
                        setCatalogProductName(event.target.value)
                      }
                      placeholder="Ex.: SodaPeak"
                    />
                  </label>
                  <label>
                    <span>Link de afiliado</span>
                    <input
                      type="url"
                      required
                      value={catalogProductUrl}
                      onChange={(event) =>
                        setCatalogProductUrl(event.target.value)
                      }
                      placeholder="https://..."
                    />
                  </label>
                </div>
                {catalogError && <p className="form-error">{catalogError}</p>}
                {catalogMessage && (
                  <p className="form-success">{catalogMessage}</p>
                )}
                <div className="product-library-list">
                  {savedProducts.map((product) => (
                    <button
                      type="button"
                      key={product.id}
                      onClick={() => openProductLibrary(product)}
                    >
                      <Package />
                      <span>
                        <strong>{product.name}</strong>
                        <small>{product.affiliateUrl}</small>
                      </span>
                      <Pencil />
                    </button>
                  ))}
                  {!savedProducts.length && <p>Nenhum produto salvo ainda.</p>}
                </div>
                <div className="modal-actions">
                  <button
                    type="button"
                    className="secondary-button"
                    onClick={() => {
                      setCatalogProductName('');
                      setCatalogProductUrl('');
                      setCatalogError('');
                      setCatalogMessage('');
                    }}
                  >
                    Novo produto
                  </button>
                  <button
                    type="button"
                    className="secondary-button"
                    onClick={() => setProductLibraryOpen(false)}
                  >
                    Fechar
                  </button>
                  <button
                    type="submit"
                    className="primary-button"
                    disabled={catalogSaving}
                  >
                    {catalogSaving ? 'Salvando…' : 'Salvar produto'}
                  </button>
                </div>
              </form>
            </dialog>
          </div>,
          document.body,
        )}

      {mounted &&
        bulkProducerOpen &&
        createPortal(
          <div
            className="modal-backdrop"
            role="presentation"
            onMouseDown={(event) => {
              if (event.target === event.currentTarget) {
                setBulkProducerOpen(false);
              }
            }}
          >
            <dialog open className="modal-card bulk-producer-modal">
              <div className="modal-heading">
                <div>
                  <span className="section-kicker">Alteração em massa</span>
                  <h2>Atualizar produto em massa</h2>
                </div>
                <button
                  type="button"
                  onClick={() => setBulkProducerOpen(false)}
                  aria-label="Fechar"
                >
                  <X />
                </button>
              </div>
              <form className="profile-form" onSubmit={submitBulkProducer}>
                <p className="bulk-producer-note">
                  O novo link será aplicado em <b>{producerProfiles.length}</b>{' '}
                  página(s) classificadas como <b>Página do produtor</b>.
                  Páginas com VSL própria não serão alteradas.
                </p>
                <label>
                  <span>Novo nome do produto</span>
                  <input
                    required
                    value={bulkOfferName}
                    onChange={(event) => setBulkOfferName(event.target.value)}
                    placeholder="Nome do produto"
                  />
                </label>
                <label>
                  <span>Novo link de afiliado do produto</span>
                  <input
                    type="url"
                    required
                    value={bulkAffiliateUrl}
                    onChange={(event) =>
                      setBulkAffiliateUrl(event.target.value)
                    }
                    placeholder="https://sua-plataforma.com/..."
                  />
                </label>
                {bulkError && <p className="form-error">{bulkError}</p>}
                <div className="modal-actions">
                  <button
                    type="button"
                    className="secondary-button"
                    onClick={() => setBulkProducerOpen(false)}
                  >
                    Cancelar
                  </button>
                  <button
                    type="submit"
                    className="primary-button"
                    disabled={bulkSaving}
                  >
                    {bulkSaving ? 'Atualizando…' : 'Atualizar todas'}
                  </button>
                </div>
              </form>
            </dialog>
          </div>,
          document.body,
        )}

      {mounted &&
        integrating &&
        createPortal(
          <IntegrationModal
            profile={integrating}
            copied={copied}
            copy={copy}
            publicOrigin={publicOrigin(integrating)}
            close={() => setIntegrating(null)}
          />,
          document.body,
        )}
    </section>
  );
}

function SortHeader({
  active,
  direction,
  label,
  onClick,
}: {
  active: boolean;
  direction: SortDirection;
  label: string;
  onClick: () => void;
}) {
  return (
    <button
      className={`profile-sort-header${active ? ' active' : ''}`}
      type="button"
      onClick={onClick}
      aria-label={`Ordenar por ${label}`}
    >
      {label}
      <span aria-hidden="true">
        {active && direction === 'asc' ? '↑' : '↓'}
      </span>
    </button>
  );
}

function ProfileDetailModal({
  profile: initialProfile,
  initialAccessFilter,
  period: initialPeriod,
  periodLabel,
  from: initialFrom,
  to: initialTo,
  usdBrlRate,
  copied,
  close,
  copyEntry,
  openEdit,
  openIntegration,
  toggleActive,
}: {
  profile: ProfileMetrics;
  initialAccessFilter: AccessFilter;
  period: PeriodKey;
  periodLabel: string;
  from: string;
  to: string;
  usdBrlRate: number;
  copied: string;
  close: () => void;
  copyEntry: () => void;
  openEdit: () => void;
  openIntegration: () => void;
  toggleActive: () => void;
}) {
  const [profile, setProfile] = useState(initialProfile);
  const [modalPeriod, setModalPeriod] = useState(initialPeriod);
  const [modalPeriodLabel, setModalPeriodLabel] = useState(periodLabel);
  const [modalFrom, setModalFrom] = useState(initialFrom);
  const [modalTo, setModalTo] = useState(initialTo);
  const [periodLoading, setPeriodLoading] = useState(false);
  const [periodError, setPeriodError] = useState('');
  const isProducer = profile.destinationType === 'producer';
  const isDirect = profile.flowType === 'redirect';
  const destinationCheckoutRate = percentage(
    profile.checkouts,
    profile.bridgeToVsl,
  );
  const saleRate = percentage(profile.sales, profile.checkouts);
  const [accessPage, setAccessPage] = useState(1);
  const [showAllAccesses, setShowAllAccesses] = useState(false);
  const [accessFilter, setAccessFilter] =
    useState<AccessFilter>(initialAccessFilter);
  const [historyAccess, setHistoryAccess] = useState<ProfileAccess | null>(
    null,
  );
  const accessesPanel = useRef<HTMLElement>(null);
  useEffect(() => {
    if (initialAccessFilter === 'all') return;
    window.requestAnimationFrame(() => {
      accessesPanel.current?.scrollIntoView({ behavior: 'smooth' });
    });
  }, [initialAccessFilter]);
  const accessesPerPage = 10;
  const filteredAccesses = profile.accesses.filter((access) => {
    if (accessFilter === 'passed') return access.bridgeToVsl;
    if (accessFilter === 'checkout') return access.checkout;
    if (accessFilter === 'sale') return access.sales > 0;
    return true;
  });
  const accessPageCount = Math.max(
    1,
    Math.ceil(filteredAccesses.length / accessesPerPage),
  );
  const visibleAccesses = showAllAccesses
    ? filteredAccesses
    : filteredAccesses.slice(
        (accessPage - 1) * accessesPerPage,
        accessPage * accessesPerPage,
      );
  const firstVisiblePage = Math.max(
    1,
    Math.min(accessPage - 2, Math.max(accessPageCount - 4, 1)),
  );
  const visiblePageNumbers = Array.from(
    { length: Math.min(accessPageCount, 5) },
    (_, index) => firstVisiblePage + index,
  );

  async function loadPeriod(nextPeriod: PeriodKey, nextFrom = '', nextTo = '') {
    setPeriodLoading(true);
    setPeriodError('');
    try {
      const params = new URLSearchParams({ period: nextPeriod });
      if (nextPeriod === 'custom') {
        params.set('from', nextFrom);
        params.set('to', nextTo);
      }
      const response = await fetch(
        `/api/profiles/${profile.id}?${params.toString()}`,
      );
      const result = (await response.json()) as {
        profile?: ProfileMetrics;
        error?: string;
      };
      if (!response.ok || !result.profile) {
        throw new Error(result.error || 'Não foi possível carregar o período.');
      }
      setProfile(result.profile);
      setModalPeriod(nextPeriod);
      setModalFrom(nextFrom);
      setModalTo(nextTo);
      setModalPeriodLabel(
        nextPeriod === 'custom'
          ? `${nextFrom.split('-').reverse().join('/')} a ${nextTo.split('-').reverse().join('/')}`
          : (profilePeriods.find(([key]) => key === nextPeriod)?.[1] ?? 'Hoje'),
      );
      setAccessPage(1);
      setShowAllAccesses(false);
    } catch (cause) {
      setPeriodError(cause instanceof Error ? cause.message : String(cause));
    } finally {
      setPeriodLoading(false);
    }
  }

  function openAccessFilter(filter: AccessFilter) {
    setAccessFilter(filter);
    setAccessPage(1);
    setShowAllAccesses(false);
    window.requestAnimationFrame(() => {
      accessesPanel.current?.scrollIntoView({ behavior: 'smooth' });
    });
  }

  return (
    <div
      className="modal-backdrop profile-detail-backdrop"
      role="presentation"
      onMouseDown={(event) => {
        if (event.target === event.currentTarget) close();
      }}
    >
      <dialog open className="modal-card profile-detail-modal">
        <div className="profile-detail-header">
          <div>
            <span className="section-kicker">Página</span>
            <h2 className="profile-detail-title">
              <i
                className={`profile-niche-badge niche-${profile.niche.toLowerCase()}`}
              >
                {profile.niche}
              </i>
              {profile.name}
            </h2>
            <p>
              Perfil: <b>{profile.facebookProfile}</b> · {profile.offerName} ·
              Período: <b>{modalPeriodLabel}</b>
            </p>
          </div>
          <div className="detail-actions">
            <button
              className="copy-entry-button"
              type="button"
              onClick={copyEntry}
            >
              {copied === `entry-${profile.id}` ? <Check /> : <Copy />}
              {copied === `entry-${profile.id}` ? 'Copiado' : 'Copiar link'}
            </button>
            <button type="button" onClick={openIntegration}>
              <Code2 /> Instalação
            </button>
            <button type="button" onClick={openEdit}>
              <Pencil /> Editar
            </button>
            <button type="button" onClick={toggleActive}>
              {profile.active ? <Trash2 /> : <RotateCcw />}
              {profile.active ? 'Arquivar' : 'Desarquivar'}
            </button>
            <button className="close-detail" type="button" onClick={close}>
              <X />
              <span className="sr-only">Fechar</span>
            </button>
          </div>
        </div>

        <div className="profile-detail-body">
          <ProfileModalPeriodFilter
            period={modalPeriod}
            from={modalFrom}
            to={modalTo}
            loading={periodLoading}
            error={periodError}
            onSelect={(nextPeriod) => loadPeriod(nextPeriod)}
            onCustom={(nextFrom, nextTo) =>
              loadPeriod('custom', nextFrom, nextTo)
            }
          />

          <section className="detail-metrics">
            <DetailMetric
              icon={<Users />}
              label="Visitantes únicos"
              value={profile.bridgeViews.toLocaleString('pt-BR')}
              detail={
                isDirect
                  ? 'entraram pelo link rastreado'
                  : 'abriram a Bridge Page'
              }
            />
            <DetailMetric
              icon={<ShoppingCart />}
              label="Checkouts"
              value={profile.checkouts.toLocaleString('pt-BR')}
              detail="aberturas confirmadas pela plataforma"
              active={accessFilter === 'checkout'}
              onClick={() => openAccessFilter('checkout')}
            />
            <DetailMetric
              icon={<WalletCards />}
              label="Vendas"
              value={profile.sales.toLocaleString('pt-BR')}
              detail={`${percent(profile.conversionRate)} dos visitantes`}
              active={accessFilter === 'sale'}
              onClick={() => openAccessFilter('sale')}
            />
            <DetailMetric
              icon={<CheckCircle2 />}
              label="Faturamento"
              value={money(profile.commission)}
              detail={
                usdBrlRate
                  ? `≈ ${money(profile.commission * usdBrlRate, 'BRL')}`
                  : 'Cotação indisponível'
              }
            />
          </section>

          <ProfileVisitorsChart
            points={profile.trafficSeries}
            period={modalPeriod}
            periodLabel={modalPeriodLabel}
          />

          <section className="detail-panel funnel-panel">
            <div className="detail-panel-heading">
              <div>
                <span className="section-kicker">Conversão</span>
                <h3>Funil da página</h3>
              </div>
              <span className="period-badge">{modalPeriodLabel}</span>
            </div>
            <div className="profile-funnel">
              <FunnelStage
                label={isDirect ? 'Entrada' : 'Bridge Page'}
                value={profile.bridgeViews}
                detail="visitantes únicos"
                tone="blue"
              />
              <FunnelConnector
                label={isDirect ? 'Redirect' : 'Passagem'}
                amount={profile.bridgeToVsl}
                denominator={profile.bridgeViews}
              />
              <FunnelStage
                label={isProducer ? 'Página do produtor' : 'VSL'}
                value={profile.bridgeToVsl}
                detail={
                  isDirect
                    ? 'redirecionados automaticamente'
                    : 'passagens pelo botão da Bridge'
                }
                tone="purple"
              />
              <FunnelConnector
                label="Chegaram ao checkout"
                amount={profile.checkouts}
                denominator={profile.bridgeToVsl}
              />
              <FunnelStage
                label="Checkout"
                value={profile.checkouts}
                detail="abertura confirmada"
                tone="orange"
              />
              <FunnelConnector
                label="Conversão"
                amount={profile.sales}
                denominator={profile.checkouts}
              />
              <FunnelStage
                label="Venda"
                value={profile.sales}
                detail="postback recebido"
                tone="green"
              />
            </div>
            <div className="funnel-summary">
              <span>
                {isDirect ? 'Entrada' : 'Bridge'} →{' '}
                {isProducer ? 'página do produtor' : 'VSL'}:{' '}
                <b>{percent(profile.passageRate)}</b> passagem ·{' '}
                <b>{percent(profile.escapeRate)}</b> fuga
              </span>
              <span>
                {isProducer
                  ? 'Página do produtor → checkout'
                  : 'VSL → checkout'}
                : <b>{percent(destinationCheckoutRate)}</b> chegaram ao checkout
                · <b>{percent(100 - destinationCheckoutRate)}</b> fuga
              </span>
              <span>
                Checkout → venda: <b>{percent(saleRate)}</b> conversão ·{' '}
                <b>{percent(100 - saleRate)}</b> sem compra
              </span>
            </div>
          </section>

          <section className="detail-panel geography-panel">
            <div className="detail-panel-heading">
              <div>
                <span className="section-kicker">Geografia</span>
                <h3>Países dos visitantes</h3>
              </div>
              <Globe2 />
            </div>
            {profile.countries.length ? (
              <div className="profile-country-grid">
                {profile.countries.map((country) => {
                  const share = percentage(
                    country.visitors,
                    profile.bridgeViews,
                  );
                  return (
                    <div className="profile-country" key={country.country}>
                      <span>{countryFlag(country.country)}</span>
                      <div>
                        <strong>{countryName(country.country)}</strong>
                        <i>
                          <b style={{ width: `${Math.max(3, share)}%` }} />
                        </i>
                      </div>
                      <em>{country.visitors.toLocaleString('pt-BR')}</em>
                      <small>{percent(share)}</small>
                    </div>
                  );
                })}
              </div>
            ) : (
              <div className="detail-empty">
                Os países aparecerão quando chegarem visitantes.
              </div>
            )}
          </section>

          <section className="detail-panel accesses-panel" ref={accessesPanel}>
            <div className="detail-panel-heading">
              <div>
                <span className="section-kicker">Jornada individual</span>
                <h3>Acessos</h3>
              </div>
              <div className="access-heading-tools">
                <div className="access-filters" aria-label="Filtrar acessos">
                  <button
                    className={accessFilter === 'all' ? 'active' : undefined}
                    type="button"
                    onClick={() => openAccessFilter('all')}
                  >
                    Todos
                  </button>
                  <button
                    className={accessFilter === 'passed' ? 'active' : undefined}
                    type="button"
                    onClick={() => openAccessFilter('passed')}
                  >
                    {isProducer ? 'Passou ao produtor' : 'Passou para VSL'}
                  </button>
                  <button
                    className={
                      accessFilter === 'checkout' ? 'active' : undefined
                    }
                    type="button"
                    onClick={() => openAccessFilter('checkout')}
                  >
                    Checkout
                  </button>
                  <button
                    className={accessFilter === 'sale' ? 'active' : undefined}
                    type="button"
                    onClick={() => openAccessFilter('sale')}
                  >
                    Venda
                  </button>
                </div>
                <span className="access-count">
                  {filteredAccesses.length.toLocaleString('pt-BR')} de{' '}
                  {profile.accesses.length.toLocaleString('pt-BR')}
                </span>
              </div>
            </div>
            <div className="access-table-wrap">
              <table className="access-table">
                <thead>
                  <tr>
                    <th>Visitante/ID</th>
                    <th>Acessos</th>
                    <th>Conexão</th>
                    <th>País</th>
                    <th>Primeira visita</th>
                    <th>Última visita</th>
                    <th>Entrada</th>
                    <th>Passou para VSL</th>
                    <th>Checkout</th>
                    <th>Última etapa</th>
                  </tr>
                </thead>
                <tbody>
                  {visibleAccesses.map((access) => (
                    <AccessRow
                      access={access}
                      key={access.visitorId}
                      onOpenHistory={() => setHistoryAccess(access)}
                    />
                  ))}
                </tbody>
              </table>
              {!filteredAccesses.length && (
                <div className="detail-empty">
                  Nenhum acesso encontrado neste filtro.
                </div>
              )}
            </div>
            {!!filteredAccesses.length && (
              <div className="access-pagination">
                <div className="access-page-buttons">
                  {!showAllAccesses && firstVisiblePage > 1 && (
                    <>
                      <button
                        type="button"
                        onClick={() => setAccessPage(1)}
                        aria-label="Ir para a página 1"
                      >
                        1
                      </button>
                      <span className="access-page-ellipsis">…</span>
                    </>
                  )}
                  {!showAllAccesses &&
                    visiblePageNumbers.map((page) => (
                      <button
                        className={page === accessPage ? 'active' : undefined}
                        type="button"
                        key={page}
                        onClick={() => setAccessPage(page)}
                        aria-label={`Ir para a página ${page}`}
                      >
                        {page}
                      </button>
                    ))}
                  {!showAllAccesses &&
                    firstVisiblePage + visiblePageNumbers.length - 1 <
                      accessPageCount && (
                      <>
                        <span className="access-page-ellipsis">…</span>
                        <button
                          type="button"
                          onClick={() => setAccessPage(accessPageCount)}
                          aria-label={`Ir para a página ${accessPageCount}`}
                        >
                          {accessPageCount}
                        </button>
                      </>
                    )}
                </div>
                <button
                  className="access-show-all"
                  type="button"
                  onClick={() => {
                    setShowAllAccesses((current) => !current);
                    setAccessPage(1);
                  }}
                >
                  {showAllAccesses ? 'Mostrar 10 por página' : 'Ver tudo'}
                </button>
              </div>
            )}
          </section>
        </div>
      </dialog>
      {historyAccess && (
        <AccessHistoryModal
          access={historyAccess}
          close={() => setHistoryAccess(null)}
        />
      )}
    </div>
  );
}

function ProfileModalPeriodFilter({
  period,
  from,
  to,
  loading,
  error,
  onSelect,
  onCustom,
}: {
  period: PeriodKey;
  from: string;
  to: string;
  loading: boolean;
  error: string;
  onSelect: (period: PeriodKey) => void;
  onCustom: (from: string, to: string) => void;
}) {
  return (
    <section className="profile-modal-period" aria-label="Período do modal">
      <div>
        <span className="section-kicker">Período dos dados</span>
        <p>Altera somente esta página, sem mudar a dashboard.</p>
      </div>
      <nav className="period-tabs profile-period-tabs" aria-label="Período">
        {profilePeriods.map(([key, label]) => (
          <button
            className={period === key ? 'active' : undefined}
            type="button"
            disabled={loading}
            onClick={() => onSelect(key)}
            key={key}
          >
            {label}
          </button>
        ))}
        <details className="custom-period" open={period === 'custom'}>
          <summary className={period === 'custom' ? 'active' : undefined}>
            Personalizado
          </summary>
          <form
            className="custom-period-form"
            onSubmit={(event) => {
              event.preventDefault();
              const fields = new FormData(event.currentTarget);
              onCustom(String(fields.get('from')), String(fields.get('to')));
            }}
          >
            <label>
              <span>De</span>
              <input type="date" name="from" defaultValue={from} required />
            </label>
            <label>
              <span>Até</span>
              <input type="date" name="to" defaultValue={to} required />
            </label>
            <button type="submit" disabled={loading}>
              {loading ? 'Atualizando…' : 'Aplicar período'}
            </button>
          </form>
        </details>
      </nav>
      {loading && (
        <span className="profile-period-status" aria-live="polite">
          Atualizando dados…
        </span>
      )}
      {error && (
        <span className="profile-period-error" role="alert">
          {error}
        </span>
      )}
    </section>
  );
}

function ProfileVisitorsChart({
  points,
  period,
  periodLabel,
}: {
  points: ProfileMetrics['trafficSeries'];
  period: PeriodKey;
  periodLabel: string;
}) {
  const maximum = Math.max(1, ...points.map((point) => point.visitors));
  const tickEvery = Math.max(1, Math.ceil(points.length / 10));
  const hourly = period === 'today' || period === 'yesterday';

  return (
    <section className="detail-panel profile-traffic-panel">
      <div className="detail-panel-heading">
        <div>
          <span className="section-kicker">Audiência</span>
          <h3>{hourly ? 'Visitantes por hora' : 'Visitantes por dia'}</h3>
        </div>
        <span className="period-badge">{periodLabel}</span>
      </div>
      <div className="profile-traffic-chart">
        <div
          className="traffic-bars"
          aria-label={`Visitantes de ${periodLabel.toLowerCase()}`}
        >
          {points.map((point, index) => (
            <div
              className="traffic-bar-column"
              key={point.key}
              title={`${point.label}: ${point.visitors.toLocaleString('pt-BR')} visitante(s)`}
            >
              <span>{point.visitors || ''}</span>
              <i
                className={point.visitors ? '' : 'empty'}
                style={{
                  height: `${Math.max(3, (point.visitors / maximum) * 100)}%`,
                }}
              />
              <small>
                {index % tickEvery === 0 || index === points.length - 1
                  ? point.label
                  : ''}
              </small>
            </div>
          ))}
        </div>
      </div>
    </section>
  );
}

function DetailMetric({
  icon,
  label,
  value,
  detail,
  active = false,
  onClick,
}: {
  icon: React.ReactNode;
  label: string;
  value: string;
  detail: string;
  active?: boolean;
  onClick?: () => void;
}) {
  return (
    <article
      className={`${onClick ? 'clickable' : ''}${active ? ' active' : ''}`}
      role={onClick ? 'button' : undefined}
      tabIndex={onClick ? 0 : undefined}
      onClick={onClick}
      onKeyDown={(event) => {
        if (onClick && (event.key === 'Enter' || event.key === ' ')) {
          event.preventDefault();
          onClick();
        }
      }}
    >
      <div>
        <span>{icon}</span>
        <small>{label}</small>
      </div>
      <strong>{value}</strong>
      <p>{detail}</p>
    </article>
  );
}

function FunnelStage({
  label,
  value,
  detail,
  tone,
}: {
  label: string;
  value: number;
  detail: string;
  tone: string;
}) {
  return (
    <div className={`profile-funnel-stage ${tone}`}>
      <span>{label}</span>
      <strong>{value.toLocaleString('pt-BR')}</strong>
      <small>{detail}</small>
    </div>
  );
}

function FunnelConnector({
  label,
  amount,
  denominator,
}: {
  label: string;
  amount: number;
  denominator: number;
}) {
  const rate = percentage(amount, denominator);
  const escaped = Math.max(denominator - amount, 0);
  return (
    <div className="profile-funnel-connector">
      <span>
        <ArrowRight />
      </span>
      <strong>
        {label}: {percent(rate)}
      </strong>
      <small>
        {amount.toLocaleString('pt-BR')} passaram ·{' '}
        {escaped.toLocaleString('pt-BR')} fuga
      </small>
    </div>
  );
}

function AccessRow({
  access,
  onOpenHistory,
}: {
  access: ProfileAccess;
  onOpenHistory: () => void;
}) {
  const lastStage = accessLastStage(access);

  return (
    <tr>
      <td>
        <code title={access.visitorId}>{access.visitorId}</code>
      </td>
      <td>
        <button
          className="access-history-trigger"
          type="button"
          onClick={onOpenHistory}
          aria-label={`Ver histórico de ${access.accessCount} acessos do visitante ${access.visitorId}`}
        >
          {access.accessCount.toLocaleString('pt-BR')}
        </button>
      </td>
      <td>
        <ConnectionBadge type={access.connectionType} />
      </td>
      <td>
        <span className="access-country">
          {countryFlag(access.country)} {countryName(access.country)}
        </span>
      </td>
      <td>{formatTime(access.firstSeenAt)}</td>
      <td>{formatTime(access.lastSeenAt)}</td>
      <td>
        <StageMark active={access.bridgeView} />
      </td>
      <td>
        <StageMark active={access.bridgeToVsl} />
      </td>
      <td>
        <StageMark active={access.checkout} />
      </td>
      <td>
        <span
          className={`last-stage stage-${lastStage.toLowerCase().replaceAll(' ', '-')}`}
        >
          {lastStage}
        </span>
      </td>
    </tr>
  );
}

function accessLastStage(
  access: Pick<
    ProfileAccess,
    'sales' | 'checkout' | 'bridgeToVsl' | 'bridgeView'
  >,
) {
  if (access.sales) return 'Venda';
  if (access.checkout) return 'Checkout';
  if (access.bridgeToVsl) return 'VSL';
  return access.bridgeView ? 'Entrada' : 'Não identificado';
}

function connectionLabel(type: AccessConnectionType) {
  if (type === 'normal') return 'Usuário normal';
  if (type === 'vpn_proxy') return 'VPN/Proxy';
  if (type === 'datacenter') return 'Data center';
  if (type === 'bot') return 'Bot';
  return 'Desconhecido';
}

function ConnectionBadge({ type }: { type: AccessConnectionType }) {
  return (
    <span className={`connection-badge connection-${type}`}>
      {connectionLabel(type)}
    </span>
  );
}

function AccessHistoryModal({
  access,
  close,
}: {
  access: ProfileAccess;
  close: () => void;
}) {
  return (
    <div
      className="access-history-backdrop"
      role="presentation"
      onMouseDown={(event) => {
        if (event.target === event.currentTarget) close();
      }}
    >
      <dialog open className="access-history-modal">
        <header>
          <div>
            <span className="section-kicker">Histórico dos acessos</span>
            <h3>{access.visitorId}</h3>
            <p>
              {access.accessCount.toLocaleString('pt-BR')} acesso(s) no período
              selecionado
            </p>
          </div>
          <button type="button" onClick={close} aria-label="Fechar histórico">
            <X />
          </button>
        </header>
        <div className="access-history-summary">
          <ConnectionBadge type={access.connectionType} />
          <span>
            {countryFlag(access.country)} {countryName(access.country)}
          </span>
          <span>Primeira: {formatTime(access.firstSeenAt)}</span>
          <span>Última: {formatTime(access.lastSeenAt)}</span>
        </div>
        <div className="access-history-table-wrap">
          <table className="access-history-table">
            <thead>
              <tr>
                <th>#</th>
                <th>Data e hora</th>
                <th>Conexão</th>
                <th>País</th>
                <th>Entrada</th>
                <th>Passou para VSL</th>
                <th>Checkout</th>
                <th>Última etapa</th>
              </tr>
            </thead>
            <tbody>
              {access.history.map((visit, index) => {
                const lastStage = accessLastStage(visit);
                return (
                  <tr key={visit.visitId}>
                    <td>{index + 1}</td>
                    <td>{formatTime(visit.visitedAt)}</td>
                    <td>
                      <ConnectionBadge type={visit.connectionType} />
                    </td>
                    <td>
                      {countryFlag(visit.country)} {countryName(visit.country)}
                    </td>
                    <td>
                      <StageMark active={visit.bridgeView} />
                    </td>
                    <td>
                      <StageMark active={visit.bridgeToVsl} />
                    </td>
                    <td>
                      <StageMark active={visit.checkout} />
                    </td>
                    <td>
                      <span
                        className={`last-stage stage-${lastStage.toLowerCase().replaceAll(' ', '-')}`}
                      >
                        {lastStage}
                      </span>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </dialog>
    </div>
  );
}

function StageMark({ active, label }: { active: boolean; label?: string }) {
  return (
    <span className={`stage-mark${active ? ' reached' : ''}`}>
      {active ? label || <Check /> : '—'}
    </span>
  );
}

function IntegrationModal({
  profile,
  copied,
  copy,
  publicOrigin,
  close,
}: {
  profile: ProfileMetrics;
  copied: string;
  copy: (value: string, key: string) => Promise<void>;
  publicOrigin: string;
  close: () => void;
}) {
  const origin = typeof window === 'undefined' ? '' : window.location.origin;
  const snippets = useMemo(() => {
    const items = [
      {
        key: 'entry',
        title: '1. Link de entrada da campanha',
        help:
          profile.flowType === 'redirect'
            ? 'Use este link no anúncio. O ClickAtlas registra Visitante + VSL e redireciona automaticamente, sem script de Bridge.'
            : 'Use este link no anúncio. O visitante só é contado quando a Bridge Page realmente abrir e o script carregar.',
        value: (() => {
          const url = new URL(publicOrigin);
          url.searchParams.set('subid', profile.subid);
          return url.toString();
        })(),
      },
    ];
    if (profile.flowType !== 'redirect') {
      items.push({
        key: 'bridge',
        title: '2. Script da Bridge Page',
        help: 'Cole uma vez antes de </body>. O ClickAtlas reconhece automaticamente o clique no botão ou link de saída; você não precisa alterar o botão.',
        value: `<script src="${origin}/tracker.js" data-stage="bridge" defer></script>`,
      });
    }
    items.push(
      {
        key: 'checkout',
        title: `${profile.flowType === 'redirect' ? '2' : '3'}. Pixel de checkout`,
        help: 'Cadastre este código no evento Checkout da sua plataforma. Ele registra somente a abertura real do checkout.',
        value: `<script src="${origin}/api/platform/checkout?orderId={ORDERID}&amount={COMMISSION_AMOUNT}&cy=USD&product={PRODUCT_CODENAME}&cid={SUBID}&sessionId={SUBID2}"></script>`,
      },
      {
        key: 'postback',
        title: `${profile.flowType === 'redirect' ? '3' : '4'}. Postback de venda`,
        help: 'Cole esta URL no evento Purchase. Não precisa criar nem substituir nenhum segredo.',
        value: `${origin}/api/platform/sale?orderId={ORDERID}&orderType={CONV_TYPE}&amount={COMMISSION_AMOUNT}&cy=USD&product={PRODUCT_CODENAME}&cid={SUBID}&sessionId={SUBID2}`,
      },
    );
    return items;
  }, [origin, profile.flowType, profile.subid, publicOrigin]);

  return (
    <div
      className="modal-backdrop"
      role="presentation"
      onMouseDown={(event) => {
        if (event.target === event.currentTarget) close();
      }}
    >
      <dialog open className="modal-card integration-card">
        <div className="modal-heading">
          <div>
            <span className="section-kicker">Instalação completa</span>
            <h2>{profile.name}</h2>
          </div>
          <button type="button" onClick={close} aria-label="Fechar">
            <X />
          </button>
        </div>
        <div className="snippet-list">
          {snippets.map((snippet) => (
            <article className="snippet" key={snippet.key}>
              <div>
                <strong>{snippet.title}</strong>
                <p>{snippet.help}</p>
              </div>
              <pre>
                <code>{snippet.value}</code>
              </pre>
              <button
                type="button"
                onClick={() => copy(snippet.value, snippet.key)}
              >
                {copied === snippet.key ? <Check /> : <Clipboard />}
                {copied === snippet.key ? 'Copiado' : 'Copiar'}
              </button>
            </article>
          ))}
        </div>
      </dialog>
    </div>
  );
}
