import { Dialog as D, DropdownMenu as DM, Popover as P, Tooltip as T, Tabs as Tb, Switch as Sw } from 'radix-ui';
import { X } from 'lucide-react';
import type { ComponentProps, ReactNode } from 'react';
import { cn } from '../lib/cn';

/* ----------------------------------------------------------------- Dialog */
export const Dialog = D.Root;
export { D as DialogPrimitive };
export const DialogTrigger = D.Trigger;
export const DialogClose = D.Close;

export function DialogContent({
  title,
  description,
  children,
  className,
  side,
  ...p
}: ComponentProps<typeof D.Content> & { title: ReactNode; description?: ReactNode; side?: 'right' }) {
  return (
    <D.Portal>
      <D.Overlay className="fixed inset-0 z-50 bg-black/35 animate-fade-in" />
      <D.Content
        className={cn(
          'fixed z-50 flex flex-col border border-border bg-surface shadow-pop animate-slide-up focus:outline-none',
          side === 'right'
            ? 'inset-y-0 right-0 w-[420px] max-w-[92vw] rounded-none'
            : 'left-1/2 top-[12vh] w-[520px] max-w-[94vw] -translate-x-1/2 rounded-xl max-h-[76vh]',
          className,
        )}
        {...p}
      >
        <div className="flex items-start justify-between gap-4 border-b border-border px-5 py-3.5">
          <div>
            <D.Title className="text-[15px] font-semibold text-fg">{title}</D.Title>
            {description ? (
              <D.Description className="mt-0.5 text-xs text-muted">{description}</D.Description>
            ) : (
              <D.Description className="sr-only">{typeof title === 'string' ? title : 'Dialog'}</D.Description>
            )}
          </div>
          <D.Close className="rounded p-1 text-muted hover:bg-surface-2 hover:text-fg" aria-label="Close">
            <X className="size-4" />
          </D.Close>
        </div>
        <div className="min-h-0 flex-1 overflow-y-auto px-5 py-4">{children}</div>
      </D.Content>
    </D.Portal>
  );
}

export function DialogFooter({ children, className }: { children: ReactNode; className?: string }) {
  return <div className={cn('mt-5 flex items-center justify-end gap-2', className)}>{children}</div>;
}

/* ----------------------------------------------------------- DropdownMenu */
export const Menu = DM.Root;
export const MenuTrigger = DM.Trigger;
export const MenuGroup = DM.Group;
export const MenuSub = DM.Sub;

export function MenuContent({ className, align = 'start', sideOffset = 6, ...p }: ComponentProps<typeof DM.Content>) {
  return (
    <DM.Portal>
      <DM.Content
        align={align}
        sideOffset={sideOffset}
        className={cn(
          'z-50 min-w-48 rounded-lg border border-border bg-surface p-1 text-sm shadow-pop animate-fade-in',
          className,
        )}
        {...p}
      />
    </DM.Portal>
  );
}
export function MenuItem({ className, ...p }: ComponentProps<typeof DM.Item>) {
  return (
    <DM.Item
      className={cn(
        'flex cursor-pointer select-none items-center gap-2 rounded px-2 py-1.5 text-fg outline-none data-[highlighted]:bg-surface-2 data-[disabled]:opacity-50 [&_svg]:size-4 [&_svg]:text-muted',
        className,
      )}
      {...p}
    />
  );
}
export function MenuLabel({ className, ...p }: ComponentProps<typeof DM.Label>) {
  return <DM.Label className={cn('px-2 pb-1 pt-1.5 text-[11px] font-semibold uppercase tracking-wide text-faint', className)} {...p} />;
}
export function MenuSeparator({ className, ...p }: ComponentProps<typeof DM.Separator>) {
  return <DM.Separator className={cn('my-1 h-px bg-border', className)} {...p} />;
}

/* ---------------------------------------------------------------- Popover */
export const Popover = P.Root;
export const PopoverTrigger = P.Trigger;
export const PopoverAnchor = P.Anchor;
export function PopoverContent({ className, sideOffset = 6, ...p }: ComponentProps<typeof P.Content>) {
  return (
    <P.Portal>
      <P.Content
        sideOffset={sideOffset}
        className={cn('z-50 rounded-lg border border-border bg-surface p-3 text-sm shadow-pop animate-fade-in focus:outline-none', className)}
        {...p}
      />
    </P.Portal>
  );
}

/* ---------------------------------------------------------------- Tooltip */
export const TooltipProvider = T.Provider;
export function Tooltip({
  content,
  children,
  side = 'top',
}: {
  content: ReactNode;
  children: ReactNode;
  side?: 'top' | 'bottom' | 'left' | 'right';
}) {
  return (
    <T.Root>
      <T.Trigger asChild>{children}</T.Trigger>
      <T.Portal>
        <T.Content
          side={side}
          sideOffset={6}
          className="z-[60] max-w-72 rounded-md bg-fg px-2 py-1 text-xs text-bg shadow-pop animate-fade-in"
        >
          {content}
        </T.Content>
      </T.Portal>
    </T.Root>
  );
}

/* ------------------------------------------------------------------- Tabs */
export const Tabs = Tb.Root;
export const TabsContent = Tb.Content;
export function TabsList({ className, ...p }: ComponentProps<typeof Tb.List>) {
  return <Tb.List className={cn('flex items-center gap-0.5 border-b border-border', className)} {...p} />;
}
export function TabsTrigger({ className, ...p }: ComponentProps<typeof Tb.Trigger>) {
  return (
    <Tb.Trigger
      className={cn(
        '-mb-px inline-flex h-9 cursor-pointer items-center gap-1.5 border-b-2 border-transparent px-2.5 text-[13px] font-medium text-muted transition-colors hover:text-fg data-[state=active]:border-primary data-[state=active]:text-fg [&_svg]:size-3.5',
        className,
      )}
      {...p}
    />
  );
}

/* ----------------------------------------------------------------- Switch */
export function Switch({ className, ...p }: ComponentProps<typeof Sw.Root>) {
  return (
    <Sw.Root
      className={cn(
        'relative inline-flex h-5 w-9 shrink-0 cursor-pointer items-center rounded-full border border-transparent bg-border-strong transition-colors data-[state=checked]:bg-primary disabled:cursor-not-allowed disabled:opacity-50',
        className,
      )}
      {...p}
    >
      <Sw.Thumb className="block size-4 translate-x-0.5 rounded-full bg-white shadow transition-transform data-[state=checked]:translate-x-[17px]" />
    </Sw.Root>
  );
}
