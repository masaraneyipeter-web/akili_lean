import { createHashHistory, createRootRoute, createRoute, createRouter } from '@tanstack/react-router';
import { DeskShell } from './components/DeskShell';
import { Workspace } from './routes/Workspace';
import { TicketsPage } from './routes/Tickets';
import { TicketDetailPage } from './routes/TicketDetail';

const root = createRootRoute({ component: DeskShell });
const index = createRoute({ getParentRoute: () => root, path: '/', component: Workspace });
const tickets = createRoute({ getParentRoute: () => root, path: '/tickets', component: TicketsPage });
const ticket = createRoute({ getParentRoute: () => root, path: '/tickets/$ticketId', component: TicketDetailPage });

export const router = createRouter({
  routeTree: root.addChildren([index, tickets, ticket]),
  history: createHashHistory(),
  defaultPreload: 'intent',
});

declare module '@tanstack/react-router' {
  interface Register {
    router: typeof router;
  }
}
