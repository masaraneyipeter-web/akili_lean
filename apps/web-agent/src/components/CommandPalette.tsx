import { articles, customers, orgById } from '@akili/testing';
import { useNavigate } from '@tanstack/react-router';
import { CommandEmpty, CommandGroup, CommandInput, CommandItem, CommandList, CommandRoot, DialogPrimitive as D, Kbd } from '@akili/ui';
import { BookOpen, Coffee, Keyboard, ParkingSquare, PlayCircle, Ticket, UserRound, CheckCircle2 } from 'lucide-react';
import { useDesk } from '../store';
import { useUi } from '../ui-store';

export function CommandPalette() {
  const { dialog, close, open, searchKb } = useUi();
  const nav = useNavigate();
  const tickets = useDesk((s) => s.tickets);
  const conversations = useDesk((s) => s.conversations);
  const activeId = useDesk((s) => s.activeId);
  const run = (fn: () => void) => {
    close();
    setTimeout(fn, 0);
  };
  return (
    <D.Root open={dialog === 'palette'} onOpenChange={(o) => !o && close()}>
      <D.Portal>
        <D.Overlay className="fixed inset-0 z-50 bg-black/30 animate-fade-in" />
        <D.Content className="fixed left-1/2 top-[14vh] z-50 w-[600px] max-w-[94vw] -translate-x-1/2 overflow-hidden rounded-xl border border-border bg-surface shadow-pop animate-slide-up">
          <D.Title className="sr-only">Command palette</D.Title>
          <D.Description className="sr-only">Search actions, customers, tickets and knowledge</D.Description>
          <CommandRoot loop>
            <CommandInput placeholder="Search actions, customers, tickets, knowledge…" autoFocus />
            <CommandList>
              <CommandEmpty className="px-3 py-6 text-center text-sm text-muted">No results.</CommandEmpty>
              <CommandGroup heading="Actions">
                {activeId && (
                  <>
                    <CommandItem onSelect={() => run(() => useDesk.getState().requestWrapUp(activeId))}>
                      <CheckCircle2 /> Wrap up current interaction <Kbd className="ml-auto">Ctrl⇧W</Kbd>
                    </CommandItem>
                    <CommandItem onSelect={() => run(() => open('park', activeId))}>
                      <ParkingSquare /> Park current interaction <Kbd className="ml-auto">Ctrl⇧P</Kbd>
                    </CommandItem>
                  </>
                )}
                <CommandItem onSelect={() => run(() => open('break'))}>
                  <Coffee /> Take a break <Kbd className="ml-auto">Ctrl⇧B</Kbd>
                </CommandItem>
                <CommandItem onSelect={() => run(() => nav({ to: '/tickets' }))}>
                  <Ticket /> Go to my tickets
                </CommandItem>
                <CommandItem onSelect={() => run(() => useDesk.getState().simulateHandover())}>
                  <PlayCircle /> Demo: simulate an AI → human handover
                </CommandItem>
                <CommandItem onSelect={() => run(() => open('shortcuts'))}>
                  <Keyboard /> Keyboard shortcuts <Kbd className="ml-auto">?</Kbd>
                </CommandItem>
              </CommandGroup>
              <CommandGroup heading="Customers">
                {customers.map((c) => {
                  const conv = conversations.find((x) => x.customerId === c.id && x.state === 'active');
                  return (
                    <CommandItem
                      key={c.id}
                      value={`${c.name} ${orgById(c.organizationId).name}`}
                      onSelect={() =>
                        run(() => {
                          if (conv) {
                            useDesk.getState().setActive(conv.id);
                            nav({ to: '/' });
                          } else nav({ to: '/tickets' });
                        })
                      }
                    >
                      <UserRound />
                      {c.name}
                      <span className="text-xs text-muted">{orgById(c.organizationId).short}</span>
                      {conv && <span className="ml-auto text-xs text-primary">active</span>}
                    </CommandItem>
                  );
                })}
              </CommandGroup>
              <CommandGroup heading="Tickets">
                {tickets.slice(0, 8).map((t) => (
                  <CommandItem key={t.id} value={`#${t.number} ${t.subject}`} onSelect={() => run(() => nav({ to: '/tickets/$ticketId', params: { ticketId: t.id } }))}>
                    <Ticket />
                    <span className="tabular text-muted">#{t.number}</span> {t.subject}
                  </CommandItem>
                ))}
              </CommandGroup>
              <CommandGroup heading="Knowledge">
                {articles
                  .filter((a) => a.status === 'published')
                  .map((a) => (
                    <CommandItem key={a.id} value={`kb ${a.title}`} onSelect={() => run(() => (nav({ to: '/' }), searchKb(a.title)))}>
                      <BookOpen /> {a.title}
                      <span className="ml-auto text-xs text-muted">{a.kb}</span>
                    </CommandItem>
                  ))}
              </CommandGroup>
            </CommandList>
          </CommandRoot>
        </D.Content>
      </D.Portal>
    </D.Root>
  );
}
