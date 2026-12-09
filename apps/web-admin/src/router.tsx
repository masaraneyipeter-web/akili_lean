import type { ReactNode } from 'react';
import { createHashHistory, createRootRoute, createRoute, createRouter } from '@tanstack/react-router';
import { AppShell } from './layout/AppShell';
import { NotFound } from './routes/not-found';
import { OverviewPage } from './routes/overview';
import { ReadinessPage } from './routes/readiness';
import { OrganisationsPage } from './routes/organisations';
import { UsersPage } from './routes/users';
import { RolesPage } from './routes/roles';
import { QueueEditorPage, QueuesPage } from './routes/queues';
import { SkillsPage } from './routes/skills';
import { HoursPage } from './routes/hours';
import { ChannelsOverviewPage, EmailPage, WebChatPage, WhatsAppPage } from './routes/channels';
import { SlaEditorPage, SlaListPage } from './routes/sla';
import { StatusesPage } from './routes/statuses';
import { DispositionsPage } from './routes/dispositions';
import { FieldsPage } from './routes/fields';
import { AiAgentEditorPage, AiAgentsPage } from './routes/ai-agents';
import { ToolsPage } from './routes/ai-tools';
import { HandoverPage } from './routes/ai-handover';
import { GuardrailsPage } from './routes/ai-guardrails';
import { LanguagesPage } from './routes/ai-languages';
import { EvaluationsPage } from './routes/ai-evals';
import { ArticleEditorPage, KnowledgePage } from './routes/knowledge';
import { WorkflowEditorPage, WorkflowsPage } from './routes/workflows';
import { AuditPage } from './routes/audit';
import { LedgerPage } from './routes/ledger';
import { FeaturesPage } from './routes/features';

const rootRoute = createRootRoute({ component: AppShell, notFoundComponent: NotFound });

const r = (path: string, component: () => ReactNode) => createRoute({ getParentRoute: () => rootRoute, path, component });

const routeTree = rootRoute.addChildren([
  r('/', OverviewPage),
  r('/readiness', ReadinessPage),
  r('/organisations', OrganisationsPage),
  r('/users', UsersPage),
  r('/roles', RolesPage),
  r('/queues', QueuesPage),
  r('/queues/$queueId', QueueEditorPage),
  r('/skills', SkillsPage),
  r('/hours', HoursPage),
  r('/channels', ChannelsOverviewPage),
  r('/channels/web-chat', WebChatPage),
  r('/channels/whatsapp', WhatsAppPage),
  r('/channels/email', EmailPage),
  r('/sla', SlaListPage),
  r('/sla/$policyId', SlaEditorPage),
  r('/statuses', StatusesPage),
  r('/dispositions', DispositionsPage),
  r('/fields', FieldsPage),
  r('/ai/agents', AiAgentsPage),
  r('/ai/agents/$agentId', AiAgentEditorPage),
  r('/ai/tools', ToolsPage),
  r('/ai/handover', HandoverPage),
  r('/ai/guardrails', GuardrailsPage),
  r('/ai/languages', LanguagesPage),
  r('/ai/evaluations', EvaluationsPage),
  r('/knowledge', KnowledgePage),
  r('/knowledge/$articleId', ArticleEditorPage),
  r('/workflows', WorkflowsPage),
  r('/workflows/$workflowId', WorkflowEditorPage),
  r('/audit', AuditPage),
  r('/ledger', LedgerPage),
  r('/features', FeaturesPage),
]);

export const router = createRouter({ routeTree, history: createHashHistory(), defaultPreload: 'intent', scrollRestoration: true });
