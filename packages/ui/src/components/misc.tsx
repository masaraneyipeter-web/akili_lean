import { Command as Cmdk } from 'cmdk';
import type { ComponentProps, HTMLAttributes, ReactNode } from 'react';
import { cn } from '../lib/cn';

export function Avatar({
  initials,
  color,
  size = 'md',
  ai,
  className,
  title,
}: {
  initials: string;
  color?: string;
  size?: 'xs' | 'sm' | 'md' | 'lg';
  ai?: boolean;
  className?: string;
  title?: string;
}) {
  const s = { xs: 'size-5 text-[9px]', sm: 'size-6 text-[10px]', md: 'size-8 text-xs', lg: 'size-10 text-sm' }[size];
  return (
    <span
      title={title}
      className={cn(
        'inline-flex shrink-0 select-none items-center justify-center rounded-full font-semibold',
        ai ? 'bg-ai-soft text-ai ring-1 ring-ai-border' : 'bg-surface-3 text-fg',
        s,
        className,
      )}
      style={color && !ai ? { background: `color-mix(in oklab, ${color} 18%, var(--surface))`, color } : undefined}
    >
      {initials}
    </span>
  );
}

export function Kbd({ children, className }: { children: ReactNode; className?: string }) {
  return (
    <kbd
      className={cn(
        'inline-flex h-[18px] min-w-[18px] items-center justify-center rounded border border-border bg-surface-2 px-1 font-sans text-[10px] font-medium text-muted shadow-[0_1px_0_var(--border)]',
        className,
      )}
    >
      {children}
    </kbd>
  );
}

export function Skeleton({ className, ...p }: HTMLAttributes<HTMLDivElement>) {
  return <div className={cn('animate-pulse-soft rounded bg-surface-3', className)} {...p} />;
}

export function Empty({ icon, title, children, className }: { icon?: ReactNode; title: string; children?: ReactNode; className?: string }) {
  return (
    <div className={cn('flex flex-col items-center justify-center gap-2 px-6 py-10 text-center', className)}>
      {icon && <div className="text-faint [&_svg]:size-7">{icon}</div>}
      <div className="text-sm font-medium text-fg">{title}</div>
      {children && <div className="max-w-sm text-xs text-muted">{children}</div>}
    </div>
  );
}

export function Separator({ className, vertical }: { className?: string; vertical?: boolean }) {
  return <div role="separator" className={cn(vertical ? 'w-px self-stretch bg-border' : 'h-px w-full bg-border', className)} />;
}

/** Segmented control — accessible radio group. */
export function Segmented<T extends string>({
  value,
  onChange,
  options,
  className,
  size = 'sm',
  label,
}: {
  value: T;
  onChange: (v: T) => void;
  options: { value: T; label: ReactNode }[];
  className?: string;
  size?: 'xs' | 'sm';
  label: string;
}) {
  return (
    <div role="radiogroup" aria-label={label} className={cn('inline-flex rounded-md border border-border bg-surface-2 p-0.5', className)}>
      {options.map((o) => (
        <button
          key={o.value}
          role="radio"
          aria-checked={value === o.value}
          onClick={() => onChange(o.value)}
          className={cn(
            'cursor-pointer rounded px-2.5 font-medium text-muted transition-colors hover:text-fg',
            size === 'xs' ? 'h-6 text-[11px]' : 'h-7 text-xs',
            value === o.value && 'bg-surface text-fg shadow-card',
          )}
        >
          {o.label}
        </button>
      ))}
    </div>
  );
}

/* --------------------------------------------------------------- Table */
export function Table({ className, ...p }: HTMLAttributes<HTMLTableElement>) {
  return (
    <div className="w-full overflow-x-auto">
      <table className={cn('w-full border-collapse text-sm', className)} {...p} />
    </div>
  );
}
export function Th({ className, ...p }: React.ThHTMLAttributes<HTMLTableCellElement>) {
  return (
    <th
      className={cn('h-9 border-b border-border px-3 text-left text-[11px] font-semibold uppercase tracking-wide text-faint whitespace-nowrap', className)}
      {...p}
    />
  );
}
export function Td({ className, ...p }: React.TdHTMLAttributes<HTMLTableCellElement>) {
  return <td className={cn('h-11 border-b border-border px-3 align-middle', className)} {...p} />;
}
export function Tr({ className, ...p }: HTMLAttributes<HTMLTableRowElement>) {
  return <tr className={cn('transition-colors hover:bg-surface-2/60', className)} {...p} />;
}

/* ------------------------------------------------------- Command palette */
export function CommandRoot({ className, ...p }: ComponentProps<typeof Cmdk>) {
  return <Cmdk className={cn('flex flex-col overflow-hidden text-sm', className)} {...p} />;
}
export function CommandInput({ className, ...p }: ComponentProps<typeof Cmdk.Input>) {
  return (
    <Cmdk.Input
      className={cn('h-11 w-full border-b border-border bg-transparent px-4 text-sm text-fg outline-none placeholder:text-faint', className)}
      {...p}
    />
  );
}
export function CommandList({ className, ...p }: ComponentProps<typeof Cmdk.List>) {
  return <Cmdk.List className={cn('max-h-[50vh] overflow-y-auto p-1.5', className)} {...p} />;
}
export function CommandGroup({ className, ...p }: ComponentProps<typeof Cmdk.Group>) {
  return (
    <Cmdk.Group
      className={cn('[&_[cmdk-group-heading]]:px-2 [&_[cmdk-group-heading]]:pb-1 [&_[cmdk-group-heading]]:pt-2 [&_[cmdk-group-heading]]:text-[11px] [&_[cmdk-group-heading]]:font-semibold [&_[cmdk-group-heading]]:uppercase [&_[cmdk-group-heading]]:tracking-wide [&_[cmdk-group-heading]]:text-faint', className)}
      {...p}
    />
  );
}
export function CommandItem({ className, ...p }: ComponentProps<typeof Cmdk.Item>) {
  return (
    <Cmdk.Item
      className={cn('flex cursor-pointer items-center gap-2.5 rounded-md px-2 py-2 text-fg data-[selected=true]:bg-surface-2 [&_svg]:size-4 [&_svg]:text-muted', className)}
      {...p}
    />
  );
}
export const CommandEmpty = Cmdk.Empty;
