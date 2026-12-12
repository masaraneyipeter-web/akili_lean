import type { NavItem } from '@akili/ui';
import { SHOW_UNBUILT } from './lib/live';
import {
  Award,
  BookOpen,
  Bot,
  Building2,
  CalendarClock,
  CalendarRange,
  ClipboardCheck,
  FlaskConical,
  Gauge,
  GitBranch,
  Globe,
  Handshake,
  KeyRound,
  LayoutDashboard,
  ListTree,
  MonitorCheck,
  Radio,
  ReceiptText,
  ScrollText,
  ShieldCheck,
  Tags,
  Timer,
  ToggleRight,
  UserRound,
  Users,
  Workflow,
  Wrench,
  Inbox,
} from 'lucide-react';

export type AdminNavItem = NavItem & { keywords?: string; v1?: boolean };

const allNav: AdminNavItem[] = [
  { to: '/', label: 'Overview', icon: LayoutDashboard, section: 'Overview', keywords: 'home setup checklist health usage' },
  { to: '/readiness', label: 'Environment check', icon: MonitorCheck, section: 'Overview', keywords: 'readiness browser chrome ram screen network pre-sales' },

  { to: '/organisations', label: 'Organisations & teams', icon: Building2, section: 'Organisation', keywords: 'bpo end-client business unit team branding residency jurisdiction' },
  { to: '/users', label: 'Users', icon: Users, section: 'Organisation', keywords: 'invite mfa agents supervisors seats' },
  { to: '/roles', label: 'Roles & permissions', icon: KeyRound, section: 'Organisation', keywords: 'rbac scope permission matrix' },

  { to: '/queues', label: 'Queues', icon: Inbox, section: 'Routing', keywords: 'acd overflow skills priority longest idle least occupied concurrency' },
  { to: '/skills', label: 'Skills', icon: Award, section: 'Routing', keywords: 'proficiency language hard skill' },
  { to: '/hours', label: 'Business hours', icon: CalendarRange, section: 'Routing', keywords: 'calendar holidays timezone jamhuri freedom day' },

  { to: '/channels', label: 'Channels', icon: Radio, section: 'Channels', keywords: 'web chat widget whatsapp email capability matrix dmarc templates' },

  { to: '/sla', label: 'SLA policies', icon: Timer, section: 'Tickets & SLA', keywords: 'first response resolution targets breach warning escalation pause' },
  { to: '/statuses', label: 'Statuses & lifecycle', icon: GitBranch, section: 'Tickets & SLA', keywords: 'ticket status pending resolved reopened timers' },
  { to: '/dispositions', label: 'Dispositions', icon: ListTree, section: 'Tickets & SLA', keywords: 'wrap-up codes outcome tree' },
  { to: '/fields', label: 'Tags & custom fields', icon: Tags, section: 'Tickets & SLA', keywords: 'schema field tag' },

  { to: '/ai/agents', label: 'AI agents', icon: Bot, section: 'AI', keywords: 'persona prompt disclosure confidence budget model' },
  { to: '/ai/tools', label: 'Tools', icon: Wrench, section: 'AI', keywords: 'tool registry risk tier autonomy approval ceiling' },
  { to: '/ai/handover', label: 'Handover triggers', icon: Handshake, section: 'AI', keywords: 'escalation human handoff sentiment confidence' },
  { to: '/ai/guardrails', label: 'Guardrails', icon: ShieldCheck, section: 'AI', keywords: 'pii pan redaction prohibited topics fail closed' },
  { to: '/ai/languages', label: 'Languages', icon: Globe, section: 'AI', keywords: 'tier registry swahili zulu stt tts t1 t4' },
  { to: '/ai/evaluations', label: 'Evaluations', icon: FlaskConical, section: 'AI', keywords: 'eval suite groundedness intent safety promote' },

  { to: '/knowledge', label: 'Knowledge', icon: BookOpen, section: 'Knowledge', keywords: 'articles knowledge base ingest url document' },

  { to: '/workflows', label: 'Workflows', icon: Workflow, section: 'Automation', keywords: 'trigger condition action dry-run rules automation' },

  { to: '/audit', label: 'Audit log', icon: ScrollText, section: 'Governance', keywords: 'immutable changes trace who when' },
  { to: '/ledger', label: 'Resolution Ledger', icon: ReceiptText, section: 'Governance', keywords: 'billing usage verified contained assisted invoice csv' },
  { to: '/features', label: 'Flags & entitlements', icon: ToggleRight, section: 'Governance', keywords: 'feature flags entitlements capabilities plan unleash' },

  { to: 'v1:wfm', label: 'Workforce', icon: CalendarClock, section: 'Coming in V1', v1: true },
  { to: 'v1:qa', label: 'Quality', icon: ClipboardCheck, section: 'Coming in V1', v1: true },
  { to: 'v1:gamification', label: 'Gamification', icon: Gauge, section: 'Coming in V1', v1: true },
  { to: 'v1:portal', label: 'Customer portal', icon: UserRound, section: 'Coming in V1', v1: true },
];

/**
 * Screens the platform does not act on yet. They are left out of the console, in live mode and in the demo (their
 * routes show "not available"), so nobody is offered a setting that changes nothing. See SHOW_UNBUILT.
 */
export const UNBUILT = ['/readiness', '/roles', '/statuses', '/fields', '/ai/tools', '/ai/handover', '/ai/guardrails', '/ai/languages',
  '/ai/evaluations', '/workflows', '/features'];

export const nav: AdminNavItem[] = SHOW_UNBUILT ? allNav : allNav.filter((n) => !n.v1 && !UNBUILT.includes(n.to));
