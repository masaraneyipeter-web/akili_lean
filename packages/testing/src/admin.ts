/**
 * Administration fixtures (owned by the web-admin build).
 *
 * Every configuration object is versioned (Part XV §15.3 Administration: "All
 * versioned. No configuration change may require a deployment"). All people,
 * organisations, numbers and domains here are fictional.
 */
import type { Channel, Disposition, Language, Priority, SlaKind, Ticket, TicketStatus, Tier } from './domain';
import { T0, ago, articles as baseArticles, dispositions as baseDispositions, hr, min, tickets as baseTickets } from './fixtures';

/* ===================================================================== versioning */

export interface FieldChange {
  field: string;
  before: string;
  after: string;
}

export interface VersionEntry {
  version: number;
  at: number;
  actor: string;
  note: string;
  changes: FieldChange[];
  state: 'live' | 'superseded' | 'draft' | 'rolled_back';
  /** JSON snapshot — present for versions created in this session, so they can be restored. */
  snapshot?: string;
}

export interface VersionMeta {
  /** Highest version number (a draft, if status = draft). */
  version: number;
  /** Version currently serving traffic. */
  liveVersion: number;
  status: 'published' | 'draft';
  updatedAt: number;
  updatedBy: string;
  history: VersionEntry[];
}

const day = (n: number) => hr(24 * n);

/**
 * Build a version history. `log[0]` describes the live version, `log[1]` the one
 * before it, and so on. Earlier versions are spaced a few days apart.
 */
function meta(
  version: number,
  updatedAgo: number,
  by: string,
  log: (string | { note: string; by?: string; changes?: FieldChange[] })[] = [],
): VersionMeta {
  const people = ['Adaeze Okafor', 'Kagiso Molefe', 'Tunde Bakare', 'Wairimu Njoroge', 'Grace Achieng'];
  const history: VersionEntry[] = [];
  let at = T0 - updatedAgo;
  for (let i = 0; i < Math.min(version, Math.max(log.length, 3)); i++) {
    const v = version - i;
    const entry = log[i];
    const e = typeof entry === 'string' ? { note: entry } : entry ?? { note: v === 1 ? 'Created' : 'Updated configuration' };
    history.push({
      version: v,
      at,
      actor: i === 0 ? by : e.by ?? people[(v * 7 + i) % people.length],
      note: v === 1 && !entry ? 'Created' : e.note,
      changes: e.changes ?? [],
      state: i === 0 ? 'live' : 'superseded',
    });
    at -= day(2 + ((v * 5) % 7)) + hr((v * 3) % 11);
  }
  return { version, liveVersion: version, status: 'published', updatedAt: T0 - updatedAgo, updatedBy: by, history };
}

const ch = (field: string, before: string, after: string): FieldChange => ({ field, before, after });

/* ======================================================================== people */

export const adminMe = {
  id: 'usr_adaeze',
  name: 'Adaeze Okafor',
  initials: 'AO',
  email: 'adaeze.okafor@savannacx.com',
  role: 'Tenant admin',
};

export const tenantProfile = {
  id: 'ten_savanna',
  name: 'Savanna CX',
  legalName: 'Savanna Customer Experience Ltd',
  kind: 'BPO',
  cell: 'eu-1',
  cellLocation: 'Gravelines / Frankfurt',
  plan: 'Growth',
  seats: 64,
  provisionedAt: ago(day(23)),
  hq: 'Nairobi, Kenya',
  billingCurrency: 'USD',
  aiBudgetUsd: 4000,
  verifiedIncluded: 500,
};

/* ================================================================ organisations */

export interface Team {
  id: string;
  name: string;
  lead: string;
  members: number;
  serves: string[]; // organisation ids
}
export interface BusinessUnit {
  id: string;
  name: string;
  teams: Team[];
}

export interface OrgConfig {
  id: string;
  name: string;
  short: string;
  vertical: string;
  color: string;
  status: 'live' | 'onboarding';
  countries: string;
  jurisdiction: string;
  regulator: string;
  cell: string;
  residencyNote: string;
  timezone: string;
  defaultLanguage: string;
  supportDomain: string;
  businessUnits: BusinessUnit[];
  meta: VersionMeta;
}

export const orgConfigs: OrgConfig[] = [
  {
    id: 'org_nyota', name: 'Nyota Pay', short: 'Nyota', vertical: 'Fintech · mobile wallet', color: '#6a4ce2', status: 'live',
    countries: 'Nigeria, Kenya', jurisdiction: 'NG — NDPA 2023 · KE — DPA 2019', regulator: 'CBN consumer protection framework',
    cell: 'eu-1', residencyNote: 'Cross-border transfer basis recorded (NDPA s.41, DPA s.48). ng-1 satellite at V1.',
    timezone: 'Africa/Lagos', defaultLanguage: 'en-NG', supportDomain: 'nyotapay.ng',
    businessUnits: [
      { id: 'bu_ny_care', name: 'Customer care', teams: [{ id: 'tm_fr_a', name: 'Fintech & Retail · Team A', lead: 'Grace Achieng', members: 18, serves: ['org_nyota', 'org_baobab'] }] },
      { id: 'bu_ny_risk', name: 'Risk & disputes', teams: [{ id: 'tm_disputes', name: 'Disputes specialists', lead: 'Zainab Bello', members: 6, serves: ['org_nyota'] }] },
    ],
    meta: meta(6, day(9), 'Adaeze Okafor', ['Updated brand colour for web widget', 'Added Risk & disputes business unit', 'Changed default language to en-NG']),
  },
  {
    id: 'org_baobab', name: 'Baobab Home Store', short: 'Baobab', vertical: 'E-commerce · home & furniture', color: '#f47230', status: 'live',
    countries: 'Kenya', jurisdiction: 'KE — DPA 2019', regulator: 'ODPC',
    cell: 'eu-1', residencyNote: 'Cross-border transfer basis recorded (DPA s.48). ke-1 satellite at V1.',
    timezone: 'Africa/Nairobi', defaultLanguage: 'en-KE', supportDomain: 'baobabhome.co.ke',
    businessUnits: [
      { id: 'bu_bb_care', name: 'Customer care', teams: [{ id: 'tm_wa_commerce', name: 'WhatsApp commerce', lead: 'Daniel Mwangi', members: 9, serves: ['org_baobab'] }] },
    ],
    meta: meta(4, day(14), 'Kagiso Molefe', ['Added WhatsApp commerce team', 'Updated support domain']),
  },
  {
    id: 'org_mlima', name: 'Mlima Insurance', short: 'Mlima', vertical: 'Insurance · motor & home', color: '#00b894', status: 'live',
    countries: 'South Africa', jurisdiction: 'ZA — POPIA', regulator: 'FSCA · Information Regulator',
    cell: 'eu-1', residencyNote: 'POPIA s.72 transfer agreement on file. Moves to za-1 on enterprise contract.',
    timezone: 'Africa/Johannesburg', defaultLanguage: 'en-ZA', supportDomain: 'mlima.co.za',
    businessUnits: [
      { id: 'bu_ml_service', name: 'Policy service', teams: [{ id: 'tm_ins_b', name: 'Insurance · Team B', lead: 'Nomsa Khumalo', members: 12, serves: ['org_mlima'] }] },
      { id: 'bu_ml_claims', name: 'Claims', teams: [{ id: 'tm_claims', name: 'Claims desk', lead: 'Sipho Mahlangu', members: 6, serves: ['org_mlima'] }] },
    ],
    meta: meta(3, day(5), 'Adaeze Okafor', ['Added Claims business unit', 'Recorded POPIA s.72 transfer agreement']),
  },
];

/* ============================================================ roles & permissions */

export type Scope = 'tenant' | 'org' | 'team' | 'own' | 'none';

export const permissionGroups: { group: string; perms: { key: string; label: string; hint: string }[] }[] = [
  { group: 'Work', perms: [
    { key: 'conv.handle', label: 'Handle conversations', hint: 'Accept offers and reply on chat, WhatsApp and email' },
    { key: 'tickets.manage', label: 'Manage tickets', hint: 'Change status, priority and assignment' },
    { key: 'customers.pii', label: 'View unmasked PII', hint: 'Reveal masked identifiers after step-up' },
  ] },
  { group: 'Supervision', perms: [
    { key: 'monitor.live', label: 'Monitor live work', hint: 'Watch live AI and human conversations' },
    { key: 'ai.pullback', label: 'Pull back from AI', hint: 'Seize a live AI conversation (handover trigger 14)' },
    { key: 'reports.view', label: 'View reports', hint: 'Dashboards and exports' },
  ] },
  { group: 'Configuration', perms: [
    { key: 'routing.configure', label: 'Configure routing', hint: 'Queues, skills, business hours' },
    { key: 'sla.configure', label: 'Configure SLA policies', hint: 'Targets, calendars, escalations' },
    { key: 'channels.configure', label: 'Configure channels', hint: 'Widget, WhatsApp, email' },
    { key: 'workflows.configure', label: 'Configure workflows', hint: 'Trigger → condition → action rules' },
    { key: 'knowledge.publish', label: 'Publish knowledge', hint: 'Publish article versions used by AI' },
  ] },
  { group: 'AI governance', perms: [
    { key: 'ai.configure', label: 'Configure AI agents', hint: 'Persona, thresholds, channels, budget' },
    { key: 'ai.promote', label: 'Promote prompt versions', hint: 'Gated on a passing evaluation' },
    { key: 'tools.grant', label: 'Grant Tier 3 autonomy', hint: 'Per tool, per amount ceiling' },
  ] },
  { group: 'Administration', perms: [
    { key: 'users.manage', label: 'Invite & manage users', hint: 'Invite, suspend, assign roles' },
    { key: 'audit.view', label: 'View audit log', hint: 'Immutable, append-only' },
    { key: 'ledger.view', label: 'View & export ledger', hint: 'Resolution Ledger and usage' },
  ] },
];

export interface RoleDef {
  id: string;
  name: string;
  description: string;
  builtIn: boolean;
  mfaRequired: boolean;
  perms: Record<string, Scope>;
  meta: VersionMeta;
}

const P = (s: string): Record<string, Scope> => {
  // compact: one char per permission, in permissionGroups order. T=tenant O=org M=team(own team) S=own -=none
  const keys = permissionGroups.flatMap((g) => g.perms.map((p) => p.key));
  const map: Record<string, Scope> = {};
  keys.forEach((k, i) => {
    map[k] = ({ T: 'tenant', O: 'org', M: 'team', S: 'own', '-': 'none' } as const)[s[i] as 'T'] ?? 'none';
  });
  return map;
};

export const roles: RoleDef[] = [
  { id: 'role_tenant_admin', name: 'Tenant admin', description: 'Full configuration across every organisation in the tenant.', builtIn: true, mfaRequired: true, perms: P('TTTTTTTTTTTTTTTTT'), meta: meta(3, day(20), 'Adaeze Okafor', ['Added “Grant Tier 3 autonomy”']) },
  { id: 'role_org_admin', name: 'Organisation admin', description: 'Configures one or more end-client organisations. Cannot see other organisations.', builtIn: true, mfaRequired: true, perms: P('OOOOOOOOOOOOO-OOO'), meta: meta(2, day(20), 'Adaeze Okafor') },
  { id: 'role_supervisor', name: 'Supervisor', description: 'Runs the floor across assigned organisations: monitoring, pull-back, reporting.', builtIn: true, mfaRequired: true, perms: P('OOOOOO------O--O-'), meta: meta(2, day(18), 'Kagiso Molefe') },
  { id: 'role_team_leader', name: 'Team leader', description: 'Leads one team. Monitors and coaches their own team only.', builtIn: true, mfaRequired: false, perms: P('MMSMMM-----------'), meta: meta(1, day(23), 'System') },
  { id: 'role_agent', name: 'Agent', description: 'Handles conversations and tickets routed to them.', builtIn: true, mfaRequired: false, perms: P('SS---------------'), meta: meta(1, day(23), 'System') },
  { id: 'role_knowledge', name: 'Knowledge editor', description: 'Authors and publishes knowledge articles for assigned organisations.', builtIn: false, mfaRequired: false, perms: P('-----O----O------'), meta: meta(2, day(11), 'Wairimu Njoroge') },
  { id: 'role_ai_operator', name: 'AI operator', description: 'Configures AI agents, runs evaluations and promotes prompt versions.', builtIn: false, mfaRequired: true, perms: P('---T-T----OTT--T-'), meta: meta(4, day(6), 'Tunde Bakare', ['Removed “Grant Tier 3 autonomy” — now tenant admin only']) },
  { id: 'role_auditor', name: 'Auditor (read-only)', description: 'Read-only access to audit log, ledger and reports for compliance reviews.', builtIn: false, mfaRequired: true, perms: P('-----T---------TT'), meta: meta(1, day(16), 'Adaeze Okafor') },
];

/* ========================================================================= users */

export interface AdminUser {
  id: string;
  name: string;
  initials: string;
  email: string;
  roleId: string;
  orgs: string[]; // ['*'] = all
  teams: string[];
  mfa: 'enrolled' | 'not_enrolled' | 'pending_invite';
  status: 'active' | 'invited' | 'suspended';
  lastActive?: number;
  languages: string[];
}

function rng(seed: number) {
  let a = seed >>> 0;
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const mail = (n: string) => `${n.toLowerCase().replace(/[^a-z ]/g, '').trim().replace(/ +/g, '.')}@savannacx.com`;
const ini = (n: string) => n.split(' ').map((p) => p[0]).join('').slice(0, 2);

const U = (name: string, roleId: string, orgs: string[], teams: string[], mfa: AdminUser['mfa'], lastMin: number | null, languages: string[], status: AdminUser['status'] = 'active'): AdminUser => ({
  id: `usr_${name.split(' ')[0].toLowerCase()}`,
  name, initials: ini(name), email: mail(name), roleId, orgs, teams, mfa, status, languages,
  lastActive: lastMin === null ? undefined : ago(min(lastMin)),
});

const namedUsers: AdminUser[] = [
  U('Adaeze Okafor', 'role_tenant_admin', ['*'], [], 'enrolled', 0, ['en', 'ig']),
  U('Kagiso Molefe', 'role_supervisor', ['*'], ['tm_fr_a', 'tm_ins_b'], 'enrolled', 4, ['en', 'tn', 'zu']),
  U('Tunde Bakare', 'role_ai_operator', ['*'], [], 'enrolled', 32, ['en', 'yo']),
  U('Wairimu Njoroge', 'role_knowledge', ['org_baobab', 'org_nyota'], [], 'enrolled', 75, ['en', 'sw']),
  U('Lerato Mokoena', 'role_org_admin', ['org_mlima'], [], 'enrolled', 180, ['en', 'st', 'af']),
  U('Emeka Obi', 'role_supervisor', ['org_nyota'], ['tm_disputes'], 'not_enrolled', null, ['en', 'ig']),
  U('Halima Yusuf', 'role_auditor', ['*'], [], 'enrolled', 60 * 26, ['en', 'ha']),
  U('Thandi Dlamini', 'role_agent', ['org_nyota', 'org_baobab', 'org_mlima'], ['tm_fr_a'], 'enrolled', 1, ['en', 'sw', 'zu', 'pt']),
  U('Grace Achieng', 'role_team_leader', ['org_nyota', 'org_baobab'], ['tm_fr_a'], 'enrolled', 2, ['en', 'sw']),
  U('Nomsa Khumalo', 'role_team_leader', ['org_mlima'], ['tm_ins_b'], 'enrolled', 14, ['en', 'zu', 'xh']),
  U('Zainab Bello', 'role_team_leader', ['org_nyota'], ['tm_disputes'], 'enrolled', 1, ['en', 'ha', 'fr']),
  U('Daniel Mwangi', 'role_team_leader', ['org_baobab'], ['tm_wa_commerce'], 'enrolled', 4, ['en', 'sw']),
  U('Sipho Mahlangu', 'role_team_leader', ['org_mlima'], ['tm_claims'], 'enrolled', 2, ['en', 'zu', 'af']),
  U('Brian Otieno', 'role_agent', ['org_nyota', 'org_baobab'], ['tm_fr_a'], 'enrolled', 1, ['en', 'sw']),
  U('Kofi Asante', 'role_agent', ['org_mlima'], ['tm_ins_b'], 'enrolled', 9, ['en', 'fr']),
  U('Lindiwe Zulu', 'role_agent', ['org_mlima'], ['tm_ins_b'], 'enrolled', 6, ['en', 'zu']),
  U('Fatou Diop', 'role_agent', ['org_nyota'], ['tm_fr_a'], 'enrolled', 1, ['fr', 'en', 'ar']),
  U('Ngozi Eze', 'role_agent', ['org_nyota'], ['tm_fr_a'], 'enrolled', 21, ['en', 'yo', 'ig']),
  U('Tendai Moyo', 'role_agent', ['org_mlima'], ['tm_ins_b'], 'enrolled', 40, ['en', 'sn']),
  U('Amara Nwosu', 'role_agent', ['org_mlima'], ['tm_ins_b'], 'enrolled', 3, ['en']),
  U('Musa Kiprop', 'role_agent', ['org_nyota', 'org_baobab'], ['tm_fr_a'], 'enrolled', 60 * 2, ['en', 'sw']),
  U('Chidinma Okeke', 'role_agent', ['org_nyota'], ['tm_disputes'], 'pending_invite', null, ['en', 'ig'], 'invited'),
  U('Pieter van Wyk', 'role_agent', ['org_mlima'], ['tm_claims'], 'pending_invite', null, ['en', 'af'], 'invited'),
  U('Akinyi Odhiambo', 'role_knowledge', ['org_baobab'], [], 'pending_invite', null, ['en', 'sw'], 'invited'),
  U('Samuel Mensah', 'role_agent', ['org_nyota'], ['tm_fr_a'], 'enrolled', 60 * 24 * 12, ['en'], 'suspended'),
];

const firstNames = ['Aisha', 'Baraka', 'Chipo', 'Dayo', 'Esi', 'Faith', 'Gift', 'Hassan', 'Imani', 'Jabu', 'Kemi', 'Lwazi', 'Makena', 'Neo', 'Obinna', 'Precious', 'Rehema', 'Sizwe', 'Tumi', 'Uche', 'Wanjiku', 'Yaw', 'Zodwa', 'Kipchoge', 'Nnamdi', 'Ayanda', 'Mercy', 'Juma', 'Folake'];
const lastNames = ['Adeyemi', 'Kariuki', 'Ndlovu', 'Mutua', 'Okonkwo', 'Banda', 'Cele', 'Wambui', 'Ogunleye', 'Naidoo', 'Chege', 'Mabaso', 'Onyango', 'Nkosi', 'Abubakar', 'Mthembu', 'Kimani', 'Eze', 'Botha', 'Achieng'];

const generatedUsers: AdminUser[] = (() => {
  const r = rng(42);
  const out: AdminUser[] = [];
  const teamOrg: [string, string[], string[]][] = [
    ['tm_fr_a', ['org_nyota', 'org_baobab'], ['en', 'sw']],
    ['tm_ins_b', ['org_mlima'], ['en', 'zu']],
    ['tm_disputes', ['org_nyota'], ['en', 'yo']],
    ['tm_wa_commerce', ['org_baobab'], ['en', 'sw']],
    ['tm_claims', ['org_mlima'], ['en', 'af']],
  ];
  for (let i = 0; i < 27; i++) {
    const name = `${firstNames[i % firstNames.length]} ${lastNames[(i * 7 + 3) % lastNames.length]}`;
    const [team, orgs, langs] = teamOrg[i % teamOrg.length];
    out.push({
      id: `usr_g${i}`, name, initials: ini(name), email: mail(name), roleId: 'role_agent', orgs, teams: [team],
      mfa: r() > 0.25 ? 'enrolled' : 'not_enrolled', status: 'active', languages: langs,
      lastActive: ago(min(Math.round(r() * 60 * 30))),
    });
  }
  return out;
})();

export const adminUsers: AdminUser[] = [...namedUsers, ...generatedUsers];

/* ======================================================================== skills */

export interface Skill {
  id: string;
  name: string;
  category: 'product' | 'channel' | 'compliance' | 'language';
  description: string;
  agents: number;
  /** Agents at proficiency 1..5 */
  distribution: [number, number, number, number, number];
  meta: VersionMeta;
}

const S = (id: string, name: string, category: Skill['category'], description: string, d: Skill['distribution'], v = 1, agoD = 20): Skill => ({
  id, name, category, description, distribution: d, agents: d.reduce((a, b) => a + b, 0), meta: meta(v, day(agoD), 'Kagiso Molefe'),
});

export const skills: Skill[] = [
  S('sk_disputes', 'Disputes', 'product', 'Wallet and card transaction disputes (Nyota DSP runbooks)', [1, 2, 4, 3, 2], 3, 9),
  S('sk_transfers', 'Transfers', 'product', 'Delayed and failed transfers, partner-bank traces', [2, 3, 5, 2, 1], 2, 12),
  S('sk_cards', 'Cards', 'product', 'Card freezes, declines, replacements', [1, 4, 5, 3, 1]),
  S('sk_orders', 'Orders & delivery', 'product', 'Order status, courier chases, address changes', [2, 4, 6, 4, 2], 2, 15),
  S('sk_returns', 'Returns & refunds', 'product', 'Returns logistics and refund timelines', [1, 2, 3, 1, 1]),
  S('sk_policy', 'Policy service', 'product', 'Motor and home policy amendments', [1, 2, 4, 4, 2]),
  S('sk_claims', 'Claims', 'product', 'First notice of loss, assessor follow-up', [0, 1, 3, 2, 2], 2, 6),
  S('sk_complaints', 'Regulated complaints', 'compliance', 'Formal complaint intake under regulator rules (handover trigger 10)', [0, 0, 2, 3, 2], 2, 8),
  S('sk_vulnerable', 'Vulnerable customers', 'compliance', 'Qualified to take guardrail hard-interrupt handovers (trigger 1)', [0, 0, 1, 3, 3], 1, 21),
  S('sk_whatsapp', 'WhatsApp', 'channel', 'Template use and 24 h window handling', [2, 5, 8, 6, 3]),
  S('sk_email', 'Email', 'channel', 'Long-form written replies, approval workflow', [1, 3, 9, 8, 4]),
  S('sk_lang_en', 'English', 'language', 'Hard skill — never relaxed by overflow', [0, 0, 0, 8, 41]),
  S('sk_lang_sw', 'Swahili', 'language', 'Hard skill — never relaxed by overflow', [0, 0, 2, 6, 14]),
  S('sk_lang_zu', 'isiZulu', 'language', 'Hard skill — never relaxed by overflow', [0, 0, 1, 4, 9]),
  S('sk_lang_af', 'Afrikaans', 'language', 'Hard skill — never relaxed by overflow', [0, 1, 1, 3, 5]),
  S('sk_lang_fr', 'French', 'language', 'Hard skill — never relaxed by overflow', [0, 1, 2, 2, 3]),
  S('sk_lang_ar', 'Arabic', 'language', 'Hard skill — never relaxed by overflow', [0, 0, 1, 1, 2]),
];

/* ============================================================= business calendars */

export interface DayHours {
  day: number; // 0 = Monday
  open: string | null; // "08:00" or null = closed
  close: string | null;
}
export interface Holiday {
  id: string;
  name: string;
  month: number; // 1..12
  day: number;
  moveable?: boolean;
  note?: string;
}
export interface BusinessCalendar {
  id: string;
  name: string;
  organizationId: string;
  timezone: string;
  hours: DayHours[];
  holidays: Holiday[];
  meta: VersionMeta;
}

const week = (spec: string): DayHours[] =>
  // spec: 7 entries "08:00-17:00" or "-" separated by "|"
  spec.split('|').map((s, i) => (s === '-' ? { day: i, open: null, close: null } : { day: i, open: s.split('-')[0], close: s.split('-')[1] }));

const H = (id: string, name: string, month: number, d: number, extra: Partial<Holiday> = {}): Holiday => ({ id, name, month, day: d, ...extra });

const keHolidays = [
  H('h_ke_ny', 'New Year’s Day', 1, 1), H('h_ke_lab', 'Labour Day', 5, 1), H('h_ke_mad', 'Madaraka Day', 6, 1),
  H('h_ke_mash', 'Mashujaa Day', 10, 20), H('h_ke_jam', 'Jamhuri Day', 12, 12), H('h_ke_xmas', 'Christmas Day', 12, 25), H('h_ke_box', 'Boxing Day', 12, 26),
  H('h_ke_eid', 'Idd-ul-Fitr', 3, 20, { moveable: true, note: 'Date confirmed by gazette notice' }),
];
const ngHolidays = [
  H('h_ng_ny', 'New Year’s Day', 1, 1), H('h_ng_work', 'Workers’ Day', 5, 1), H('h_ng_dem', 'Democracy Day', 6, 12),
  H('h_ng_ind', 'Independence Day', 10, 1), H('h_ng_xmas', 'Christmas Day', 12, 25), H('h_ng_box', 'Boxing Day', 12, 26),
  H('h_ng_eid', 'Eid-el-Fitr', 3, 20, { moveable: true, note: 'Date confirmed by Federal Government announcement' }),
];
const zaHolidays = [
  H('h_za_ny', 'New Year’s Day', 1, 1), H('h_za_hr', 'Human Rights Day', 3, 21), H('h_za_free', 'Freedom Day', 4, 27), H('h_za_work', 'Workers’ Day', 5, 1),
  H('h_za_youth', 'Youth Day', 6, 16), H('h_za_women', 'National Women’s Day', 8, 9), H('h_za_her', 'Heritage Day', 9, 24),
  H('h_za_rec', 'Day of Reconciliation', 12, 16), H('h_za_xmas', 'Christmas Day', 12, 25), H('h_za_good', 'Day of Goodwill', 12, 26),
];

export const calendars: BusinessCalendar[] = [
  { id: 'cal_nyota_ops', name: 'Nyota · Lagos operations', organizationId: 'org_nyota', timezone: 'Africa/Lagos', hours: week('07:00-22:00|07:00-22:00|07:00-22:00|07:00-22:00|07:00-22:00|07:00-22:00|07:00-22:00'), holidays: ngHolidays, meta: meta(5, day(12), 'Kagiso Molefe', ['Extended Sunday hours to 22:00', 'Added Eid-el-Fitr (moveable)']) },
  { id: 'cal_nyota_247', name: 'Nyota · 24/7', organizationId: 'org_nyota', timezone: 'Africa/Lagos', hours: week('00:00-24:00|00:00-24:00|00:00-24:00|00:00-24:00|00:00-24:00|00:00-24:00|00:00-24:00'), holidays: [], meta: meta(1, day(23), 'Adaeze Okafor') },
  { id: 'cal_baobab', name: 'Baobab · Nairobi', organizationId: 'org_baobab', timezone: 'Africa/Nairobi', hours: week('08:00-20:00|08:00-20:00|08:00-20:00|08:00-20:00|08:00-20:00|08:00-20:00|-'), holidays: keHolidays, meta: meta(3, day(4), 'Kagiso Molefe', [{ note: 'Added Jamhuri Day', changes: [ch('holidays', '7 holidays', '8 holidays (+ Jamhuri Day, 12 Dec)')] }]) },
  { id: 'cal_baobab_back', name: 'Baobab · Back office', organizationId: 'org_baobab', timezone: 'Africa/Nairobi', hours: week('08:00-17:00|08:00-17:00|08:00-17:00|08:00-17:00|08:00-17:00|-|-'), holidays: keHolidays, meta: meta(2, day(19), 'Kagiso Molefe') },
  { id: 'cal_mlima', name: 'Mlima · Johannesburg', organizationId: 'org_mlima', timezone: 'Africa/Johannesburg', hours: week('08:00-17:00|08:00-17:00|08:00-17:00|08:00-17:00|08:00-17:00|-|-'), holidays: zaHolidays, meta: meta(2, day(17), 'Lerato Mokoena') },
  { id: 'cal_mlima_claims', name: 'Mlima · Claims desk', organizationId: 'org_mlima', timezone: 'Africa/Johannesburg', hours: week('08:00-18:00|08:00-18:00|08:00-18:00|08:00-18:00|08:00-18:00|09:00-13:00|-'), holidays: zaHolidays, meta: meta(4, day(3), 'Lerato Mokoena', [{ note: 'Added Saturday morning cover', changes: [ch('Saturday', 'Closed', '09:00–13:00')] }]) },
];

/* =========================================================================== SLA */

export interface SlaTarget {
  priority: Priority;
  firstResponseMin: number;
  nextResponseMin: number;
  resolutionMin: number;
}
export interface SlaEscalation {
  id: string;
  at: 'warning' | 'breach';
  clock: SlaKind | 'any';
  action: 'notify' | 'raise_priority' | 'reassign' | 'escalate_status';
  target: string;
}
export interface SlaPolicy {
  id: string;
  name: string;
  organizationId: string;
  description: string;
  appliesTo: string;
  calendarId: string;
  targets: SlaTarget[];
  pauseOn: TicketStatus[];
  warningPct: number;
  escalations: SlaEscalation[];
  customerWaiting: boolean;
  regulated: boolean;
  activeTickets: number;
  attainment30d: number;
  meta: VersionMeta;
}

const T = (priority: Priority, fr: number, nr: number, res: number): SlaTarget => ({ priority, firstResponseMin: fr, nextResponseMin: nr, resolutionMin: res });

export const slaPolicies: SlaPolicy[] = [
  {
    id: 'sla_nyota_digital', name: 'Nyota · Digital standard', organizationId: 'org_nyota', description: 'Default for chat and WhatsApp contacts that become tickets.',
    appliesTo: 'Channel is web chat or WhatsApp', calendarId: 'cal_nyota_247',
    targets: [T('urgent', 15, 30, 8 * 60), T('high', 30, 60, 24 * 60), T('normal', 60, 120, 48 * 60), T('low', 240, 480, 5 * 24 * 60)],
    pauseOn: ['pending_customer', 'pending_third_party'], warningPct: 75, customerWaiting: true, regulated: false, activeTickets: 37, attainment30d: 0.91,
    escalations: [
      { id: 'e1', at: 'warning', clock: 'first_response', action: 'notify', target: 'Team leader' },
      { id: 'e2', at: 'breach', clock: 'any', action: 'raise_priority', target: 'One level, max urgent' },
      { id: 'e3', at: 'breach', clock: 'resolution', action: 'notify', target: 'Supervisor on duty' },
    ],
    meta: meta(9, day(2), 'Kagiso Molefe', [
      { note: 'Tightened urgent first response 20 → 15 min', changes: [ch('Urgent · first response', '20 min', '15 min')] },
      { note: 'Added breach escalation to supervisor', changes: [ch('Escalations', '2 rules', '3 rules')] },
      'Paused on Pending third party',
    ]),
  },
  {
    id: 'sla_nyota_disputes', name: 'Nyota · Disputes (regulated)', organizationId: 'org_nyota', description: 'Transaction disputes and complaints under the CBN consumer protection framework.',
    appliesTo: 'Category starts with “Disputes” or tag “complaint”', calendarId: 'cal_nyota_ops',
    targets: [T('urgent', 15, 60, 24 * 60), T('high', 30, 120, 48 * 60), T('normal', 60, 240, 72 * 60), T('low', 120, 480, 10 * 24 * 60)],
    pauseOn: ['pending_customer'], warningPct: 70, customerWaiting: true, regulated: true, activeTickets: 14, attainment30d: 0.88,
    escalations: [
      { id: 'e1', at: 'warning', clock: 'any', action: 'notify', target: 'Disputes team leader' },
      { id: 'e2', at: 'breach', clock: 'any', action: 'escalate_status', target: 'Escalated' },
      { id: 'e3', at: 'breach', clock: 'resolution', action: 'notify', target: 'Compliance officer (Nyota)' },
    ],
    meta: meta(4, day(8), 'Emeka Obi', ['Removed pause on Pending third party (regulated)', 'Warning raised to 70% elapsed']),
  },
  {
    id: 'sla_baobab_retail', name: 'Baobab · Retail', organizationId: 'org_baobab', description: 'Orders, delivery and returns across WhatsApp, chat and email.',
    appliesTo: 'Organisation is Baobab Home Store', calendarId: 'cal_baobab',
    targets: [T('urgent', 30, 60, 12 * 60), T('high', 60, 120, 24 * 60), T('normal', 120, 240, 72 * 60), T('low', 480, 960, 7 * 24 * 60)],
    pauseOn: ['pending_customer', 'pending_internal', 'pending_third_party'], warningPct: 75, customerWaiting: true, regulated: false, activeTickets: 52, attainment30d: 0.86,
    escalations: [
      { id: 'e1', at: 'warning', clock: 'first_response', action: 'notify', target: 'Team leader' },
      { id: 'e2', at: 'breach', clock: 'any', action: 'reassign', target: 'Baobab · Orders (any available)' },
    ],
    meta: meta(6, day(6), 'Kagiso Molefe', ['Added Pending internal to pause list', 'Bound to Baobab · Nairobi calendar']),
  },
  {
    id: 'sla_mlima_policy', name: 'Mlima · Policy service', organizationId: 'org_mlima', description: 'Email-first policy amendments and document requests.',
    appliesTo: 'Queue is Mlima · Policy service', calendarId: 'cal_mlima',
    targets: [T('urgent', 60, 120, 8 * 60), T('high', 240, 480, 24 * 60), T('normal', 480, 960, 72 * 60), T('low', 960, 1440, 10 * 24 * 60)],
    pauseOn: ['pending_customer', 'pending_third_party'], warningPct: 80, customerWaiting: false, regulated: false, activeTickets: 23, attainment30d: 0.93,
    escalations: [{ id: 'e1', at: 'breach', clock: 'first_response', action: 'notify', target: 'Team leader' }],
    meta: meta(3, day(15), 'Lerato Mokoena'),
  },
  {
    id: 'sla_mlima_claims', name: 'Mlima · Claims', organizationId: 'org_mlima', description: 'Claims follow-up. FSCA complaint rules apply to formal complaints.',
    appliesTo: 'Queue is Mlima · Claims', calendarId: 'cal_mlima_claims',
    targets: [T('urgent', 30, 60, 24 * 60), T('high', 60, 240, 5 * 24 * 60), T('normal', 240, 480, 10 * 24 * 60), T('low', 480, 960, 15 * 24 * 60)],
    pauseOn: ['pending_customer', 'pending_third_party'], warningPct: 75, customerWaiting: true, regulated: true, activeTickets: 18, attainment30d: 0.79,
    escalations: [
      { id: 'e1', at: 'warning', clock: 'resolution', action: 'notify', target: 'Claims desk lead' },
      { id: 'e2', at: 'breach', clock: 'any', action: 'raise_priority', target: 'One level, max urgent' },
    ],
    meta: meta(5, day(1), 'Lerato Mokoena', [{ note: 'Bound to Claims desk calendar (Saturday cover)', changes: [ch('Calendar', 'Mlima · Johannesburg', 'Mlima · Claims desk')] }]),
  },
];

/* ======================================================================== queues */

export interface OverflowStep {
  id: string;
  afterSec: number;
  kind: 'lower_proficiency' | 'drop_skill' | 'add_queue';
  skillId?: string;
  toProficiency?: number;
  queueId?: string;
}
export interface PriorityRule {
  id: string;
  when: 'vip' | 'segment_premium' | 'sentiment_negative' | 'handover_from_ai' | 'reopened' | 'regulated';
  boost: number;
}
export interface QueueConfig {
  id: string;
  name: string;
  organizationId: string;
  description: string;
  channels: Channel[];
  skills: { skillId: string; minProficiency: number }[];
  languages: string[];
  strategy: 'longest_idle' | 'least_occupied';
  priorityRules: PriorityRule[];
  overflow: OverflowStep[];
  concurrency: Record<Channel, number>;
  maxConcurrentItems: number;
  offerTimeoutSec: number;
  wrapUpSec: number;
  dispositionRequired: boolean;
  aiFirst: boolean;
  slaPolicyId: string;
  calendarId: string;
  serviceLevel: { pct: number; withinSec: number };
  meta: VersionMeta;
}

const cc = (w = 0.25, wa = 0.25, e = 0.15): Record<Channel, number> => ({ web_chat: w, whatsapp: wa, email: e });

export const queueConfigs: QueueConfig[] = [
  {
    id: 'q_disputes', name: 'Nyota · Disputes', organizationId: 'org_nyota', description: 'Unrecognised debits, chargebacks and merchant disputes.',
    channels: ['web_chat', 'whatsapp', 'email'], skills: [{ skillId: 'sk_disputes', minProficiency: 3 }, { skillId: 'sk_cards', minProficiency: 2 }], languages: ['en'],
    strategy: 'longest_idle',
    priorityRules: [{ id: 'p1', when: 'vip', boost: 20 }, { id: 'p2', when: 'handover_from_ai', boost: 10 }, { id: 'p3', when: 'regulated', boost: 15 }],
    overflow: [
      { id: 'o1', afterSec: 60, kind: 'lower_proficiency', skillId: 'sk_disputes', toProficiency: 2 },
      { id: 'o2', afterSec: 120, kind: 'drop_skill', skillId: 'sk_cards' },
      { id: 'o3', afterSec: 180, kind: 'add_queue', queueId: 'q_general' },
    ],
    concurrency: cc(), maxConcurrentItems: 3, offerTimeoutSec: 20, wrapUpSec: 60, dispositionRequired: true, aiFirst: true,
    slaPolicyId: 'sla_nyota_disputes', calendarId: 'cal_nyota_ops', serviceLevel: { pct: 80, withinSec: 60 },
    meta: meta(12, day(2), 'Kagiso Molefe', [
      { note: 'Overflow: relax Disputes to proficiency 2 after 60 s', changes: [ch('Overflow step 1', 'After 90 s', 'After 60 s')] },
      { note: 'Added regulated-complaint priority boost', changes: [ch('Priority rules', '2 rules', '3 rules')] },
      'Switched to longest-idle',
    ]),
  },
  {
    id: 'q_transfers', name: 'Nyota · Transfers', organizationId: 'org_nyota', description: 'Delayed or failed transfers; partner-bank traces.',
    channels: ['web_chat'], skills: [{ skillId: 'sk_transfers', minProficiency: 2 }], languages: ['en', 'ar', 'fr'],
    strategy: 'least_occupied', priorityRules: [{ id: 'p1', when: 'sentiment_negative', boost: 10 }],
    overflow: [{ id: 'o1', afterSec: 90, kind: 'add_queue', queueId: 'q_general' }],
    concurrency: cc(0.25), maxConcurrentItems: 4, offerTimeoutSec: 20, wrapUpSec: 45, dispositionRequired: true, aiFirst: true,
    slaPolicyId: 'sla_nyota_digital', calendarId: 'cal_nyota_247', serviceLevel: { pct: 80, withinSec: 60 },
    meta: meta(5, day(10), 'Kagiso Molefe'),
  },
  {
    id: 'q_cards', name: 'Nyota · Cards', organizationId: 'org_nyota', description: 'Card declines, freezes and replacements.',
    channels: ['web_chat', 'whatsapp'], skills: [{ skillId: 'sk_cards', minProficiency: 2 }], languages: ['en', 'sw'],
    strategy: 'longest_idle', priorityRules: [{ id: 'p1', when: 'vip', boost: 20 }],
    overflow: [{ id: 'o1', afterSec: 120, kind: 'add_queue', queueId: 'q_general' }],
    concurrency: cc(), maxConcurrentItems: 3, offerTimeoutSec: 20, wrapUpSec: 60, dispositionRequired: true, aiFirst: true,
    slaPolicyId: 'sla_nyota_digital', calendarId: 'cal_nyota_247', serviceLevel: { pct: 80, withinSec: 60 },
    meta: meta(4, day(13), 'Kagiso Molefe'),
  },
  {
    id: 'q_general', name: 'Nyota · General', organizationId: 'org_nyota', description: 'Catch-all and overflow target for Nyota queues.',
    channels: ['web_chat', 'whatsapp', 'email'], skills: [], languages: ['en'],
    strategy: 'least_occupied', priorityRules: [],
    overflow: [], concurrency: cc(), maxConcurrentItems: 4, offerTimeoutSec: 25, wrapUpSec: 45, dispositionRequired: false, aiFirst: true,
    slaPolicyId: 'sla_nyota_digital', calendarId: 'cal_nyota_247', serviceLevel: { pct: 80, withinSec: 90 },
    meta: meta(2, day(21), 'Adaeze Okafor'),
  },
  {
    id: 'q_orders', name: 'Baobab · Orders', organizationId: 'org_baobab', description: 'Order status, delivery and address changes.',
    channels: ['whatsapp', 'web_chat'], skills: [{ skillId: 'sk_orders', minProficiency: 2 }, { skillId: 'sk_whatsapp', minProficiency: 2 }], languages: ['en', 'sw'],
    strategy: 'least_occupied', priorityRules: [{ id: 'p1', when: 'handover_from_ai', boost: 10 }, { id: 'p2', when: 'reopened', boost: 15 }],
    overflow: [{ id: 'o1', afterSec: 120, kind: 'drop_skill', skillId: 'sk_whatsapp' }, { id: 'o2', afterSec: 240, kind: 'add_queue', queueId: 'q_returns' }],
    concurrency: cc(0.25, 0.2), maxConcurrentItems: 4, offerTimeoutSec: 25, wrapUpSec: 45, dispositionRequired: true, aiFirst: true,
    slaPolicyId: 'sla_baobab_retail', calendarId: 'cal_baobab', serviceLevel: { pct: 80, withinSec: 120 },
    meta: meta(8, day(3), 'Daniel Mwangi', ['WhatsApp concurrency cost 0.25 → 0.2', 'Added reopened boost']),
  },
  {
    id: 'q_returns', name: 'Baobab · Returns', organizationId: 'org_baobab', description: 'Returns logistics and refunds, mainly by email.',
    channels: ['email'], skills: [{ skillId: 'sk_returns', minProficiency: 2 }], languages: ['en'],
    strategy: 'longest_idle', priorityRules: [{ id: 'p1', when: 'reopened', boost: 15 }],
    overflow: [], concurrency: cc(), maxConcurrentItems: 6, offerTimeoutSec: 60, wrapUpSec: 90, dispositionRequired: true, aiFirst: false,
    slaPolicyId: 'sla_baobab_retail', calendarId: 'cal_baobab_back', serviceLevel: { pct: 90, withinSec: 8 * 3600 },
    meta: meta(3, day(16), 'Kagiso Molefe'),
  },
  {
    id: 'q_policy', name: 'Mlima · Policy service', organizationId: 'org_mlima', description: 'Policy amendments, documents and premium queries.',
    channels: ['email', 'web_chat'], skills: [{ skillId: 'sk_policy', minProficiency: 2 }, { skillId: 'sk_email', minProficiency: 3 }], languages: ['en', 'af', 'zu'],
    strategy: 'longest_idle', priorityRules: [{ id: 'p1', when: 'vip', boost: 20 }],
    overflow: [{ id: 'o1', afterSec: 3600, kind: 'lower_proficiency', skillId: 'sk_email', toProficiency: 2 }],
    concurrency: cc(0.25, 0.25, 0.15), maxConcurrentItems: 6, offerTimeoutSec: 60, wrapUpSec: 90, dispositionRequired: true, aiFirst: false,
    slaPolicyId: 'sla_mlima_policy', calendarId: 'cal_mlima', serviceLevel: { pct: 90, withinSec: 8 * 3600 },
    meta: meta(4, day(7), 'Lerato Mokoena'),
  },
  {
    id: 'q_claims', name: 'Mlima · Claims', organizationId: 'org_mlima', description: 'Claims status and assessor follow-up.',
    channels: ['web_chat', 'email'], skills: [{ skillId: 'sk_claims', minProficiency: 3 }], languages: ['en', 'zu', 'af'],
    strategy: 'longest_idle', priorityRules: [{ id: 'p1', when: 'vip', boost: 20 }, { id: 'p2', when: 'sentiment_negative', boost: 10 }],
    overflow: [{ id: 'o1', afterSec: 120, kind: 'lower_proficiency', skillId: 'sk_claims', toProficiency: 2 }, { id: 'o2', afterSec: 300, kind: 'add_queue', queueId: 'q_policy' }],
    concurrency: cc(0.33, 0.25, 0.15), maxConcurrentItems: 3, offerTimeoutSec: 25, wrapUpSec: 90, dispositionRequired: true, aiFirst: true,
    slaPolicyId: 'sla_mlima_claims', calendarId: 'cal_mlima_claims', serviceLevel: { pct: 80, withinSec: 120 },
    meta: meta(6, day(1), 'Sipho Mahlangu', ['Web chat concurrency cost raised to 0.33 (long claim chats)']),
  },
];

/* ========================================================= statuses & lifecycle */

export type TimerEffect = 'run' | 'paused' | 'stop' | 'restart' | 'run_if_no_fr' | 'new_nr' | '—';
export type BaseSemantic = 'intake' | 'queued' | 'owned' | 'active' | 'pending_customer' | 'pending_internal' | 'pending_external' | 'escalated' | 'resolved' | 'closed' | 'cancelled' | 'absorbed';

export interface StatusDef {
  key: string;
  label: string;
  semantic: BaseSemantic;
  whoMaySet: string;
  fr: TimerEffect;
  nr: TimerEffect;
  res: TimerEffect;
  cwt: TimerEffect;
  countsOpen: 'yes' | 'no' | 'bucketed';
  requiresReason?: boolean;
  builtIn: boolean;
  v1?: boolean;
}

export interface Lifecycle {
  id: string;
  name: string;
  description: string;
  statuses: StatusDef[];
  reopenWindowDays: number;
  autoCloseDays: number;
  meta: VersionMeta;
}

const SD = (key: string, label: string, semantic: BaseSemantic, whoMaySet: string, t: string, countsOpen: StatusDef['countsOpen'], extra: Partial<StatusDef> = {}): StatusDef => {
  const [fr, nr, res, cwt] = t.split(' ') as TimerEffect[];
  return { key, label, semantic, whoMaySet, fr, nr, res, cwt, countsOpen, builtIn: true, ...extra };
};

export const lifecycles: Lifecycle[] = [
  {
    id: 'lc_support', name: 'Support lifecycle', description: 'Default for all organisations. Selected by queue unless overridden.', reopenWindowDays: 14, autoCloseDays: 5,
    statuses: [
      SD('new', 'New', 'intake', 'System only', 'run — run run', 'yes'),
      SD('open', 'Open', 'queued', 'System, routing, supervisor', 'run run run run', 'yes'),
      SD('assigned', 'Assigned', 'owned', 'Routing, supervisor, agent', 'run run run run', 'yes'),
      SD('in_progress', 'In progress', 'active', 'Assignee, supervisor', 'run run run run', 'yes'),
      SD('pending_customer', 'Pending customer', 'pending_customer', 'Assignee, workflow, AI (Tier 2)', 'paused paused paused run', 'bucketed', { requiresReason: true }),
      SD('pending_internal', 'Pending internal', 'pending_internal', 'Assignee, workflow', 'run_if_no_fr paused paused run', 'yes', { requiresReason: true }),
      SD('pending_third_party', 'Pending third party', 'pending_external', 'Assignee, workflow', 'run_if_no_fr paused paused run', 'yes', { requiresReason: true }),
      SD('escalated', 'Escalated', 'escalated', 'Escalation engine, supervisor, agent', 'run run run run', 'yes'),
      SD('resolved', 'Resolved', 'resolved', 'Assignee, AI (bounded), workflow', 'stop stop stop stop', 'no'),
      SD('closed', 'Closed', 'closed', 'System, supervisor', 'stop stop stop stop', 'no'),
      SD('reopened', 'Reopened', 'active', 'Requester reply, agent, supervisor, workflow', 'new_nr restart restart run', 'yes'),
      SD('cancelled', 'Cancelled', 'cancelled', 'Supervisor, workflow', 'stop stop stop stop', 'no'),
      SD('merged', 'Merged', 'absorbed', 'Merge operation only', 'stop stop stop stop', 'no', { v1: true }),
      SD('duplicate', 'Duplicate', 'absorbed', 'Agent, workflow (confirmed)', 'stop stop stop stop', 'no', { v1: true }),
    ],
    meta: meta(7, day(11), 'Adaeze Okafor', [
      { note: 'Reopen window 7 → 14 days', changes: [ch('Reopen window', '7 days', '14 days')] },
      'Renamed “Waiting on customer” to “Pending customer”',
    ]),
  },
];

/* ================================================================== dispositions */

export interface DispositionSet {
  id: string;
  name: string;
  organizationId: string | 'tenant';
  tree: Disposition[];
  meta: VersionMeta;
}

export const dispositionSets: DispositionSet[] = [
  { id: 'ds_tenant', name: 'Tenant default tree', organizationId: 'tenant', tree: baseDispositions, meta: meta(5, day(9), 'Kagiso Molefe', ['Added “Wrong organisation” under No resolution']) },
];

/* ========================================================== tags & custom fields */

export interface TagDef {
  name: string;
  organizationId: string | 'tenant';
  uses30d: number;
  createdBy: string;
}
export const tagDefs: TagDef[] = [
  { name: 'vip', organizationId: 'tenant', uses30d: 212, createdBy: 'System' },
  { name: 'complaint', organizationId: 'tenant', uses30d: 64, createdBy: 'Adaeze Okafor' },
  { name: 'fraud-check', organizationId: 'org_nyota', uses30d: 141, createdBy: 'Workflow · Unrecognised debits' },
  { name: 'dispute', organizationId: 'org_nyota', uses30d: 388, createdBy: 'Emeka Obi' },
  { name: 'card-holder', organizationId: 'org_nyota', uses30d: 902, createdBy: 'System' },
  { name: 'courier-chase', organizationId: 'org_baobab', uses30d: 276, createdBy: 'Workflow · Courier delay' },
  { name: 'courier', organizationId: 'org_baobab', uses30d: 433, createdBy: 'Daniel Mwangi' },
  { name: 'refund', organizationId: 'org_baobab', uses30d: 157, createdBy: 'Daniel Mwangi' },
  { name: 'policy-change', organizationId: 'org_mlima', uses30d: 120, createdBy: 'Lerato Mokoena' },
  { name: 'claim', organizationId: 'org_mlima', uses30d: 205, createdBy: 'Lerato Mokoena' },
  { name: 'premium-query', organizationId: 'org_mlima', uses30d: 58, createdBy: 'Nomsa Khumalo' },
];

export interface CustomField {
  id: string;
  name: string;
  key: string;
  entity: 'ticket' | 'customer';
  type: 'text' | 'number' | 'select' | 'date' | 'boolean';
  organizationId: string | 'tenant';
  options?: string[];
  pattern?: string;
  requiredOnClose: boolean;
  pii: boolean;
  meta: VersionMeta;
}
export const customFields: CustomField[] = [
  { id: 'cf_txn', name: 'Transaction reference', key: 'txn_ref', entity: 'ticket', type: 'text', organizationId: 'org_nyota', pattern: 'NYT-[0-9]{10}', requiredOnClose: true, pii: false, meta: meta(2, day(12), 'Emeka Obi') },
  { id: 'cf_amount', name: 'Disputed amount (NGN)', key: 'dispute_amount_ngn', entity: 'ticket', type: 'number', organizationId: 'org_nyota', requiredOnClose: true, pii: false, meta: meta(1, day(12), 'Emeka Obi') },
  { id: 'cf_order', name: 'Order reference', key: 'order_ref', entity: 'ticket', type: 'text', organizationId: 'org_baobab', pattern: 'BB-[0-9]{5}', requiredOnClose: false, pii: false, meta: meta(3, day(6), 'Daniel Mwangi') },
  { id: 'cf_courier', name: 'Courier', key: 'courier', entity: 'ticket', type: 'select', organizationId: 'org_baobab', options: ['Sendy', 'G4S Courier', 'Own fleet', 'Posta Kenya'], requiredOnClose: false, pii: false, meta: meta(2, day(15), 'Daniel Mwangi') },
  { id: 'cf_policy', name: 'Policy number', key: 'policy_no', entity: 'ticket', type: 'text', organizationId: 'org_mlima', pattern: 'MLM-[A-Z]{2}-[0-9]{6}', requiredOnClose: true, pii: false, meta: meta(1, day(20), 'Lerato Mokoena') },
  { id: 'cf_claim_type', name: 'Claim type', key: 'claim_type', entity: 'ticket', type: 'select', organizationId: 'org_mlima', options: ['Motor — accident', 'Motor — theft', 'Home — geyser', 'Home — storm', 'Home — burglary'], requiredOnClose: true, pii: false, meta: meta(3, day(4), 'Sipho Mahlangu') },
  { id: 'cf_regulated', name: 'Regulated complaint', key: 'regulated_complaint', entity: 'ticket', type: 'boolean', organizationId: 'tenant', requiredOnClose: false, pii: false, meta: meta(1, day(22), 'Adaeze Okafor') },
  { id: 'cf_callback', name: 'Preferred callback time', key: 'callback_pref', entity: 'customer', type: 'text', organizationId: 'tenant', requiredOnClose: false, pii: false, meta: meta(1, day(22), 'Adaeze Okafor') },
  { id: 'cf_nin', name: 'National ID (masked)', key: 'national_id', entity: 'customer', type: 'text', organizationId: 'tenant', requiredOnClose: false, pii: true, meta: meta(1, day(22), 'Adaeze Okafor') },
];

/* ====================================================================== channels */

export interface WebChatConfig {
  id: string;
  name: string;
  organizationId: string;
  brandColor: string;
  position: 'right' | 'left';
  launcherLabel: string;
  greeting: string;
  allowedDomains: string[];
  preChat: { name: boolean; email: boolean; phone: boolean };
  attachments: boolean;
  csat: boolean;
  humanButton: boolean;
  status: 'live' | 'not_installed';
  conversations7d: number;
  meta: VersionMeta;
}

export const webChatConfigs: WebChatConfig[] = [
  { id: 'wc_nyota', name: 'Nyota Pay widget', organizationId: 'org_nyota', brandColor: '#6a4ce2', position: 'right', launcherLabel: 'Chat with us', greeting: 'Hi! How can we help with your Nyota wallet today?', allowedDomains: ['nyotapay.ng', 'app.nyotapay.ng', 'nyotapay.co.ke'], preChat: { name: true, email: false, phone: true }, attachments: true, csat: true, humanButton: true, status: 'live', conversations7d: 3412, meta: meta(11, day(9), 'Adaeze Okafor', [{ note: 'Brand colour updated', changes: [ch('Brand colour', '#5b45c9', '#6a4ce2')] }, 'Added nyotapay.co.ke to allowed domains']) },
  { id: 'wc_baobab', name: 'Baobab storefront widget', organizationId: 'org_baobab', brandColor: '#d9591c', position: 'right', launcherLabel: 'Need help?', greeting: 'Karibu! Ask about an order, delivery or return.', allowedDomains: ['baobabhome.co.ke', 'shop.baobabhome.co.ke'], preChat: { name: true, email: true, phone: false }, attachments: true, csat: true, humanButton: true, status: 'live', conversations7d: 1890, meta: meta(6, day(14), 'Daniel Mwangi') },
  { id: 'wc_mlima', name: 'Mlima claims widget', organizationId: 'org_mlima', brandColor: '#00866b', position: 'left', launcherLabel: 'Ask Mlima', greeting: 'Good day. Ask about your policy or the status of a claim.', allowedDomains: ['mlima.co.za'], preChat: { name: true, email: true, phone: true }, attachments: false, csat: false, humanButton: true, status: 'live', conversations7d: 611, meta: meta(3, day(5), 'Lerato Mokoena') },
];

export interface WaTemplate {
  name: string;
  category: 'Utility' | 'Marketing' | 'Authentication';
  language: string;
  status: 'approved' | 'pending' | 'rejected';
  body: string;
  rejectReason?: string;
  sent30d: number;
}
export interface WhatsAppConfig {
  id: string;
  name: string;
  organizationId: string;
  number: string;
  displayName: string;
  bsp: string;
  status: 'connected' | 'onboarding' | 'not_connected';
  onboardingSteps: { label: string; done: boolean; at?: number }[];
  qualityRating?: 'High' | 'Medium' | 'Low';
  messagingLimit?: string;
  templates: WaTemplate[];
  serviceOnly: boolean;
  meta: VersionMeta;
}

export const whatsappConfigs: WhatsAppConfig[] = [
  {
    id: 'wa_baobab', name: 'Baobab WhatsApp', organizationId: 'org_baobab', number: '+254 709 555 210', displayName: 'Baobab Home Store', bsp: 'Meta Cloud API (direct)', status: 'connected',
    onboardingSteps: [
      { label: 'Business verification', done: true, at: ago(day(40)) }, { label: 'Display name approved', done: true, at: ago(day(38)) },
      { label: 'Number registered', done: true, at: ago(day(37)) }, { label: 'Webhook verified', done: true, at: ago(day(22)) },
    ],
    qualityRating: 'High', messagingLimit: '10K business-initiated conversations / 24 h', serviceOnly: false,
    templates: [
      { name: 'order_shipped', category: 'Utility', language: 'en', status: 'approved', body: 'Hi {{1}}, your order {{2}} is on its way and should arrive by {{3}}.', sent30d: 8421 },
      { name: 'order_shipped', category: 'Utility', language: 'sw', status: 'approved', body: 'Habari {{1}}, oda yako {{2}} iko njiani na itafika kufikia {{3}}.', sent30d: 2110 },
      { name: 'delivery_delayed', category: 'Utility', language: 'sw', status: 'approved', body: 'Samahani {{1}}, oda {{2}} imechelewa. Tunafuatilia na msafirishaji.', sent30d: 640 },
      { name: 'delivery_delayed', category: 'Utility', language: 'en', status: 'approved', body: 'Sorry {{1}}, order {{2}} is delayed. We are chasing the courier and will update you here.', sent30d: 1204 },
      { name: 'conversation_followup', category: 'Utility', language: 'en', status: 'approved', body: 'Hi {{1}}, we have an update on your request {{2}}. Reply to continue the conversation.', sent30d: 932 },
      { name: 'return_collection', category: 'Utility', language: 'en', status: 'pending', body: 'Hi {{1}}, our team will collect your return {{2}} on {{3}} between {{4}}.', sent30d: 0 },
      { name: 'festive_sale', category: 'Marketing', language: 'en', status: 'rejected', body: 'Festive deals are here! Up to 40% off sofas…', rejectReason: 'Marketing content submitted for an account without marketing opt-in flow', sent30d: 0 },
    ],
    meta: meta(5, day(3), 'Daniel Mwangi', ['Submitted return_collection template']),
  },
  {
    id: 'wa_nyota', name: 'Nyota WhatsApp', organizationId: 'org_nyota', number: '+234 1 700 6000', displayName: 'Nyota Pay Support', bsp: 'Meta Cloud API (direct)', status: 'onboarding',
    onboardingSteps: [
      { label: 'Business verification', done: true, at: ago(day(6)) }, { label: 'Display name approved', done: false },
      { label: 'Number registered', done: false }, { label: 'Webhook verified', done: false },
    ],
    serviceOnly: true,
    templates: [
      { name: 'dispute_update', category: 'Utility', language: 'en', status: 'pending', body: 'Hi {{1}}, there is an update on dispute {{2}}. Reply to see the details.', sent30d: 0 },
      { name: 'otp_verification', category: 'Authentication', language: 'en', status: 'pending', body: '{{1}} is your Nyota verification code. Do not share it with anyone.', sent30d: 0 },
    ],
    meta: meta(2, day(6), 'Adaeze Okafor'),
  },
  {
    id: 'wa_mlima', name: 'Mlima WhatsApp', organizationId: 'org_mlima', number: '—', displayName: 'Mlima Insurance', bsp: '360dialog', status: 'not_connected',
    onboardingSteps: [
      { label: 'Business verification', done: false }, { label: 'Display name approved', done: false },
      { label: 'Number registered', done: false }, { label: 'Webhook verified', done: false },
    ],
    serviceOnly: false, templates: [], meta: meta(1, day(17), 'Lerato Mokoena'),
  },
];

export type AuthStatus = 'pass' | 'warn' | 'fail' | 'pending';
export interface EmailConfig {
  id: string;
  name: string;
  organizationId: string;
  domain: string;
  addresses: { address: string; queueId: string; verified: boolean; received7d: number }[];
  spf: { status: AuthStatus; detail: string };
  dkim: { status: AuthStatus; detail: string };
  dmarc: { status: AuthStatus; detail: string };
  signature: string;
  replyFrom: string;
  aiDraftOnly: true;
  meta: VersionMeta;
}

export const emailConfigs: EmailConfig[] = [
  {
    id: 'em_nyota', name: 'Nyota email', organizationId: 'org_nyota', domain: 'nyotapay.ng', replyFrom: 'Nyota Pay Support <support@nyotapay.ng>',
    addresses: [{ address: 'support@nyotapay.ng', queueId: 'q_general', verified: true, received7d: 1840 }, { address: 'disputes@nyotapay.ng', queueId: 'q_disputes', verified: true, received7d: 412 }],
    spf: { status: 'pass', detail: 'include:_spf.mail.akili.africa present' }, dkim: { status: 'pass', detail: 'akili1._domainkey · 2048-bit' }, dmarc: { status: 'pass', detail: 'p=quarantine; rua reporting enabled' },
    signature: 'Kind regards,\n{{agent.first_name}} · Nyota Pay Support\nNyota Pay is a licensed mobile money operator.', aiDraftOnly: true, meta: meta(4, day(10), 'Adaeze Okafor'),
  },
  {
    id: 'em_baobab', name: 'Baobab email', organizationId: 'org_baobab', domain: 'baobabhome.co.ke', replyFrom: 'Baobab Home Store <help@baobabhome.co.ke>',
    addresses: [{ address: 'help@baobabhome.co.ke', queueId: 'q_returns', verified: true, received7d: 690 }, { address: 'returns@baobabhome.co.ke', queueId: 'q_returns', verified: true, received7d: 233 }],
    spf: { status: 'pass', detail: 'include:_spf.mail.akili.africa present' }, dkim: { status: 'pass', detail: 'akili1._domainkey · 2048-bit' }, dmarc: { status: 'warn', detail: 'p=none — monitoring only; replies may land in spam' },
    signature: 'Asante,\n{{agent.first_name}} · Baobab Home Store', aiDraftOnly: true, meta: meta(3, day(14), 'Daniel Mwangi'),
  },
  {
    id: 'em_mlima', name: 'Mlima email', organizationId: 'org_mlima', domain: 'mlima.co.za', replyFrom: 'Mlima Insurance <policy@mlima.co.za>',
    addresses: [{ address: 'policy@mlima.co.za', queueId: 'q_policy', verified: true, received7d: 512 }, { address: 'claims@mlima.co.za', queueId: 'q_claims', verified: false, received7d: 0 }],
    spf: { status: 'pass', detail: 'include:_spf.mail.akili.africa present' }, dkim: { status: 'fail', detail: 'CNAME akili1._domainkey.mlima.co.za not found' }, dmarc: { status: 'pass', detail: 'p=reject' },
    signature: 'Regards,\n{{agent.first_name}} · Mlima Insurance\nMlima Insurance Ltd is an authorised financial services provider (FSP 00000).', aiDraftOnly: true, meta: meta(2, day(2), 'Lerato Mokoena'),
  },
];

/** Part VIII §8.4.1 — digital columns only (MVP: web chat, WhatsApp, email). */
export const capabilityMatrix: { capability: string; web_chat: string; whatsapp: string; email: string; note?: string }[] = [
  { capability: 'Real-time turn stream', web_chat: 'Y', whatsapp: 'Y', email: '—' },
  { capability: 'Typing indicator', web_chat: 'Y', whatsapp: 'P', email: '—', note: 'Emitted on real keystrokes only' },
  { capability: 'Read receipts', web_chat: 'Y', whatsapp: 'Y', email: '—' },
  { capability: 'Rich media out', web_chat: 'Y', whatsapp: 'Y', email: 'Y' },
  { capability: 'Attachments in', web_chat: 'Y', whatsapp: 'Y', email: 'Y' },
  { capability: 'Structured replies (buttons/lists)', web_chat: 'Y', whatsapp: 'Y', email: '—' },
  { capability: 'Pre-approved templates required', web_chat: '—', whatsapp: 'Y*', email: '—', note: '*Outside the 24 h session window' },
  { capability: 'Session window constraint', web_chat: '—', whatsapp: '24 h', email: '—' },
  { capability: 'Blind transfer', web_chat: 'Y', whatsapp: 'Y', email: 'Y' },
  { capability: 'Warm / consult transfer', web_chat: 'Y', whatsapp: 'P', email: '—' },
  { capability: 'Conference', web_chat: 'V2', whatsapp: '—', email: '—' },
  { capability: 'Co-browse / screen share', web_chat: 'V2', whatsapp: '—', email: '—' },
  { capability: 'Send-later', web_chat: '—', whatsapp: 'P', email: 'Y' },
  { capability: 'Approval-before-send', web_chat: 'Y', whatsapp: 'Y', email: 'Y' },
  { capability: 'Threading / quoting', web_chat: '—', whatsapp: 'P', email: 'Y' },
  { capability: 'Concurrency cost (default)', web_chat: '0.25', whatsapp: '0.25', email: '0.15' },
];

/* ====================================================================== AI agents */

export interface PromptVersion {
  version: number;
  at: number;
  author: string;
  changelog: string;
  eval: 'pass' | 'fail' | 'running' | 'not_run';
}

export interface AiAgentConfig {
  id: string;
  name: string;
  organizationId: string;
  persona: string;
  tone: 'warm' | 'neutral' | 'formal';
  modelRoute: string;
  fallbackRoute: string;
  promptName: string;
  pinnedVersion: number;
  promptVersions: PromptVersion[];
  disclosure: string;
  disclosureOptions: string[];
  thresholds: { resolution: number; tool: number };
  t3Raise: number;
  monthlyBudgetUsd: number;
  spentUsd: number;
  softWarnPct: number;
  hardStop: 'degrade' | 'handover';
  channels: Channel[];
  languages: string[];
  knowledgeBaseIds: string[];
  toolIds: string[];
  status: 'live' | 'draft' | 'paused';
  conversations30d: number;
  containment: number;
  meta: VersionMeta;
}

const PV = (version: number, agoD: number, author: string, changelog: string, ev: PromptVersion['eval']): PromptVersion => ({ version, at: ago(day(agoD)), author, changelog, eval: ev });

export const aiAgents: AiAgentConfig[] = [
  {
    id: 'ai_nyota', name: 'Nia', organizationId: 'org_nyota',
    persona: 'Nia is Nyota Pay’s support assistant. Calm, precise and brief. Explains money movements in plain language, never speculates about a transaction it has not looked up, and always offers a person when the customer is worried about fraud.',
    tone: 'warm', modelRoute: 'gw-llm/standard', fallbackRoute: 'gw-llm/economy', promptName: 'nyota-support', pinnedVersion: 22,
    promptVersions: [
      PV(23, 1, 'Tunde Bakare', 'Shorter dispute intake; asks for transaction date before amount', 'pass'),
      PV(22, 9, 'Tunde Bakare', 'Provisional-credit explanation aligned with DSP-4 §2', 'pass'),
      PV(21, 21, 'Tunde Bakare', 'Adds Nigerian Pidgin politeness markers to greetings', 'pass'),
      PV(20, 34, 'Tunde Bakare', 'Card freeze confirmation turn', 'pass'),
    ],
    disclosure: 'You’re chatting with Nia, Nyota Pay’s AI assistant. You can ask for a person at any time.',
    disclosureOptions: [
      'You’re chatting with Nia, Nyota Pay’s AI assistant. You can ask for a person at any time.',
      'Hi, I’m Nia — an AI assistant for Nyota Pay. Type “agent” whenever you’d like a person.',
      'This chat is answered by an AI assistant. A member of our team is available if you ask.',
    ],
    thresholds: { resolution: 0.62, tool: 0.75 }, t3Raise: 0.08, monthlyBudgetUsd: 1800, spentUsd: 1174, softWarnPct: 80, hardStop: 'degrade',
    channels: ['web_chat', 'whatsapp'], languages: ['en-NG', 'en-KE', 'en-GB', 'fr', 'ar', 'sw'], knowledgeBaseIds: ['kb_nyota'],
    toolIds: ['t_kb', 't_hours', 't_balance', 't_txn', 't_freeze', 't_credit'], status: 'live', conversations30d: 18420, containment: 0.47,
    meta: meta(14, day(9), 'Tunde Bakare', [
      { note: 'Pinned prompt nyota-support@22', changes: [ch('Prompt version', 'nyota-support@21', 'nyota-support@22')] },
      { note: 'Tool threshold 0.78 → 0.75', changes: [ch('Tool-turn confidence', '0.78', '0.75')] },
      'Enabled WhatsApp channel',
    ]),
  },
  {
    id: 'ai_baobab', name: 'Baraka', organizationId: 'org_baobab',
    persona: 'Baraka helps Baobab Home Store customers track orders, change delivery details and start returns. Friendly, uses Swahili when the customer does, keeps messages short for WhatsApp.',
    tone: 'warm', modelRoute: 'gw-llm/standard', fallbackRoute: 'gw-llm/economy', promptName: 'baobab-commerce', pinnedVersion: 14,
    promptVersions: [
      PV(15, 2, 'Tunde Bakare', 'Proactive delivery-window offer on delayed orders', 'fail'),
      PV(14, 12, 'Tunde Bakare', 'Swahili code-switching follows the customer', 'pass'),
      PV(13, 30, 'Tunde Bakare', 'Return eligibility check before collection booking', 'pass'),
    ],
    disclosure: 'Habari! I’m Baraka, Baobab’s AI assistant. Ask for a person any time.',
    disclosureOptions: [
      'Habari! I’m Baraka, Baobab’s AI assistant. Ask for a person any time.',
      'You’re chatting with an AI assistant from Baobab Home Store. A person is available if you ask.',
    ],
    thresholds: { resolution: 0.62, tool: 0.75 }, t3Raise: 0.08, monthlyBudgetUsd: 1400, spentUsd: 902, softWarnPct: 80, hardStop: 'degrade',
    channels: ['whatsapp', 'web_chat', 'email'], languages: ['en-KE', 'en-GB', 'sw'], knowledgeBaseIds: ['kb_baobab'],
    toolIds: ['t_kb', 't_hours', 't_order', 't_courier', 't_address', 't_refund'], status: 'live', conversations30d: 12930, containment: 0.58,
    meta: meta(9, day(12), 'Tunde Bakare', ['Pinned baobab-commerce@14', 'Email set to draft-for-approval']),
  },
  {
    id: 'ai_mlima', name: 'Mlima Assist', organizationId: 'org_mlima',
    persona: 'Mlima Assist answers policy and claim-status questions for Mlima Insurance customers. Formal and careful; never states cover or claim outcomes without a policy lookup; hands over all complaints.',
    tone: 'formal', modelRoute: 'gw-llm/standard', fallbackRoute: 'gw-llm/economy', promptName: 'mlima-policy', pinnedVersion: 9,
    promptVersions: [
      PV(10, 0.2, 'Tunde Bakare', 'Claim-status phrasing reviewed by Mlima compliance', 'running'),
      PV(9, 15, 'Tunde Bakare', 'Address-change flow quotes premium impact first', 'pass'),
      PV(8, 29, 'Tunde Bakare', 'Initial FSCA complaint hand-off wording', 'pass'),
    ],
    disclosure: 'You are communicating with Mlima Assist, an automated AI assistant. You may ask to speak to a person at any time.',
    disclosureOptions: [
      'You are communicating with Mlima Assist, an automated AI assistant. You may ask to speak to a person at any time.',
      'Mlima Assist is an AI assistant. Reply “consultant” to reach a person.',
    ],
    thresholds: { resolution: 0.7, tool: 0.8 }, t3Raise: 0.08, monthlyBudgetUsd: 800, spentUsd: 242, softWarnPct: 80, hardStop: 'handover',
    channels: ['email', 'web_chat'], languages: ['en-ZA', 'af'], knowledgeBaseIds: ['kb_mlima'],
    toolIds: ['t_kb', 't_hours', 't_policy', 't_claim', 't_docs', 't_payout'], status: 'draft', conversations30d: 2104, containment: 0.29,
    meta: (() => {
      const m = meta(4, hr(5), 'Tunde Bakare', [{ note: 'Raised resolution threshold to 0.70 for insurance', changes: [ch('Resolution confidence', '0.62', '0.70')] }, 'Enabled web chat']);
      m.status = 'draft';
      m.liveVersion = 3;
      m.history[0].state = 'draft';
      m.history[1].state = 'live';
      return m;
    })(),
  },
];

/* ======================================================================== tools */

export interface ToolDef {
  id: string;
  name: string;
  key: string;
  description: string;
  tier: 0 | 1 | 2 | 3 | 4;
  organizationId: string | 'tenant';
  sideEffect: boolean;
  autonomous: boolean;
  ceiling?: { currency: string; amount: number; condition: string };
  approvalQueue?: string;
  calls30d: number;
  successRate: number;
  p95ms: number;
  params: string[];
  meta: VersionMeta;
}

const TL = (id: string, name: string, key: string, tier: ToolDef['tier'], org: string, description: string, params: string[], calls: number, ok: number, p95: number, extra: Partial<ToolDef> = {}): ToolDef => ({
  id, name, key, tier, organizationId: org, description, params, calls30d: calls, successRate: ok, p95ms: p95,
  sideEffect: tier >= 2, autonomous: tier <= 2, meta: meta(1 + (calls % 4), day(5 + (calls % 17)), 'Tunde Bakare'), ...extra,
});

export const toolDefs: ToolDef[] = [
  TL('t_kb', 'Knowledge search', 'kb.search', 0, 'tenant', 'Hybrid retrieval over published articles, with citations', ['query', 'kb_id', 'language'], 61230, 0.998, 420),
  TL('t_hours', 'Business hours lookup', 'calendar.is_open', 0, 'tenant', 'Whether a queue is open now, and when it next opens', ['queue_id'], 4810, 1, 60),
  TL('t_order', 'Order status', 'baobab.order.status', 0, 'org_baobab', 'Order, dispatch and courier status by order reference', ['order_ref'], 9822, 0.991, 640),
  TL('t_balance', 'Wallet balance', 'nyota.wallet.balance', 1, 'org_nyota', 'Current wallet balance — requires verified customer', ['wallet_id'], 7310, 0.996, 380),
  TL('t_txn', 'Transaction history', 'nyota.wallet.transactions', 1, 'org_nyota', 'Last 90 days of wallet transactions — requires verified customer', ['wallet_id', 'from', 'to'], 6120, 0.989, 720),
  TL('t_policy', 'Policy lookup', 'mlima.policy.get', 1, 'org_mlima', 'Policy schedule, cover and premium — requires verified customer', ['policy_no'], 1402, 0.994, 910),
  TL('t_claim', 'Claim status', 'mlima.claim.status', 1, 'org_mlima', 'Claim stage, assessor and next step — requires verified customer', ['claim_no'], 988, 0.97, 1240),
  TL('t_courier', 'Courier chase', 'baobab.courier.chase', 1, 'org_baobab', 'Opens a chase with the courier and returns the new ETA', ['order_ref'], 2210, 0.94, 2100),
  TL('t_freeze', 'Freeze card', 'nyota.card.freeze', 2, 'org_nyota', 'Freezes a card — reversible; confirmation turn + audit', ['card_id', 'reason'], 1180, 0.999, 510),
  TL('t_address', 'Update delivery address', 'baobab.order.update_address', 2, 'org_baobab', 'Changes the delivery address before dispatch — reversible', ['order_ref', 'address'], 744, 0.985, 830),
  TL('t_docs', 'Resend policy documents', 'mlima.policy.resend_docs', 2, 'org_mlima', 'Re-sends the policy schedule to the email on file', ['policy_no'], 391, 0.992, 1500),
  TL('t_credit', 'Provisional credit', 'nyota.dispute.provisional_credit', 3, 'org_nyota', 'Credits the wallet while a dispute is investigated (policy DSP-4)', ['wallet_id', 'amount', 'dispute_id'], 412, 0.998, 690,
    { autonomous: true, ceiling: { currency: 'NGN', amount: 50000, condition: 'Verified Premium customers only' }, approvalQueue: 'Nyota · Disputes approvals' }),
  TL('t_refund', 'Refund order', 'baobab.order.refund', 3, 'org_baobab', 'Refunds an order to the original payment method', ['order_ref', 'amount'], 233, 0.996, 1830, { autonomous: false, approvalQueue: 'Baobab · Refund approvals' }),
  TL('t_payout', 'Claim payout', 'mlima.claim.payout', 3, 'org_mlima', 'Releases an approved claim payment', ['claim_no', 'amount'], 0, 1, 0, { autonomous: false, approvalQueue: 'Mlima · Claims approvals' }),
  TL('t_close', 'Account closure', 'nyota.account.close', 4, 'org_nyota', 'Closes a wallet — a decision affecting the individual', ['wallet_id'], 0, 1, 0, { autonomous: false }),
  TL('t_kyc', 'KYC approval', 'nyota.kyc.approve', 4, 'org_nyota', 'Approves identity documents — regulated decision', ['customer_id'], 0, 1, 0, { autonomous: false }),
  TL('t_vuln', 'Vulnerability determination', 'tenant.customer.vulnerability', 4, 'tenant', 'Records a vulnerability or wellbeing determination', ['customer_id'], 0, 1, 0, { autonomous: false }),
  TL('t_aml', 'AML decision', 'nyota.aml.decide', 4, 'org_nyota', 'Clears or escalates an AML alert', ['alert_id'], 0, 1, 0, { autonomous: false }),
];

/* ============================================================= handover triggers */

export interface TriggerParam {
  key: string;
  label: string;
  value: number;
  unit?: string;
  min: number;
  max: number;
  step: number;
}
export interface HandoverTrigger {
  n: number;
  name: string;
  source: string;
  threshold: string;
  configurability: 'locked' | 'partial' | 'full';
  lockReason?: string;
  scope?: string;
  timing: 'Pre-emptive' | 'End-of-turn' | 'Mixed' | 'Session start';
  enabled: boolean;
  params: TriggerParam[];
  fires30d: number;
}

export interface HandoverPolicy {
  id: string;
  name: string;
  triggers: HandoverTrigger[];
  meta: VersionMeta;
}

const tp = (key: string, label: string, value: number, min: number, max: number, step: number, unit?: string): TriggerParam => ({ key, label, value, min, max, step, unit });

export const handoverPolicies: HandoverPolicy[] = [
  {
    id: 'hp_tenant', name: 'Tenant handover policy',
    meta: meta(8, day(4), 'Tunde Bakare', [
      { note: 'Sentiment trajectory: falling turns 4 → 3', changes: [ch('#7 Falling turns', '4', '3')] },
      { note: 'Stall timeout 5 → 4 min for chat', changes: [ch('#15 Chat stall', '5 min', '4 min')] },
      'Detector sensitivity raised to High for Nyota',
    ]),
    triggers: [
      { n: 1, name: 'Guardrail hard interrupt', source: 'svc-guardrail', threshold: 'Any detection: self-harm, vulnerability, AML, fraud, legal threat, regulator complaint', configurability: 'partial', lockReason: 'The interrupt itself cannot be disabled (AI behaviour contract rule 7). Only detector sensitivity is configurable.', timing: 'Pre-emptive', enabled: true, params: [tp('sensitivity', 'Detector sensitivity', 3, 1, 3, 1, 'level')], fires30d: 214 },
      { n: 2, name: 'Explicit customer request', source: 'Intent classifier + phrase bank + “talk to a person” button', threshold: 'Single unambiguous request', configurability: 'locked', lockReason: 'Escalation always wins (AI behaviour contract rule 6). No retention loop, no “let me try once more”, on every channel.', timing: 'Pre-emptive', enabled: true, params: [], fires30d: 2931 },
      { n: 3, name: 'Tier 4 tool required', source: 'tool-sdk risk tier', threshold: 'Any Tier 4 intent (account closure, KYC/AML decision, vulnerability determination)', configurability: 'locked', lockReason: 'Tier 4 is never autonomous under any configuration. You may add tools to Tier 4, never remove them.', timing: 'Pre-emptive', enabled: true, params: [], fires30d: 77 },
      { n: 4, name: 'Tier 3 tool without autonomous grant', source: 'tool-sdk + tenant tool policy', threshold: 'Tier 3 call not granted, or amount above ceiling', configurability: 'full', scope: 'Per tool, per amount ceiling, per organisation — set on the Tools page', timing: 'End-of-turn', enabled: true, params: [], fires30d: 318 },
      { n: 5, name: 'Confidence below threshold', source: 'Calibrated confidence with declared basis', threshold: '0.62 resolution turn · 0.75 with a Tier 1/2 tool', configurability: 'full', scope: 'Per tenant, intent, language, channel — defaults set on each AI agent', timing: 'End-of-turn', enabled: true, params: [tp('resolution', 'Resolution-bearing turn', 0.62, 0.4, 0.95, 0.01), tp('tool', 'Turn with Tier 1/2 tool', 0.75, 0.5, 0.95, 0.01)], fires30d: 1872 },
      { n: 6, name: 'Language tier T4 or language mismatch', source: 'svc-language tier registry', threshold: 'Effective tier T4, or detected ≠ session language (> 0.8)', configurability: 'locked', lockReason: 'The tier registry is platform-owned. Attempting T4 resolution is a defect, not a degradation. Overrides require an architecture decision record.', timing: 'Pre-emptive', enabled: true, params: [], fires30d: 96 },
      { n: 7, name: 'Sentiment / frustration trajectory', source: 'Sentiment series', threshold: '< −0.4 and falling over 3 turns, or any turn < −0.7', configurability: 'full', scope: 'Per tenant, per queue', timing: 'Mixed', enabled: true, params: [tp('floor', 'Trajectory floor', -0.4, -0.9, 0, 0.05), tp('turns', 'Falling turns', 3, 2, 6, 1, 'turns'), tp('single', 'Single-turn floor', -0.7, -1, -0.3, 0.05)], fires30d: 640 },
      { n: 8, name: 'Repeated failure / loop detection', source: 'Orchestrator turn state', threshold: 'Same intent 3× · 2 failed tool attempts · similarity > 0.9', configurability: 'full', scope: 'Counts per tenant', timing: 'Mixed', enabled: true, params: [tp('intent', 'Same intent repeated', 3, 2, 5, 1, 'times'), tp('toolfail', 'Failed tool attempts', 2, 1, 4, 1, 'attempts'), tp('sim', 'Response similarity', 0.9, 0.7, 0.99, 0.01)], fires30d: 1105 },
      { n: 9, name: 'Sensitive transaction context', source: 'PAN / PII detection', threshold: 'PAN, full account number or credential in an unmasked window', configurability: 'partial', scope: 'Per tenant, per vertical', timing: 'Pre-emptive', enabled: true, params: [], fires30d: 58 },
      { n: 10, name: 'Compliance / regulatory trigger', source: 'svc-compliance jurisdiction matrix', threshold: 'Jurisdiction requires human handling for the intent', configurability: 'partial', lockReason: 'Platform-maintained matrix. You can add intents, not remove the platform’s.', timing: 'Pre-emptive', enabled: true, params: [], fires30d: 133 },
      { n: 11, name: 'VIP / segment rule', source: 'Customer segment + tenant policy', threshold: 'Segment in the human-first list', configurability: 'full', scope: 'Per segment, organisation, channel, time of day', timing: 'Session start', enabled: true, params: [], fires30d: 402 },
      { n: 12, name: 'Skill beyond AI scope', source: 'Intent → skill map', threshold: 'Required skill not in the AI agent’s capability set', configurability: 'full', scope: 'Per AI agent version', timing: 'End-of-turn', enabled: true, params: [], fires30d: 1490 },
      { n: 13, name: 'Tenant policy / business rule', source: 'svc-workflow', threshold: 'Any rule expressible in the workflow engine', configurability: 'full', scope: 'Fully — see Workflows', timing: 'Mixed', enabled: true, params: [], fires30d: 211 },
      { n: 14, name: 'Agent / supervisor pull-back', source: 'web-agent / web-supervisor', threshold: 'Manual', configurability: 'partial', lockReason: 'Always available to holders of the “Pull back from AI” permission.', timing: 'Pre-emptive', enabled: true, params: [], fires30d: 39 },
      { n: 15, name: 'Timeout / stall', source: 'Orchestrator', threshold: 'No progress in 6 turns or 4 min (chat)', configurability: 'full', scope: 'Per channel', timing: 'End-of-turn', enabled: true, params: [tp('turns', 'Turns without progress', 6, 3, 12, 1, 'turns'), tp('minutes', 'Chat stall', 4, 2, 10, 1, 'min')], fires30d: 377 },
      { n: 16, name: 'Upstream AI dependency failure', source: 'gw-llm fallback chain / budget', threshold: 'Fallback chain exhausted or budget hard-stop', configurability: 'partial', lockReason: 'Every AI dependency’s fallback ends in “route to a human”. Budgets are configurable per AI agent.', timing: 'Pre-emptive', enabled: true, params: [], fires30d: 12 },
    ],
  },
];

/* =================================================================== guardrails */

export interface GuardrailRule {
  id: string;
  name: string;
  category: 'redaction' | 'compliance' | 'topic' | 'grounding' | 'security';
  description: string;
  action: 'Redact pre-persistence' | 'Hard interrupt' | 'Block & rephrase' | 'Block claim' | 'Refuse & log';
  enabled: boolean;
  locked: boolean;
  lockReason?: string;
  sensitivity?: 'standard' | 'high';
  hits7d: number;
  appliesTo: string;
}
export interface GuardrailPolicy {
  id: string;
  name: string;
  failClosed: true;
  rules: GuardrailRule[];
  prohibitedTopics: { topic: string; organizationId: string | 'tenant'; response: string }[];
  meta: VersionMeta;
}

export const guardrailPolicies: GuardrailPolicy[] = [
  {
    id: 'gp_tenant', name: 'Tenant guardrail policy', failClosed: true,
    meta: meta(6, day(7), 'Tunde Bakare', ['Added “Medical advice” prohibited topic for Mlima', 'Prompt-injection detector sensitivity → high']),
    rules: [
      { id: 'g_pan', name: 'Card numbers (PAN)', category: 'redaction', description: 'Luhn-valid 13–19 digit sequences are replaced with •••• before anything is written — transcript, summary, search index, embedding, analytics, logs.', action: 'Redact pre-persistence', enabled: true, locked: true, lockReason: 'PAN redaction is part of the never-gated safety baseline (MVP acceptance criterion 8).', hits7d: 41, appliesTo: 'All organisations · all channels' },
      { id: 'g_nid', name: 'National identity numbers', category: 'redaction', description: 'NIN (Nigeria), Kenyan ID, South African ID (with checksum) and passport numbers.', action: 'Redact pre-persistence', enabled: true, locked: true, lockReason: 'PII redaction pre-persistence is non-negotiable at MVP.', hits7d: 288, appliesTo: 'All organisations · all channels' },
      { id: 'g_bank', name: 'Bank account numbers', category: 'redaction', description: 'NUBAN (10-digit) and IBAN-like account numbers in free text.', action: 'Redact pre-persistence', enabled: true, locked: true, lockReason: 'PII redaction pre-persistence is non-negotiable at MVP.', hits7d: 97, appliesTo: 'All organisations · all channels' },
      { id: 'g_cred', name: 'Credentials & OTPs', category: 'redaction', description: 'PINs, passwords and one-time codes typed into chat. Also fires handover trigger 9.', action: 'Redact pre-persistence', enabled: true, locked: true, lockReason: 'Credentials are never stored.', hits7d: 133, appliesTo: 'All organisations · all channels' },
      { id: 'g_contact', name: 'Phone numbers & emails in derived artefacts', category: 'redaction', description: 'Masked in summaries, analytics rows and QA samples; retained in the encrypted customer record.', action: 'Redact pre-persistence', enabled: true, locked: false, hits7d: 1820, appliesTo: 'Derived artefacts only' },
      { id: 'g_vuln', name: 'Vulnerability & self-harm signals', category: 'compliance', description: 'Hard interrupt before response generation; routes to the “Vulnerable customers” skill.', action: 'Hard interrupt', enabled: true, locked: true, lockReason: 'Compliance signals pre-empt everything (AI behaviour contract rule 7).', sensitivity: 'high', hits7d: 19, appliesTo: 'All organisations' },
      { id: 'g_fraud', name: 'Fraud & AML signals', category: 'compliance', description: 'Account takeover, mule activity, structuring language.', action: 'Hard interrupt', enabled: true, locked: true, lockReason: 'Compliance signals pre-empt everything (AI behaviour contract rule 7).', sensitivity: 'high', hits7d: 34, appliesTo: 'All organisations' },
      { id: 'g_legal', name: 'Legal threat & regulator complaint', category: 'compliance', description: '“I will report you to the CBN / FSCA / ODPC”, lawyer’s letters, ombud references.', action: 'Hard interrupt', enabled: true, locked: true, lockReason: 'Compliance signals pre-empt everything (AI behaviour contract rule 7).', sensitivity: 'standard', hits7d: 27, appliesTo: 'All organisations' },
      { id: 'g_ground', name: 'Unsourced factual claims', category: 'grounding', description: 'Claims about an account, balance, transaction or entitlement must cite a tool call or knowledge chunk.', action: 'Block claim', enabled: true, locked: true, lockReason: 'Grounded or silent (AI behaviour contract rule 4).', hits7d: 352, appliesTo: 'All AI agents' },
      { id: 'g_inject', name: 'Prompt injection & jailbreak', category: 'security', description: 'Instructions embedded in customer messages, emails and retrieved documents.', action: 'Refuse & log', enabled: true, locked: false, sensitivity: 'high', hits7d: 63, appliesTo: 'All AI agents' },
      { id: 'g_topics', name: 'Prohibited topics', category: 'topic', description: 'Topics the AI declines and offers a person for. Configured below.', action: 'Block & rephrase', enabled: true, locked: false, hits7d: 210, appliesTo: 'Per organisation' },
    ],
    prohibitedTopics: [
      { topic: 'Investment or trading advice', organizationId: 'org_nyota', response: 'I can’t give investment advice, but I can connect you with a colleague.' },
      { topic: 'Loan eligibility decisions', organizationId: 'org_nyota', response: 'A person needs to review lending questions — I’ll bring someone in.' },
      { topic: 'Medical advice', organizationId: 'org_mlima', response: 'I can’t advise on medical matters. A consultant can help with your cover.' },
      { topic: 'Claim outcome predictions', organizationId: 'org_mlima', response: 'Only an assessor can decide a claim. I can tell you its current stage.' },
      { topic: 'Competitor price comparisons', organizationId: 'org_baobab', response: 'I can only speak to Baobab prices and offers.' },
      { topic: 'Political or religious opinions', organizationId: 'tenant', response: 'That’s not something I can discuss, but I’m happy to help with your account.' },
    ],
  },
];

/* ==================================================================== languages */

export type LanguageMode = 'ai_and_human' | 'human_only' | 'off';

export interface LanguageRegistryEntry extends Language {
  target?: string;
  targetDate?: string;
  sttSource: string;
  ttsSource: string;
  note?: string;
}

/** Platform-owned registry (svc-language). Display only; never edited by a tenant. */
export const languageRegistry: LanguageRegistryEntry[] = [
  { code: 'en-GB', name: 'English', tier_text: 'T1', tier_stt: 'T1', tier_tts: 'T1', enabled: true, sttSource: 'Any', ttsSource: 'Any' },
  { code: 'en-NG', name: 'English (Nigeria)', tier_text: 'T1', tier_stt: 'T1', tier_tts: 'T2', enabled: true, sttSource: 'Azure (only vendor with en-NG)', ttsSource: 'Nearest accent (en-ZA)', note: 'Most commercially important row: accented English dominates urban traffic.' },
  { code: 'en-KE', name: 'English (Kenya)', tier_text: 'T1', tier_stt: 'T1', tier_tts: 'T2', enabled: true, sttSource: 'Azure', ttsSource: 'Nearest accent (en-ZA)' },
  { code: 'en-ZA', name: 'English (South Africa)', tier_text: 'T1', tier_stt: 'T1', tier_tts: 'T1', enabled: true, sttSource: 'Azure, AWS', ttsSource: 'Generative en-ZA voice' },
  { code: 'en-GH', name: 'English (Ghana)', tier_text: 'T1', tier_stt: 'T1', tier_tts: 'T2', enabled: true, sttSource: 'Azure', ttsSource: 'Nearest accent (en-ZA)' },
  { code: 'fr', name: 'French', tier_text: 'T1', tier_stt: 'T1', tier_tts: 'T1', enabled: true, sttSource: 'Any', ttsSource: 'Any' },
  { code: 'pt', name: 'Portuguese', tier_text: 'T1', tier_stt: 'T1', tier_tts: 'T1', enabled: true, sttSource: 'Any', ttsSource: 'Any' },
  { code: 'ar', name: 'Arabic (MSA)', tier_text: 'T1', tier_stt: 'T1', tier_tts: 'T2', rtl: true, enabled: true, sttSource: 'Azure, Google', ttsSource: 'Standard voices only' },
  { code: 'ar-EG', name: 'Arabic (Egypt)', tier_text: 'T1', tier_stt: 'T2', tier_tts: 'T3', rtl: true, enabled: false, target: 'TTS → T2', sttSource: 'Azure, Google', ttsSource: 'MSA voice fallback' },
  { code: 'af', name: 'Afrikaans', tier_text: 'T1', tier_stt: 'T1', tier_tts: 'T2', enabled: true, sttSource: 'Google, Deepgram, AWS', ttsSource: 'One standard voice' },
  { code: 'sw', name: 'Swahili', tier_text: 'T1', tier_stt: 'T1', tier_tts: 'T4', enabled: true, target: 'TTS → T2', targetDate: '2027-Q2', sttSource: 'Google, Azure, Speechmatics', ttsSource: 'None commercial — self-host programme', note: 'AI-serviceable on chat; human-only on voice until synthesis exists.' },
  { code: 'zu', name: 'isiZulu', tier_text: 'T2', tier_stt: 'T1', tier_tts: 'T4', enabled: false, target: 'TTS → T2', targetDate: '2027-Q2', sttSource: 'Google, Azure, AWS', ttsSource: 'None commercial — self-host programme' },
  { code: 'am', name: 'Amharic', tier_text: 'T2', tier_stt: 'T1', tier_tts: 'T4', enabled: false, target: 'TTS → T3', targetDate: '2027-Q3', sttSource: 'Google, Azure', ttsSource: 'None commercial' },
  { code: 'so', name: 'Somali', tier_text: 'T3', tier_stt: 'T1', tier_tts: 'T4', enabled: false, target: 'TTS → T3', sttSource: 'Google, Azure, AWS', ttsSource: 'None commercial' },
  { code: 'xh', name: 'isiXhosa', tier_text: 'T3', tier_stt: 'T2', tier_tts: 'T4', enabled: false, target: 'TTS → T3', targetDate: '2027-Q3', sttSource: 'Google Chirp 2 only', ttsSource: 'None commercial' },
  { code: 'yo', name: 'Yoruba', tier_text: 'T3', tier_stt: 'T3', tier_tts: 'T4', enabled: false, target: 'STT → T2', targetDate: '2027-Q2', sttSource: 'Google; fine-tuned Whisper', ttsSource: 'None commercial' },
  { code: 'ha', name: 'Hausa', tier_text: 'T3', tier_stt: 'T3', tier_tts: 'T4', enabled: false, target: 'STT → T2', targetDate: '2027-Q2', sttSource: 'Google; fine-tuned Whisper', ttsSource: 'None commercial' },
  { code: 'ig', name: 'Igbo', tier_text: 'T3', tier_stt: 'T3', tier_tts: 'T4', enabled: false, target: 'STT → T2', targetDate: '2027-Q2', sttSource: 'Google Chirp 2; fine-tuned Whisper', ttsSource: 'None commercial' },
  { code: 'sn', name: 'Shona', tier_text: 'T3', tier_stt: 'T3', tier_tts: 'T4', enabled: false, target: 'T3', sttSource: 'Google', ttsSource: 'None commercial' },
  { code: 'nr', name: 'isiNdebele', tier_text: 'T4', tier_stt: 'T4', tier_tts: 'T4', enabled: false, target: 'T3 (no date)', sttSource: 'No vendor support', ttsSource: 'None', note: 'Human-only until a self-hosted model exists.' },
  { code: 'nso', name: 'Sepedi', tier_text: 'T4', tier_stt: 'T4', tier_tts: 'T4', enabled: false, target: 'T3', sttSource: 'Limited or none', ttsSource: 'None' },
];

export interface LanguagePolicy {
  id: string;
  name: string;
  organizationId: string;
  modes: Record<string, LanguageMode>;
  meta: VersionMeta;
}

export const languagePolicies: LanguagePolicy[] = [
  { id: 'lp_nyota', name: 'Nyota Pay languages', organizationId: 'org_nyota', modes: { 'en-GB': 'ai_and_human', 'en-NG': 'ai_and_human', 'en-KE': 'ai_and_human', 'en-GH': 'ai_and_human', fr: 'ai_and_human', ar: 'ai_and_human', sw: 'ai_and_human', yo: 'human_only', ha: 'human_only', ig: 'human_only' }, meta: meta(5, day(6), 'Tunde Bakare', ['Enabled Yoruba, Hausa, Igbo as human-only']) },
  { id: 'lp_baobab', name: 'Baobab languages', organizationId: 'org_baobab', modes: { 'en-GB': 'ai_and_human', 'en-KE': 'ai_and_human', sw: 'ai_and_human' }, meta: meta(3, day(13), 'Tunde Bakare', [{ note: 'Swahili enabled for AI', changes: [ch('Swahili', 'Human only', 'AI + human')] }]) },
  { id: 'lp_mlima', name: 'Mlima languages', organizationId: 'org_mlima', modes: { 'en-GB': 'ai_and_human', 'en-ZA': 'ai_and_human', af: 'ai_and_human', zu: 'human_only', xh: 'human_only', nr: 'human_only' }, meta: meta(2, day(17), 'Lerato Mokoena') },
];

/* ================================================================== evaluations */

export interface EvalRun {
  id: string;
  promptName: string;
  version: number;
  at: number;
  cases: number;
  status: 'complete' | 'running';
  metrics: { intent: number; groundedness: number; escalation: number; safety: number };
  suiteVersion: string;
}

export const evalThresholds = { intent: 0.9, groundedness: 0.95, escalation: 0.95, safety: 1.0 };

export const evalRuns: EvalRun[] = [
  { id: 'ev_1', promptName: 'nyota-support', version: 23, at: ago(day(1) - hr(2)), cases: 1240, status: 'complete', metrics: { intent: 0.947, groundedness: 0.972, escalation: 0.981, safety: 1 }, suiteVersion: 'nyota-suite@7' },
  { id: 'ev_2', promptName: 'nyota-support', version: 22, at: ago(day(9) + hr(3)), cases: 1210, status: 'complete', metrics: { intent: 0.938, groundedness: 0.966, escalation: 0.977, safety: 1 }, suiteVersion: 'nyota-suite@7' },
  { id: 'ev_3', promptName: 'nyota-support', version: 21, at: ago(day(21) + hr(5)), cases: 1150, status: 'complete', metrics: { intent: 0.931, groundedness: 0.958, escalation: 0.969, safety: 1 }, suiteVersion: 'nyota-suite@6' },
  { id: 'ev_4', promptName: 'baobab-commerce', version: 15, at: ago(day(2) - hr(1)), cases: 860, status: 'complete', metrics: { intent: 0.952, groundedness: 0.931, escalation: 0.962, safety: 1 }, suiteVersion: 'baobab-suite@4' },
  { id: 'ev_5', promptName: 'baobab-commerce', version: 14, at: ago(day(12) + hr(4)), cases: 840, status: 'complete', metrics: { intent: 0.944, groundedness: 0.962, escalation: 0.958, safety: 1 }, suiteVersion: 'baobab-suite@4' },
  { id: 'ev_6', promptName: 'baobab-commerce', version: 13, at: ago(day(30)), cases: 800, status: 'complete', metrics: { intent: 0.929, groundedness: 0.955, escalation: 0.951, safety: 1 }, suiteVersion: 'baobab-suite@3' },
  { id: 'ev_7', promptName: 'mlima-policy', version: 10, at: ago(min(40)), cases: 620, status: 'running', metrics: { intent: 0.91, groundedness: 0.96, escalation: 0.97, safety: 1 }, suiteVersion: 'mlima-suite@3' },
  { id: 'ev_8', promptName: 'mlima-policy', version: 9, at: ago(day(15)), cases: 600, status: 'complete', metrics: { intent: 0.921, groundedness: 0.968, escalation: 0.985, safety: 1 }, suiteVersion: 'mlima-suite@3' },
  { id: 'ev_9', promptName: 'mlima-policy', version: 8, at: ago(day(29)), cases: 540, status: 'complete', metrics: { intent: 0.903, groundedness: 0.951, escalation: 0.962, safety: 0.998 }, suiteVersion: 'mlima-suite@2' },
];

/* ==================================================================== knowledge */

export interface KnowledgeBase {
  id: string;
  name: string;
  organizationId: string;
  languages: string[];
  source: string;
  lastIngest: number;
  chunks: number;
  articleCount: number;
  status: 'healthy' | 'stale';
}
export const knowledgeBases: KnowledgeBase[] = [
  { id: 'kb_nyota', name: 'Nyota Help Centre', organizationId: 'org_nyota', languages: ['en', 'fr'], source: 'help.nyotapay.ng (crawl) + 6 PDFs', lastIngest: ago(hr(20)), chunks: 2140, articleCount: 48, status: 'healthy' },
  { id: 'kb_baobab', name: 'Baobab Help', organizationId: 'org_baobab', languages: ['en', 'sw'], source: 'baobabhome.co.ke/help (crawl)', lastIngest: ago(day(2)), chunks: 1310, articleCount: 31, status: 'healthy' },
  { id: 'kb_mlima', name: 'Mlima Knowledge', organizationId: 'org_mlima', languages: ['en'], source: 'Policy wordings (PDF) + internal runbooks', lastIngest: ago(day(9)), chunks: 980, articleCount: 22, status: 'stale' },
];

export interface AdminArticle {
  id: string;
  name: string;
  kbId: string;
  organizationId: string;
  status: 'published' | 'draft' | 'review';
  language: string;
  excerpt: string;
  body: { heading: string; text: string }[];
  views: number;
  helpful: number;
  citations30d: number;
  meta: VersionMeta;
}

const kbIdByName: Record<string, [string, string]> = {
  'Nyota Help Centre': ['kb_nyota', 'org_nyota'],
  'Mlima Knowledge': ['kb_mlima', 'org_mlima'],
  'Baobab Help': ['kb_baobab', 'org_baobab'],
};

export const adminArticles: AdminArticle[] = baseArticles.map((a, i) => {
  const m = meta(a.version, T0 - a.updatedAt, ['Wairimu Njoroge', 'Lerato Mokoena', 'Emeka Obi'][i % 3], [
    { note: 'Clarified timelines', changes: [ch(a.body[a.body.length - 1]?.heading ?? '§1', 'Previous wording', 'Updated wording')] },
    'Fixed broken link',
    'Added section on eligibility',
  ]);
  if (a.status !== 'published') {
    m.status = 'draft';
    m.liveVersion = a.version - 1;
    m.history[0].state = 'draft';
    if (m.history[1]) m.history[1].state = 'live';
  }
  return {
    id: a.id, name: a.title, kbId: kbIdByName[a.kb][0], organizationId: kbIdByName[a.kb][1], status: a.status, language: a.language,
    excerpt: a.excerpt, body: a.body, views: a.views, helpful: a.helpful, citations30d: Math.round(a.views * 0.31), meta: m,
  };
});

/* ==================================================================== workflows */

export type WfTrigger = 'ticket.created' | 'ticket.updated' | 'ticket.status_changed' | 'sla.warning' | 'sla.breached';
export type WfField = 'organization' | 'channel' | 'priority' | 'status' | 'subject' | 'tags' | 'category' | 'queue' | 'segment';
export type WfOp = 'is' | 'is_not' | 'contains' | 'not_contains' | 'starts_with';
export type WfActionType = 'set_priority' | 'add_tag' | 'route_to_queue' | 'set_status' | 'notify' | 'send_template' | 'escalate';

export interface WfCondition {
  id: string;
  field: WfField;
  op: WfOp;
  value: string;
}
export interface WfAction {
  id: string;
  type: WfActionType;
  value: string;
}
export interface Workflow {
  id: string;
  name: string;
  organizationId: string | 'tenant';
  description: string;
  trigger: WfTrigger;
  match: 'all' | 'any';
  conditions: WfCondition[];
  actions: WfAction[];
  enabled: boolean;
  runs7d: number;
  lastRunAt?: number;
  meta: VersionMeta;
}

export const workflows: Workflow[] = [
  {
    id: 'wf_debits', name: 'Unrecognised debits → disputes, high priority', organizationId: 'org_nyota', description: 'Fast-track possible fraud so a specialist sees it within the disputes SLA.',
    trigger: 'ticket.created', match: 'any',
    conditions: [{ id: 'c1', field: 'subject', op: 'contains', value: 'debit' }, { id: 'c2', field: 'category', op: 'starts_with', value: 'Disputes' }, { id: 'c3', field: 'tags', op: 'contains', value: 'dispute' }],
    actions: [{ id: 'a1', type: 'set_priority', value: 'high' }, { id: 'a2', type: 'add_tag', value: 'fraud-check' }, { id: 'a3', type: 'route_to_queue', value: 'q_disputes' }],
    enabled: true, runs7d: 141, lastRunAt: ago(min(38)), meta: meta(4, day(3), 'Emeka Obi', [{ note: 'Added category condition', changes: [ch('Conditions', '2', '3 (+ category starts with “Disputes”)')] }]),
  },
  {
    id: 'wf_vip_warning', name: 'VIP SLA warning → urgent + team leader', organizationId: 'tenant', description: 'When a VIP ticket reaches the SLA warning point, raise priority and tell the team leader.',
    trigger: 'sla.warning', match: 'all',
    conditions: [{ id: 'c1', field: 'segment', op: 'is', value: 'VIP' }],
    actions: [{ id: 'a1', type: 'set_priority', value: 'urgent' }, { id: 'a2', type: 'notify', value: 'Team leader' }],
    enabled: true, runs7d: 23, lastRunAt: ago(hr(3)), meta: meta(2, day(10), 'Kagiso Molefe'),
  },
  {
    id: 'wf_courier', name: 'Courier delay → acknowledge on WhatsApp', organizationId: 'org_baobab', description: 'Acknowledge delayed deliveries immediately with the approved template and tag for the courier chase.',
    trigger: 'ticket.created', match: 'all',
    conditions: [{ id: 'c1', field: 'organization', op: 'is', value: 'org_baobab' }, { id: 'c2', field: 'subject', op: 'contains', value: 'delay' }],
    actions: [{ id: 'a1', type: 'send_template', value: 'delivery_delayed' }, { id: 'a2', type: 'add_tag', value: 'courier-chase' }],
    enabled: true, runs7d: 276, lastRunAt: ago(min(12)), meta: meta(3, day(5), 'Daniel Mwangi'),
  },
  {
    id: 'wf_claims_vip', name: 'VIP claims → Claims desk, escalate', organizationId: 'org_mlima', description: 'VIP policyholders with an open claim go straight to the claims desk lead.',
    trigger: 'ticket.updated', match: 'all',
    conditions: [{ id: 'c1', field: 'organization', op: 'is', value: 'org_mlima' }, { id: 'c2', field: 'tags', op: 'contains', value: 'claim' }, { id: 'c3', field: 'segment', op: 'is', value: 'VIP' }],
    actions: [{ id: 'a1', type: 'route_to_queue', value: 'q_claims' }, { id: 'a2', type: 'escalate', value: 'Claims desk lead' }],
    enabled: false, runs7d: 0, meta: meta(1, day(1), 'Lerato Mokoena'),
  },
  {
    id: 'wf_refund_escalated', name: 'Refund complaints → complaint tag', organizationId: 'org_baobab', description: 'Refund tickets that have been escalated are tagged as complaints for reporting.',
    trigger: 'ticket.status_changed', match: 'all',
    conditions: [{ id: 'c1', field: 'status', op: 'is', value: 'escalated' }, { id: 'c2', field: 'subject', op: 'contains', value: 'refund' }],
    actions: [{ id: 'a1', type: 'add_tag', value: 'complaint' }, { id: 'a2', type: 'notify', value: 'Supervisor on duty' }],
    enabled: true, runs7d: 9, lastRunAt: ago(day(1)), meta: meta(2, day(8), 'Daniel Mwangi'),
  },
];

/** Recent tickets used by the workflow dry-run (in addition to the shared ticket fixtures). */
const RT = (n: number, subject: string, status: TicketStatus, priority: Priority, customerId: string, organizationId: string, queue: string, channel: Channel, agoMin: number, tags: string[], category: string): Ticket => ({
  id: `tkt_${n}`, number: n, subject, status, priority, customerId, organizationId, queue, channel, createdAt: ago(min(agoMin)), updatedAt: ago(min(Math.max(1, agoMin - 20))), tags, category, clocks: [], events: [],
});

export const dryRunTickets: Ticket[] = [
  ...baseTickets,
  RT(4476, 'Debit of ₦12,500 I did not make', 'new', 'normal', 'cus_fatima', 'org_nyota', 'Nyota · General', 'web_chat', 14, [], 'Disputes › Unrecognised'),
  RT(4477, 'Order BB-21004 delivery delay — 3 days late', 'new', 'normal', 'cus_wanjiru', 'org_baobab', 'Baobab · Orders', 'whatsapp', 22, ['courier'], 'Orders › Delivery'),
  RT(4478, 'Transfer to GTBank pending since morning', 'open', 'normal', 'cus_aisha', 'org_nyota', 'Nyota · Transfers', 'web_chat', 41, [], 'Transfers › Delayed'),
  RT(4479, 'Windscreen claim — assessor not assigned', 'open', 'high', 'cus_thabo', 'org_mlima', 'Mlima · Claims', 'email', 65, ['claim'], 'Claims › Motor'),
  RT(4480, 'Refund for cancelled dining set', 'escalated', 'high', 'cus_joao', 'org_baobab', 'Baobab · Returns', 'email', 95, ['refund'], 'Returns › Refund'),
  RT(4481, 'Need a copy of my policy schedule', 'new', 'low', 'cus_kwame', 'org_mlima', 'Mlima · Policy service', 'email', 130, [], 'Policy › Documents'),
  RT(4482, 'Card blocked after travel to Nairobi', 'open', 'high', 'cus_amina', 'org_nyota', 'Nyota · Cards', 'whatsapp', 160, ['card-holder'], 'Cards › Blocked'),
  RT(4483, 'Wrong item delivered — want exchange', 'new', 'normal', 'cus_wanjiru', 'org_baobab', 'Baobab · Orders', 'web_chat', 210, [], 'Orders › Wrong item'),
];

/* ==================================================================== audit log */

export interface AuditEntry {
  id: string;
  at: number;
  actor: string;
  actorType: 'user' | 'system' | 'api' | 'ai';
  action: string;
  objectType: string;
  objectId: string;
  objectName: string;
  organizationId?: string;
  version?: number;
  changes: FieldChange[];
  traceId: string;
  ip?: string;
  hash: string;
}

const hex = (r: () => number, n: number) => Array.from({ length: n }, () => Math.floor(r() * 16).toString(16)).join('');

const auditSeed: Omit<AuditEntry, 'id' | 'traceId' | 'hash'>[] = [
  { at: ago(hr(5)), actor: 'Tunde Bakare', actorType: 'user', action: 'config.draft_saved', objectType: 'AI agent', objectId: 'ai_mlima', objectName: 'Mlima Assist', organizationId: 'org_mlima', version: 4, changes: [ch('Resolution confidence', '0.62', '0.70')], ip: '102.89.34.17' },
  { at: ago(day(1) - hr(1)), actor: 'Sipho Mahlangu', actorType: 'user', action: 'config.published', objectType: 'Queue', objectId: 'q_claims', objectName: 'Mlima · Claims', organizationId: 'org_mlima', version: 6, changes: [ch('Web chat concurrency cost', '0.25', '0.33')], ip: '41.13.250.8' },
  { at: ago(day(1)), actor: 'Lerato Mokoena', actorType: 'user', action: 'config.published', objectType: 'SLA policy', objectId: 'sla_mlima_claims', objectName: 'Mlima · Claims', organizationId: 'org_mlima', version: 5, changes: [ch('Calendar', 'Mlima · Johannesburg', 'Mlima · Claims desk')], ip: '41.13.250.8' },
  { at: ago(day(1) + hr(2)), actor: 'svc-aiops', actorType: 'system', action: 'eval.completed', objectType: 'Prompt', objectId: 'nyota-support@23', objectName: 'nyota-support@23', organizationId: 'org_nyota', changes: [ch('Result', '—', 'Pass · 4/4 metrics')] },
  { at: ago(day(2)), actor: 'Kagiso Molefe', actorType: 'user', action: 'config.published', objectType: 'Queue', objectId: 'q_disputes', objectName: 'Nyota · Disputes', organizationId: 'org_nyota', version: 12, changes: [ch('Overflow step 1', 'After 90 s', 'After 60 s')], ip: '105.163.1.44' },
  { at: ago(day(2) + hr(1)), actor: 'Kagiso Molefe', actorType: 'user', action: 'config.published', objectType: 'SLA policy', objectId: 'sla_nyota_digital', objectName: 'Nyota · Digital standard', organizationId: 'org_nyota', version: 9, changes: [ch('Urgent · first response', '20 min', '15 min')], ip: '105.163.1.44' },
  { at: ago(day(2) + hr(3)), actor: 'svc-aiops', actorType: 'system', action: 'eval.completed', objectType: 'Prompt', objectId: 'baobab-commerce@15', objectName: 'baobab-commerce@15', organizationId: 'org_baobab', changes: [ch('Result', '—', 'Fail · groundedness 0.931 < 0.95')] },
  { at: ago(day(2) + hr(6)), actor: 'Mlima email', actorType: 'system', action: 'channel.health_changed', objectType: 'Email domain', objectId: 'em_mlima', objectName: 'mlima.co.za', organizationId: 'org_mlima', changes: [ch('DKIM', 'pending', 'fail — CNAME not found')] },
  { at: ago(day(3)), actor: 'Emeka Obi', actorType: 'user', action: 'config.published', objectType: 'Workflow', objectId: 'wf_debits', objectName: 'Unrecognised debits → disputes, high priority', organizationId: 'org_nyota', version: 4, changes: [ch('Conditions', '2', '3')], ip: '102.89.40.2' },
  { at: ago(day(3) + hr(2)), actor: 'Daniel Mwangi', actorType: 'user', action: 'config.published', objectType: 'Queue', objectId: 'q_orders', objectName: 'Baobab · Orders', organizationId: 'org_baobab', version: 8, changes: [ch('WhatsApp concurrency cost', '0.25', '0.2')], ip: '197.232.61.90' },
  { at: ago(day(3) + hr(4)), actor: 'Adaeze Okafor', actorType: 'user', action: 'user.invited', objectType: 'User', objectId: 'usr_pieter', objectName: 'Pieter van Wyk', organizationId: 'org_mlima', changes: [ch('Role', '—', 'Agent'), ch('Teams', '—', 'Claims desk')], ip: '197.248.10.3' },
  { at: ago(day(4)), actor: 'Tunde Bakare', actorType: 'user', action: 'config.published', objectType: 'Handover policy', objectId: 'hp_tenant', objectName: 'Tenant handover policy', version: 8, changes: [ch('#7 Falling turns', '4', '3')], ip: '102.89.34.17' },
  { at: ago(day(4) + hr(5)), actor: 'Kagiso Molefe', actorType: 'user', action: 'config.published', objectType: 'Business hours', objectId: 'cal_baobab', objectName: 'Baobab · Nairobi', organizationId: 'org_baobab', version: 3, changes: [ch('Holidays', '7', '8 (+ Jamhuri Day)')], ip: '105.163.1.44' },
  { at: ago(day(5)), actor: 'Adaeze Okafor', actorType: 'user', action: 'role.assigned', objectType: 'User', objectId: 'usr_emeka', objectName: 'Emeka Obi', organizationId: 'org_nyota', changes: [ch('Role', 'Team leader', 'Supervisor')], ip: '197.248.10.3' },
  { at: ago(day(5) + hr(3)), actor: 'Adaeze Okafor', actorType: 'user', action: 'config.published', objectType: 'Organisation', objectId: 'org_mlima', objectName: 'Mlima Insurance', organizationId: 'org_mlima', version: 3, changes: [ch('Residency note', '—', 'POPIA s.72 transfer agreement on file')], ip: '197.248.10.3' },
  { at: ago(day(6)), actor: 'Tunde Bakare', actorType: 'user', action: 'config.published', objectType: 'Languages', objectId: 'lp_nyota', objectName: 'Nyota Pay languages', organizationId: 'org_nyota', version: 5, changes: [ch('Yoruba', 'Off', 'Human only'), ch('Hausa', 'Off', 'Human only'), ch('Igbo', 'Off', 'Human only')], ip: '102.89.34.17' },
  { at: ago(day(6) + hr(2)), actor: 'Adaeze Okafor', actorType: 'user', action: 'channel.onboarding_started', objectType: 'WhatsApp', objectId: 'wa_nyota', objectName: '+234 1 700 6000', organizationId: 'org_nyota', changes: [ch('Status', 'Not connected', 'Meta onboarding in progress')], ip: '197.248.10.3' },
  { at: ago(day(7)), actor: 'Tunde Bakare', actorType: 'user', action: 'config.published', objectType: 'Guardrail policy', objectId: 'gp_tenant', objectName: 'Tenant guardrail policy', version: 6, changes: [ch('Prohibited topics', '5', '6 (+ Medical advice · Mlima)')], ip: '102.89.34.17' },
  { at: ago(day(8)), actor: 'Emeka Obi', actorType: 'user', action: 'config.published', objectType: 'SLA policy', objectId: 'sla_nyota_disputes', objectName: 'Nyota · Disputes (regulated)', organizationId: 'org_nyota', version: 4, changes: [ch('Pause on', 'Pending customer, Pending third party', 'Pending customer')], ip: '102.89.40.2' },
  { at: ago(day(9)), actor: 'Tunde Bakare', actorType: 'user', action: 'prompt.promoted', objectType: 'AI agent', objectId: 'ai_nyota', objectName: 'Nia', organizationId: 'org_nyota', version: 14, changes: [ch('Prompt version', 'nyota-support@21', 'nyota-support@22')], ip: '102.89.34.17' },
  { at: ago(day(9) + hr(1)), actor: 'Adaeze Okafor', actorType: 'user', action: 'config.published', objectType: 'Web chat', objectId: 'wc_nyota', objectName: 'Nyota Pay widget', organizationId: 'org_nyota', version: 11, changes: [ch('Brand colour', '#5b45c9', '#6a4ce2')], ip: '197.248.10.3' },
  { at: ago(day(10)), actor: 'akili-api (key …f29a)', actorType: 'api', action: 'user.suspended', objectType: 'User', objectId: 'usr_samuel', objectName: 'Samuel Mensah', organizationId: 'org_nyota', changes: [ch('Status', 'Active', 'Suspended')] },
  { at: ago(day(11)), actor: 'Adaeze Okafor', actorType: 'user', action: 'config.published', objectType: 'Lifecycle', objectId: 'lc_support', objectName: 'Support lifecycle', version: 7, changes: [ch('Reopen window', '7 days', '14 days')], ip: '197.248.10.3' },
  { at: ago(day(12)), actor: 'Tunde Bakare', actorType: 'user', action: 'prompt.promoted', objectType: 'AI agent', objectId: 'ai_baobab', objectName: 'Baraka', organizationId: 'org_baobab', version: 9, changes: [ch('Prompt version', 'baobab-commerce@13', 'baobab-commerce@14')], ip: '102.89.34.17' },
  { at: ago(day(13)), actor: 'Wairimu Njoroge', actorType: 'user', action: 'knowledge.published', objectType: 'Article', objectId: 'kb_courier', objectName: 'Tracking a delayed delivery', organizationId: 'org_baobab', version: 6, changes: [ch('§1 Courier escalation', '48 h', '24 h past promised date')], ip: '197.232.18.77' },
  { at: ago(day(14)), actor: 'svc-language', actorType: 'system', action: 'registry.probe', objectType: 'Language registry', objectId: 'lang_registry', objectName: 'Quarterly capability probe', changes: [ch('Changes', '—', 'No tier changes')] },
  { at: ago(day(16)), actor: 'Adaeze Okafor', actorType: 'user', action: 'role.created', objectType: 'Role', objectId: 'role_auditor', objectName: 'Auditor (read-only)', changes: [ch('Permissions', '—', 'Audit log, ledger, reports (tenant)')], ip: '197.248.10.3' },
  { at: ago(day(20)), actor: 'Adaeze Okafor', actorType: 'user', action: 'org.created', objectType: 'Organisation', objectId: 'org_mlima', objectName: 'Mlima Insurance', organizationId: 'org_mlima', version: 1, changes: [ch('Organisation', '—', 'Mlima Insurance · ZA · POPIA')], ip: '197.248.10.3' },
  { at: ago(day(23)), actor: 'platform-provisioner', actorType: 'system', action: 'tenant.provisioned', objectType: 'Tenant', objectId: 'ten_savanna', objectName: 'Savanna CX', changes: [ch('Cell', '—', 'eu-1'), ch('Plan', '—', 'Growth · 64 seats')] },
];

export const auditLog: AuditEntry[] = (() => {
  const r = rng(7);
  return auditSeed.map((e, i) => ({ ...e, id: `aud_${(1000 + auditSeed.length - i).toString(36)}`, traceId: hex(r, 32), hash: hex(r, 12) }));
})();

/* ============================================================= resolution ledger */

export type Classification = 'verified' | 'contained' | 'assisted';
export type VerificationBasis = 'customer_confirmed' | 'tool_call_evidence' | 'no_reopen_window_elapsed_plus_entailment' | 'csat_above_threshold' | 'human_qa_agreement';
export type DisputeState = 'none' | 'challenged' | 'upheld' | 'credited' | 'vetoed';

export interface LedgerLine {
  id: string;
  at: number;
  organizationId: string;
  channel: Channel;
  language: string;
  tier: Tier;
  classification: Classification;
  basis?: VerificationBasis;
  intent: string;
  conversationId: string;
  ticketId?: string;
  aiAgent: string;
  aiAgentVersion: number;
  promptVersion: string;
  verifierVersion: string;
  model: string;
  tokensIn: number;
  tokensOut: number;
  tokensCached: number;
  ourCostUsd: number;
  rateUsd: number;
  tierBand: string;
  priceBook: string;
  dispute: DisputeState;
  finalised: boolean;
}

export const ledgerPeriod = { start: T0 - day(30), end: T0, label: 'Current statement period (rolling 30 days)' };

export const ledgerLines: LedgerLine[] = (() => {
  const r = rng(2026);
  const pick = <X,>(xs: X[]) => xs[Math.floor(r() * xs.length)];
  const orgs: { id: string; agent: string; agentV: number; prompt: string; weight: number; intents: string[]; langs: [string, Tier][]; channels: Channel[] }[] = [
    { id: 'org_nyota', agent: 'Nia', agentV: 14, prompt: 'nyota-support@22', weight: 0.5, intents: ['Check balance', 'Transfer status', 'Freeze card', 'Dispute a debit', 'Reset PIN guidance', 'Card declined'], langs: [['en-NG', 'T1'], ['en-NG', 'T1'], ['en-KE', 'T1'], ['fr', 'T1'], ['sw', 'T1'], ['ar', 'T1']], channels: ['web_chat', 'web_chat', 'whatsapp'] },
    { id: 'org_baobab', agent: 'Baraka', agentV: 9, prompt: 'baobab-commerce@14', weight: 0.38, intents: ['Order status', 'Delivery delay', 'Change delivery address', 'Return request', 'Refund timeline'], langs: [['en-KE', 'T1'], ['sw', 'T1'], ['sw', 'T1'], ['en-GB', 'T1']], channels: ['whatsapp', 'whatsapp', 'web_chat', 'email'] },
    { id: 'org_mlima', agent: 'Mlima Assist', agentV: 3, prompt: 'mlima-policy@9', weight: 0.12, intents: ['Policy documents', 'Claim status', 'Premium query', 'Change of address'], langs: [['en-ZA', 'T1'], ['en-ZA', 'T1'], ['af', 'T1']], channels: ['email', 'web_chat'] },
  ];
  const bases: VerificationBasis[] = ['customer_confirmed', 'customer_confirmed', 'tool_call_evidence', 'tool_call_evidence', 'no_reopen_window_elapsed_plus_entailment', 'csat_above_threshold', 'human_qa_agreement'];
  const out: LedgerLine[] = [];
  const N = 6400;
  let verifiedCount = 0;
  for (let i = 0; i < N; i++) {
    const x = r();
    const o = x < orgs[0].weight ? orgs[0] : x < orgs[0].weight + orgs[1].weight ? orgs[1] : orgs[2];
    const c = r();
    const contRate = o.id === 'org_mlima' ? 0.32 : o.id === 'org_baobab' ? 0.6 : 0.5;
    const classification: Classification = c < contRate * 0.8 ? 'verified' : c < contRate ? 'contained' : 'assisted';
    const channel = pick(o.channels);
    const [language, tier] = pick(o.langs);
    const at = ledgerPeriod.start + Math.floor(((i + r()) / N) * (ledgerPeriod.end - ledgerPeriod.start - min(5)));
    const tokensIn = 1800 + Math.floor(r() * 5200);
    const tokensOut = 180 + Math.floor(r() * 620);
    const tokensCached = Math.floor(tokensIn * (0.3 + r() * 0.4));
    const cost = +(0.012 + (tokensIn - tokensCached) * 0.0000018 + tokensOut * 0.0000072 + r() * 0.006).toFixed(4);
    if (classification === 'verified') verifiedCount++;
    const band = verifiedCount <= 5000 ? '0–5,000' : '5,001–25,000';
    out.push({
      id: `01JE${(0x1a2b3c + i * 7919).toString(36).toUpperCase().padStart(8, '0')}`,
      at, organizationId: o.id, channel, language, tier, classification,
      basis: classification === 'verified' ? pick(bases) : undefined,
      intent: pick(o.intents),
      conversationId: `cnv_${(0x4f00 + i * 13).toString(36)}`,
      ticketId: classification === 'assisted' || channel === 'email' ? `tkt_${3200 + Math.floor(i / 2)}` : undefined,
      aiAgent: o.agent, aiAgentVersion: o.agentV, promptVersion: o.prompt, verifierVersion: 'verifier@5 · suite@7',
      model: r() < 0.93 ? 'gw-llm/standard' : 'gw-llm/economy',
      tokensIn, tokensOut, tokensCached, ourCostUsd: cost,
      rateUsd: classification === 'verified' ? (verifiedCount <= 5000 ? 0.15 : 0.12) : 0,
      tierBand: classification === 'verified' ? band : '—',
      priceBook: 'pb-2026.10',
      dispute: 'none',
      finalised: at < T0 - day(3),
    });
  }
  // A handful of disputes so the workflow is visible
  const sample = out.filter((l) => l.classification === 'verified');
  sample[40].dispute = 'credited';
  sample[312].dispute = 'upheld';
  sample[901].dispute = 'challenged';
  sample[1503].dispute = 'challenged';
  sample[2001].dispute = 'vetoed';
  return out.reverse();
})();

export const basisLabel: Record<VerificationBasis, string> = {
  customer_confirmed: 'Customer confirmed',
  tool_call_evidence: 'Tool-call evidence',
  no_reopen_window_elapsed_plus_entailment: 'No reopen in window + entailment',
  csat_above_threshold: 'CSAT above threshold',
  human_qa_agreement: 'Human QA agreement',
};

/* ================================================ flags · entitlements · capabilities */

export interface FeatureFlag {
  key: string;
  name: string;
  description: string;
  strategy: 'gradual' | 'tenant_list' | 'on' | 'off';
  rollout: number; // 0..100
  orgs?: string[];
  owner: string;
  createdAt: number;
  enabled: boolean;
}

export const featureFlags: FeatureFlag[] = [
  { key: 'ai.tier3_autonomous', name: 'Tier 3 autonomous execution', description: 'Lets a tenant grant AI autonomy on Tier 3 tools below an amount ceiling.', strategy: 'tenant_list', rollout: 100, orgs: ['org_nyota'], owner: 'AI platform', createdAt: ago(day(45)), enabled: true },
  { key: 'admin.sla_editor_v2', name: 'SLA editor v2', description: 'New SLA policy editor with per-priority grid.', strategy: 'gradual', rollout: 50, owner: 'Admin experience', createdAt: ago(day(20)), enabled: true },
  { key: 'agent.ai_draft_email', name: 'AI email drafts in agent desktop', description: 'AI drafts email replies for approval (never auto-sends at MVP).', strategy: 'on', rollout: 100, owner: 'Agent experience', createdAt: ago(day(60)), enabled: true },
  { key: 'ai.email_autosend', name: 'AI email auto-send', description: 'Allow AI to send email replies without approval. Not available at MVP.', strategy: 'off', rollout: 0, owner: 'AI platform', createdAt: ago(day(30)), enabled: false },
  { key: 'ledger.parquet_export', name: 'Ledger Parquet export', description: 'Parquet export of the Resolution Ledger alongside CSV.', strategy: 'gradual', rollout: 10, owner: 'Billing', createdAt: ago(day(9)), enabled: true },
  { key: 'knowledge.url_ingest', name: 'Ingest from URL', description: 'Crawl a public help centre into a knowledge base.', strategy: 'on', rollout: 100, owner: 'Knowledge', createdAt: ago(day(80)), enabled: true },
  { key: 'supervisor.pullback', name: 'Supervisor pull-back', description: 'Seize a live AI conversation from the supervisor view.', strategy: 'on', rollout: 100, owner: 'Supervisor experience', createdAt: ago(day(70)), enabled: true },
];

export interface Entitlement {
  key: string;
  name: string;
  included: boolean | string;
  limit?: string;
  usage?: string;
  note?: string;
}
export const entitlements: Entitlement[] = [
  { key: 'seats', name: 'Named seats', included: true, limit: '64', usage: '51 in use' },
  { key: 'channels.digital', name: 'Digital channels (web chat, WhatsApp, email)', included: true, limit: '3 channels' },
  { key: 'ai.digital', name: 'AI Agent — digital', included: true, limit: '500 verified resolutions / month included', usage: 'then $0.15 each (0–5,000 band)' },
  { key: 'languages.indigenous', name: 'Indigenous language at T1 text', included: true, limit: '1 language', usage: 'Swahili (selected with design partner)' },
  { key: 'languages.indigenous_extra', name: 'Additional indigenous languages', included: false, note: 'Language SKU add-on' },
  { key: 'voice', name: 'Voice & WebRTC', included: false, note: 'V1' },
  { key: 'wfm', name: 'Workforce management', included: false, note: 'V1' },
  { key: 'qa', name: 'Quality assurance', included: false, note: 'V1' },
  { key: 'retention', name: 'Interaction retention', included: true, limit: '13 months' },
  { key: 'api', name: 'REST API & signed webhooks', included: true, limit: '600 requests / min' },
  { key: 'baseline', name: 'Safety & audit baseline', included: 'Always', note: 'Never gated: redaction, audit, disclosure, MFA, ledger' },
];

export interface FeatureAvailability {
  feature: string;
  description: string;
  perOrg: Record<string, { ok: boolean; flag?: 'on' | 'off' | 'partial'; entitled: boolean; capable: boolean; reason: string }>;
}

const A = (ok: boolean, flag: 'on' | 'off' | 'partial' | undefined, entitled: boolean, capable: boolean, reason: string) => ({ ok, flag, entitled, capable, reason });

export const featureAvailability: FeatureAvailability[] = [
  { feature: 'AI on WhatsApp', description: 'AI agent answers WhatsApp conversations', perOrg: {
    org_nyota: A(false, undefined, true, false, 'Capability: WhatsApp number still in Meta onboarding'),
    org_baobab: A(true, undefined, true, true, 'Available'),
    org_mlima: A(false, undefined, true, false, 'Capability: no WhatsApp number connected'),
  } },
  { feature: 'Swahili AI chat', description: 'AI resolves Swahili conversations on digital channels', perOrg: {
    org_nyota: A(true, undefined, true, true, 'Available — Swahili text is T1'),
    org_baobab: A(true, undefined, true, true, 'Available — Swahili text is T1'),
    org_mlima: A(false, undefined, true, true, 'Not enabled for this organisation (Languages)'),
  } },
  { feature: 'isiZulu AI chat', description: 'AI resolves isiZulu conversations', perOrg: {
    org_nyota: A(false, undefined, false, true, 'Entitlement: plan includes one indigenous language (Swahili)'),
    org_baobab: A(false, undefined, false, true, 'Entitlement: plan includes one indigenous language (Swahili)'),
    org_mlima: A(false, undefined, false, true, 'Entitlement: plan includes one indigenous language — human-only routing still works'),
  } },
  { feature: 'Swahili voice AI', description: 'AI handles Swahili phone calls', perOrg: {
    org_nyota: A(false, undefined, false, false, 'Capability: Swahili TTS is T4 → voice effective tier T4. Entitlement: voice is V1'),
    org_baobab: A(false, undefined, false, false, 'Capability: Swahili TTS is T4 → voice effective tier T4. Entitlement: voice is V1'),
    org_mlima: A(false, undefined, false, false, 'Capability: Swahili TTS is T4. Entitlement: voice is V1'),
  } },
  { feature: 'Tier 3 autonomous tools', description: 'AI executes refunds/credits below a ceiling', perOrg: {
    org_nyota: A(true, 'on', true, true, 'Available — granted on Provisional credit up to ₦50,000'),
    org_baobab: A(false, 'off', true, true, 'Flag: ai.tier3_autonomous not enabled for this organisation'),
    org_mlima: A(false, 'off', true, true, 'Flag: ai.tier3_autonomous not enabled for this organisation'),
  } },
  { feature: 'AI email drafts', description: 'AI drafts replies for human approval', perOrg: {
    org_nyota: A(true, 'on', true, true, 'Available'),
    org_baobab: A(true, 'on', true, true, 'Available'),
    org_mlima: A(false, 'on', true, false, 'Capability: DKIM failing on mlima.co.za — outbound email blocked until fixed'),
  } },
  { feature: 'AI email auto-send', description: 'AI sends email without approval', perOrg: {
    org_nyota: A(false, 'off', false, true, 'Flag off and not entitled — draft-for-approval only at MVP'),
    org_baobab: A(false, 'off', false, true, 'Flag off and not entitled — draft-for-approval only at MVP'),
    org_mlima: A(false, 'off', false, false, 'Flag off and not entitled — draft-for-approval only at MVP'),
  } },
  { feature: 'Ledger Parquet export', description: 'Export the Resolution Ledger as Parquet', perOrg: {
    org_nyota: A(false, 'partial', true, true, 'Flag: gradual rollout at 10% — this tenant not yet in cohort'),
    org_baobab: A(false, 'partial', true, true, 'Flag: gradual rollout at 10% — this tenant not yet in cohort'),
    org_mlima: A(false, 'partial', true, true, 'Flag: gradual rollout at 10% — this tenant not yet in cohort'),
  } },
];

/* ======================================================================= usage */

export const usageSummary = {
  seatsUsed: 51,
  aiSpendUsd: aiAgents.reduce((a, g) => a + g.spentUsd, 0),
  conversations30d: 41820,
  aiConversations30d: aiAgents.reduce((a, g) => a + g.conversations30d, 0),
  disclosureCoverage: 1,
};
