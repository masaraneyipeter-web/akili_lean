import * as F from '@akili/testing';
import type {
  AdminArticle,
  AdminUser,
  AiAgentConfig,
  AuditEntry,
  BusinessCalendar,
  CustomField,
  DispositionSet,
  DisputeState,
  EmailConfig,
  EvalRun,
  FieldChange,
  GuardrailPolicy,
  HandoverPolicy,
  KnowledgeBase,
  LanguagePolicy,
  LedgerLine,
  Lifecycle,
  OrgConfig,
  QueueConfig,
  RoleDef,
  Skill,
  SlaPolicy,
  TagDef,
  ToolDef,
  VersionMeta,
  WebChatConfig,
  WhatsAppConfig,
  Workflow,
} from '@akili/testing';
import { create } from 'zustand';
import { diffEntities, stripMeta } from './lib/diff';

export type Collections = {
  orgs: OrgConfig[];
  roles: RoleDef[];
  skills: Skill[];
  calendars: BusinessCalendar[];
  slaPolicies: SlaPolicy[];
  queues: QueueConfig[];
  lifecycles: Lifecycle[];
  dispositionSets: DispositionSet[];
  customFields: CustomField[];
  webChat: WebChatConfig[];
  whatsapp: WhatsAppConfig[];
  email: EmailConfig[];
  aiAgents: AiAgentConfig[];
  tools: ToolDef[];
  handover: HandoverPolicy[];
  guardrails: GuardrailPolicy[];
  languages: LanguagePolicy[];
  articles: AdminArticle[];
  workflows: Workflow[];
};
export type Kind = keyof Collections;
export type EntityOf<K extends Kind> = Collections[K][number];
type Versionable = { id: string; name: string; meta: VersionMeta };

export const kindLabel: Record<Kind, string> = {
  orgs: 'Organisation',
  roles: 'Role',
  skills: 'Skill',
  calendars: 'Business hours',
  slaPolicies: 'SLA policy',
  queues: 'Queue',
  lifecycles: 'Lifecycle',
  dispositionSets: 'Dispositions',
  customFields: 'Custom field',
  webChat: 'Web chat',
  whatsapp: 'WhatsApp',
  email: 'Email channel',
  aiAgents: 'AI agent',
  tools: 'Tool',
  handover: 'Handover policy',
  guardrails: 'Guardrail policy',
  languages: 'Languages',
  articles: 'Article',
  workflows: 'Workflow',
};

const ME = F.adminMe.name;
const hex = (n: number) => Array.from({ length: n }, () => Math.floor(Math.random() * 16).toString(16)).join('');
export const newTraceId = () => hex(32);
const key = (k: Kind, id: string) => `${k}:${id}`;

/** The platform's month summary for the Resolution Ledger (live mode only). */
export interface LedgerSummary {
  month: string;
  priceBook: string;
  currency: string;
  verified: number;
  contained: number;
  assisted: number;
  finalisedUsd: number;
  provisionalUsd: number;
  suspendedUsd: number;
  freeAllowance: number;
  freeAllowanceUsed: number;
  ourCostUsd: number;
  challenged: number;
  vetoesUsed: number;
  vetoesAllowed: number;
}

/** The link from the latest invitation, shown so the admin can pass it on (live mode only). */
export interface InviteLink {
  name: string;
  email: string;
  url: string;
  emailed: boolean;
}

interface AdminState extends Collections {
  orgScope: string;
  users: AdminUser[];
  tags: TagDef[];
  audit: AuditEntry[];
  evalRuns: EvalRun[];
  knowledgeBases: KnowledgeBase[];
  disputes: Record<string, DisputeState>;
  /** JSON of the live version of each entity, used for diffs and discard. */
  published: Record<string, string>;
  paletteOpen: boolean;
  /** Live mode: the ledger lines and month summary from the platform; null in the demo. */
  ledger: LedgerLine[] | null;
  ledgerSummary: LedgerSummary | null;
  lastInvite: InviteLink | null;

  setOrgScope: (s: string) => void;
  setPaletteOpen: (o: boolean) => void;
  baseline: <K extends Kind>(kind: K, id: string) => Omit<EntityOf<K>, 'meta'> | undefined;
  saveDraft: <K extends Kind>(kind: K, id: string, next: EntityOf<K>, note?: string) => number;
  publish: <K extends Kind>(kind: K, id: string, next?: EntityOf<K>, note?: string, action?: string) => number;
  discardDraft: (kind: Kind, id: string) => void;
  createEntity: <K extends Kind>(kind: K, entity: Omit<EntityOf<K>, 'meta'>, publishNow?: boolean) => void;
  restoreVersion: (kind: Kind, id: string, version: number) => void;
  log: (e: Omit<AuditEntry, 'id' | 'traceId' | 'hash' | 'at' | 'actor' | 'actorType'> & Partial<Pick<AuditEntry, 'actor' | 'actorType'>>) => void;

  inviteUser: (u: AdminUser) => void;
  updateUser: (id: string, patch: Partial<AdminUser>, changes: FieldChange[], action: string) => void;
  addTag: (t: TagDef) => void;
  removeTag: (name: string) => void;
  setDispute: (lineId: string, s: DisputeState, reason?: string) => void;
  /** Live mode: a fresh invitation link for someone who has not accepted yet. */
  resendInvite: (id: string) => void;
  /** Live mode: turns off someone's two-factor sign-in and signs them out everywhere. */
  resetMfa: (id: string) => void;
  setLastInvite: (l: InviteLink | null) => void;
  addEvalRun: (r: EvalRun) => void;
  updateEvalRun: (id: string, patch: Partial<EvalRun>) => void;
  updateKb: (id: string, patch: Partial<KnowledgeBase>) => void;
}

function list<K extends Kind>(s: Collections, kind: K) {
  return s[kind] as unknown as Versionable[];
}

export const useAdmin = create<AdminState>()((set, get) => {
  const replace = <K extends Kind>(kind: K, id: string, next: Versionable) =>
    set((s) => ({ [kind]: list(s, kind).map((e) => (e.id === id ? next : e)) }) as unknown as Partial<AdminState>);

  const pushAudit: AdminState['log'] = (e) => {
    const entry: AuditEntry = {
      actor: ME,
      actorType: 'user',
      ...e,
      id: `aud_${hex(6)}`,
      at: Date.now(),
      traceId: newTraceId(),
      hash: hex(12),
      ip: e.actorType && e.actorType !== 'user' ? undefined : '197.248.10.3',
    };
    set((s) => ({ audit: [entry, ...s.audit] }));
  };

  const orgOf = (e: Versionable) => (e as unknown as { organizationId?: string }).organizationId;

  return {
    orgs: F.orgConfigs,
    roles: F.roles,
    skills: F.skills,
    calendars: F.calendars,
    slaPolicies: F.slaPolicies,
    queues: F.queueConfigs,
    lifecycles: F.lifecycles,
    dispositionSets: F.dispositionSets,
    customFields: F.customFields,
    webChat: F.webChatConfigs,
    whatsapp: F.whatsappConfigs,
    email: F.emailConfigs,
    aiAgents: F.aiAgents,
    tools: F.toolDefs,
    handover: F.handoverPolicies,
    guardrails: F.guardrailPolicies,
    languages: F.languagePolicies,
    articles: F.adminArticles,
    workflows: F.workflows,

    orgScope: 'all',
    users: F.adminUsers,
    tags: F.tagDefs,
    audit: F.auditLog,
    evalRuns: F.evalRuns,
    knowledgeBases: F.knowledgeBases,
    disputes: {},
    published: {},
    paletteOpen: false,
    ledger: null,
    ledgerSummary: null,
    lastInvite: null,

    setOrgScope: (orgScope) => set({ orgScope }),
    setPaletteOpen: (paletteOpen) => set({ paletteOpen }),

    baseline: (kind, id) => {
      const snap = get().published[key(kind, id)];
      if (snap) return JSON.parse(snap);
      const cur = list(get(), kind).find((e) => e.id === id);
      return cur ? (stripMeta(cur) as never) : undefined;
    },

    saveDraft: (kind, id, next, note) => {
      const s = get();
      const cur = list(s, kind).find((e) => e.id === id);
      if (!cur) return 0;
      const snapKey = key(kind, id);
      const published = s.published[snapKey] ? s.published : { ...s.published, [snapKey]: JSON.stringify(stripMeta(cur)) };
      const base = JSON.parse(published[snapKey]);
      const changes = diffEntities(base, stripMeta(next));
      const version = cur.meta.status === 'draft' ? cur.meta.version : cur.meta.version + 1;
      const history = [
        { version, at: Date.now(), actor: ME, note: note || 'Draft saved', changes, state: 'draft' as const, snapshot: JSON.stringify(stripMeta(next)) },
        ...cur.meta.history.filter((h) => h.state !== 'draft'),
      ];
      const meta: VersionMeta = { ...cur.meta, version, status: 'draft', updatedAt: Date.now(), updatedBy: ME, history };
      set({ published });
      replace(kind, id, { ...(next as unknown as Versionable), meta });
      pushAudit({ action: 'config.draft_saved', objectType: kindLabel[kind], objectId: id, objectName: (next as unknown as Versionable).name, organizationId: orgOf(cur), version, changes });
      return version;
    },

    publish: (kind, id, next, note, action = 'config.published') => {
      const s = get();
      const cur = list(s, kind).find((e) => e.id === id);
      if (!cur) return 0;
      const ent = (next ?? cur) as unknown as Versionable;
      const snapKey = key(kind, id);
      const base = s.published[snapKey] ? JSON.parse(s.published[snapKey]) : stripMeta(cur);
      const changes = diffEntities(base, stripMeta(ent));
      const version = cur.meta.status === 'draft' ? cur.meta.version : cur.meta.version + 1;
      const snapshot = JSON.stringify(stripMeta(ent));
      const history = [
        { version, at: Date.now(), actor: ME, note: note || (changes.length ? `Updated ${changes.length} field${changes.length === 1 ? '' : 's'}` : 'Published'), changes, state: 'live' as const, snapshot },
        ...cur.meta.history.filter((h) => h.state !== 'draft').map((h) => (h.state === 'live' ? { ...h, state: 'superseded' as const } : h)),
      ];
      const meta: VersionMeta = { version, liveVersion: version, status: 'published', updatedAt: Date.now(), updatedBy: ME, history };
      set((st) => ({ published: { ...st.published, [snapKey]: snapshot } }));
      replace(kind, id, { ...ent, meta });
      pushAudit({ action, objectType: kindLabel[kind], objectId: id, objectName: ent.name, organizationId: orgOf(cur), version, changes });
      return version;
    },

    discardDraft: (kind, id) => {
      const s = get();
      const cur = list(s, kind).find((e) => e.id === id);
      if (!cur || cur.meta.status !== 'draft') return;
      const snap = s.published[key(kind, id)];
      const restored = snap ? JSON.parse(snap) : stripMeta(cur);
      const history = cur.meta.history.filter((h) => h.state !== 'draft');
      const meta: VersionMeta = { ...cur.meta, version: cur.meta.liveVersion, status: 'published', history };
      replace(kind, id, { ...restored, meta });
      pushAudit({ action: 'config.draft_discarded', objectType: kindLabel[kind], objectId: id, objectName: cur.name, organizationId: orgOf(cur), version: cur.meta.version, changes: [] });
    },

    createEntity: (kind, entity, publishNow = false) => {
      const now = Date.now();
      const e = entity as unknown as Omit<Versionable, 'meta'>;
      const meta: VersionMeta = {
        version: 1,
        liveVersion: publishNow ? 1 : 0,
        status: publishNow ? 'published' : 'draft',
        updatedAt: now,
        updatedBy: ME,
        history: [{ version: 1, at: now, actor: ME, note: 'Created', changes: [], state: publishNow ? 'live' : 'draft', snapshot: JSON.stringify(entity) }],
      };
      set((s) => ({ [kind]: [...list(s, kind), { ...e, meta }] }) as unknown as Partial<AdminState>);
      pushAudit({ action: publishNow ? 'config.created' : 'config.draft_created', objectType: kindLabel[kind], objectId: e.id, objectName: e.name, organizationId: (entity as { organizationId?: string }).organizationId, version: 1, changes: [{ field: kindLabel[kind], before: '—', after: e.name }] });
    },

    restoreVersion: (kind, id, version) => {
      const cur = list(get(), kind).find((e) => e.id === id);
      const entry = cur?.meta.history.find((h) => h.version === version);
      if (!cur || !entry?.snapshot) return;
      get().saveDraft(kind, id, { ...JSON.parse(entry.snapshot), id, meta: cur.meta } as never, `Restored from v${version}`);
    },

    log: pushAudit,

    inviteUser: (u) => {
      set((s) => ({ users: [u, ...s.users] }));
      pushAudit({ action: 'user.invited', objectType: 'User', objectId: u.id, objectName: u.name, organizationId: u.orgs[0] === '*' ? undefined : u.orgs[0], changes: [{ field: 'Role', before: '—', after: F.roles.find((r) => r.id === u.roleId)?.name ?? u.roleId }, { field: 'Email', before: '—', after: u.email }] });
    },
    updateUser: (id, patch, changes, action) => {
      const u = get().users.find((x) => x.id === id);
      set((s) => ({ users: s.users.map((x) => (x.id === id ? { ...x, ...patch } : x)) }));
      if (u) pushAudit({ action, objectType: 'User', objectId: id, objectName: u.name, changes });
    },
    addTag: (t) => {
      set((s) => ({ tags: [t, ...s.tags] }));
      pushAudit({ action: 'tag.created', objectType: 'Tag', objectId: t.name, objectName: t.name, organizationId: t.organizationId === 'tenant' ? undefined : t.organizationId, changes: [{ field: 'Tag', before: '—', after: t.name }] });
    },
    removeTag: (name) => {
      set((s) => ({ tags: s.tags.filter((t) => t.name !== name) }));
      pushAudit({ action: 'tag.archived', objectType: 'Tag', objectId: name, objectName: name, changes: [{ field: 'Status', before: 'Active', after: 'Archived' }] });
    },
    setDispute: (lineId, st) => {
      set((s) => ({ disputes: { ...s.disputes, [lineId]: st } }));
      pushAudit({ action: 'ledger.line_challenged', objectType: 'Ledger line', objectId: lineId, objectName: lineId, changes: [{ field: 'Dispute state', before: 'none', after: st }] });
    },
    resendInvite: () => {},
    resetMfa: () => {},
    setLastInvite: (lastInvite) => set({ lastInvite }),
    addEvalRun: (r) => set((s) => ({ evalRuns: [r, ...s.evalRuns] })),
    updateEvalRun: (id, patch) => set((s) => ({ evalRuns: s.evalRuns.map((r) => (r.id === id ? { ...r, ...patch } : r)) })),
    updateKb: (id, patch) => set((s) => ({ knowledgeBases: s.knowledgeBases.map((k) => (k.id === id ? { ...k, ...patch } : k)) })),
  };
});

/** Organisation scope helpers (top-bar selector). */
export function useScope() {
  const orgScope = useAdmin((s) => s.orgScope);
  return { orgScope, inScope: (orgId?: string) => orgScope === 'all' || !orgId || orgId === 'tenant' || orgId === orgScope };
}
