import { LayoutGrid, Monitor, Moon, Settings2, Sun, MessagesSquare, Headset, FlaskConical, Check } from 'lucide-react';
import type { ReactNode } from 'react';
import { Menu, MenuContent, MenuItem, MenuLabel, MenuSeparator, MenuTrigger, Tooltip } from '../components/overlays';
import { cn } from '../lib/cn';
import { useTheme } from '../lib/theme';

export type AppId = 'agent' | 'supervisor' | 'admin' | 'widget';

const DEV_PORTS: Record<AppId, number> = { agent: 5173, supervisor: 5174, admin: 5175, widget: 5176 };

/** URL of a sibling app. Assembled demo → relative path; dev → its own port. */
export function appUrl(app: AppId | 'hub') {
  if (import.meta.env.DEV) {
    return app === 'hub' ? `http://${location.hostname}:5173/` : `http://${location.hostname}:${DEV_PORTS[app]}/`;
  }
  return app === 'hub' ? '../index.html' : `../${app}/index.html`;
}

export const apps: { id: AppId; name: string; pkg: string; desc: string; Icon: typeof Monitor }[] = [
  { id: 'agent', name: 'Agent Desktop', pkg: 'web-agent', desc: 'Omnichannel workspace for human agents', Icon: Headset },
  { id: 'supervisor', name: 'Supervisor', pkg: 'web-supervisor', desc: 'Real-time operations and reporting', Icon: Monitor },
  { id: 'admin', name: 'Admin Console', pkg: 'web-admin', desc: 'Configure the tenant without a deployment', Icon: Settings2 },
  { id: 'widget', name: 'Chat Widget (demo)', pkg: 'widget-web', desc: 'Customer-side chat surface — demo only', Icon: MessagesSquare },
];

export function BrandMark({ className, product }: { className?: string; product?: string }) {
  return (
    <span className={cn('inline-flex items-center gap-2', className)}>
      <svg viewBox="0 0 32 32" className="size-6 shrink-0" aria-hidden>
        <rect width="32" height="32" rx="8" fill="var(--primary)" />
        <path d="M9 23 16 8l7 15" fill="none" stroke="var(--primary-fg)" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round" />
        <circle cx="16" cy="19" r="2.2" fill="var(--primary-fg)" />
      </svg>
      <span className="text-[15px] font-semibold tracking-tight text-fg">akili</span>
      {product && <span className="hidden text-[13px] font-medium text-muted sm:inline">{product}</span>}
    </span>
  );
}

export function AppSwitcher({ current }: { current: AppId }) {
  return (
    <Menu>
      <Tooltip content="Switch app">
        <MenuTrigger className="inline-flex size-8 cursor-pointer items-center justify-center rounded-md text-muted hover:bg-surface-2 hover:text-fg" aria-label="Switch app">
          <LayoutGrid className="size-4" />
        </MenuTrigger>
      </Tooltip>
      <MenuContent align="start" className="w-72">
        <MenuLabel>AKILI apps</MenuLabel>
        {apps.map((a) => (
          <MenuItem key={a.id} asChild>
            <a href={appUrl(a.id)} className={cn(a.id === current && 'bg-surface-2')}>
              <a.Icon />
              <span className="flex min-w-0 flex-col">
                <span className="font-medium">{a.name}</span>
                <span className="truncate text-xs text-muted">{a.desc}</span>
              </span>
              {a.id === current && <Check className="ml-auto" />}
            </a>
          </MenuItem>
        ))}
        <MenuSeparator />
        <MenuItem asChild>
          <a href={appUrl('hub')}>
            <FlaskConical />
            Demo hub &amp; script
          </a>
        </MenuItem>
      </MenuContent>
    </Menu>
  );
}

export function ThemeToggle({ className }: { className?: string }) {
  const { theme, toggle } = useTheme();
  return (
    <Tooltip content={theme === 'dark' ? 'Light theme' : 'Dark theme'}>
      <button
        onClick={toggle}
        className={cn('inline-flex size-8 cursor-pointer items-center justify-center rounded-md text-muted hover:bg-surface-2 hover:text-fg', className)}
        aria-label={theme === 'dark' ? 'Switch to light theme' : 'Switch to dark theme'}
      >
        {theme === 'dark' ? <Sun className="size-4" /> : <Moon className="size-4" />}
      </button>
    </Tooltip>
  );
}

/** Persistent, honest label: this is a front-end demo on fictional data. */
export function DemoTag({ className }: { className?: string }) {
  return (
    <Tooltip content="Front-end demo. All data is fictional and simulated in the browser — no backend is connected.">
      <span className={cn('inline-flex items-center gap-1 rounded border border-dashed border-border-strong px-1.5 py-px text-[10px] font-semibold uppercase tracking-wider text-faint', className)}>
        <FlaskConical className="size-3" aria-hidden />
        Demo data
      </span>
    </Tooltip>
  );
}

/* ------------------------------------------------------- Side-nav layout */
export type NavItem = { to: string; label: string; icon: typeof Monitor; badge?: ReactNode; section?: string };

/**
 * Generic left-nav app frame used by web-supervisor and web-admin.
 * `renderLink` lets the app use its router's <Link>.
 */
export function SideNavLayout({
  app,
  product,
  nav,
  renderLink,
  topRight,
  children,
  footer,
}: {
  app: AppId;
  product: string;
  nav: NavItem[];
  renderLink: (item: NavItem, className: string, activeClassName: string, children: ReactNode) => ReactNode;
  topRight?: ReactNode;
  children: ReactNode;
  footer?: ReactNode;
}) {
  const sections: { name?: string; items: NavItem[] }[] = [];
  for (const item of nav) {
    const last = sections[sections.length - 1];
    if (!last || last.name !== item.section) sections.push({ name: item.section, items: [item] });
    else last.items.push(item);
  }
  return (
    <div className="flex h-full min-h-0">
      <aside className="flex w-56 shrink-0 flex-col border-r border-border bg-surface">
        <div className="flex h-12 items-center gap-1 border-b border-border px-3">
          <AppSwitcher current={app} />
          <BrandMark product={product} />
        </div>
        <nav className="min-h-0 flex-1 overflow-y-auto px-2 py-3" aria-label={product}>
          {sections.map((s, i) => (
            <div key={i} className={cn(i > 0 && 'mt-4')}>
              {s.name && <div className="px-2 pb-1 text-[11px] font-semibold uppercase tracking-wide text-faint">{s.name}</div>}
              <ul className="space-y-px">
                {s.items.map((item) => (
                  <li key={item.to}>
                    {renderLink(
                      item,
                      'group flex h-8 items-center gap-2.5 rounded-md px-2 text-[13px] font-medium text-muted transition-colors hover:bg-surface-2 hover:text-fg',
                      '!bg-primary-soft !text-primary-soft-fg',
                      <>
                        <item.icon className="size-4 shrink-0" aria-hidden />
                        <span className="truncate">{item.label}</span>
                        {item.badge !== undefined && <span className="ml-auto">{item.badge}</span>}
                      </>,
                    )}
                  </li>
                ))}
              </ul>
            </div>
          ))}
        </nav>
        {footer && <div className="border-t border-border p-3">{footer}</div>}
      </aside>
      <div className="flex min-w-0 flex-1 flex-col">
        <header className="flex h-12 shrink-0 items-center justify-end gap-2 border-b border-border bg-surface px-4">{topRight}</header>
        <main className="min-h-0 flex-1 overflow-y-auto">{children}</main>
      </div>
    </div>
  );
}
