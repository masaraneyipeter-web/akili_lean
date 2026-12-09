import { LIVE } from '@akili/client';
import { createHashHistory, createRootRoute, createRoute, createRouter } from '@tanstack/react-router';
import { NotAvailablePage } from './components/common';
import { Shell } from './components/Shell';
import { AgentsPage } from './routes/agents';
import { AlertsPage } from './routes/alerts';
import { ApprovalsPage } from './routes/approvals';
import { EscalationsPage } from './routes/escalations';
import { LivePage } from './routes/live';
import { OverviewPage } from './routes/overview';
import { QueuesPage } from './routes/queues';
import { ReportsPage } from './routes/reports';

/** Live mode: pages with no backend yet say so instead of showing demo records. */
const live = <P,>(page: () => P, title: string, description: string, detail: string) =>
  LIVE ? () => <NotAvailablePage title={title} description={description} detail={detail} /> : page;

const str = (v: unknown) => (typeof v === 'string' && v ? v : undefined);

const rootRoute = createRootRoute({ component: Shell });

const overviewRoute = createRoute({ getParentRoute: () => rootRoute, path: '/', component: OverviewPage });
export const agentsRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: '/agents',
  validateSearch: (s: Record<string, unknown>): { agent?: string } => ({ agent: str(s.agent) }),
  component: AgentsPage,
});
export const queuesRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: '/queues',
  validateSearch: (s: Record<string, unknown>): { q?: string } => ({ q: str(s.q) }),
  component: QueuesPage,
});
export const liveRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: '/live',
  validateSearch: (s: Record<string, unknown>): { id?: string } => ({ id: str(s.id) }),
  component: LivePage,
});
export const approvalsRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: '/approvals',
  validateSearch: (s: Record<string, unknown>): { id?: string } => ({ id: str(s.id) }),
  component: live(ApprovalsPage, 'Approvals', 'Refunds, credits and AI drafts waiting for a decision', 'Approval requests are not recorded by the platform yet. Actions that need a person are handed over to an agent instead.'),
});
const escalationsRoute = createRoute({ getParentRoute: () => rootRoute, path: '/escalations', component: live(EscalationsPage, 'Escalations', 'Failed handovers, complaints and risks', 'Escalation cases are not tracked yet. Conversations the AI handed over appear under Live conversations as “Waiting for agent”.') });
const reportsRoute = createRoute({ getParentRoute: () => rootRoute, path: '/reports', component: ReportsPage });
const alertsRoute = createRoute({ getParentRoute: () => rootRoute, path: '/alerts', component: live(AlertsPage, 'Alert rules', 'Thresholds that notify supervisors', 'Alert rules are not stored or evaluated yet. The occupancy alarm on the Agents page is computed from live data.') });

const routeTree = rootRoute.addChildren([
  overviewRoute,
  agentsRoute,
  queuesRoute,
  liveRoute,
  approvalsRoute,
  escalationsRoute,
  reportsRoute,
  alertsRoute,
]);

export const router = createRouter({ routeTree, history: createHashHistory(), defaultPreload: 'intent', scrollRestoration: true });

declare module '@tanstack/react-router' {
  interface Register {
    router: typeof router;
  }
}
