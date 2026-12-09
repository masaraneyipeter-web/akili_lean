import { Dialog, DialogContent, Kbd } from '@akili/ui';
import { useUi } from '../ui-store';

const GROUPS: { title: string; items: [string, string][] }[] = [
  {
    title: 'Work',
    items: [
      ['Ctrl K', 'Command palette — actions, customers, tickets, knowledge'],
      ['Ctrl ⇧ A', 'Accept offered work item'],
      ['Ctrl ⇧ R', 'Reject offer (asks for a reason)'],
      ['Alt 1–9', 'Jump to work-list slot'],
      ['Ctrl ] / Ctrl [', 'Next / previous interaction'],
      ['Ctrl ⇧ P', 'Park (asks for a follow-up time)'],
      ['Ctrl ⇧ E', 'Escalate to supervisor'],
      ['Ctrl ⇧ W', 'Wrap up (disposition)'],
      ['Ctrl ⇧ B', 'Break (reason picker)'],
    ],
  },
  {
    title: 'Conversation',
    items: [
      ['Ctrl ↵', 'Send message / email'],
      ['/', 'Canned responses (in composer)'],
      ['Ctrl ⇧ S', 'Insert top suggestion (editable)'],
      ['Ctrl ⇧ N', 'Switch composer to internal note'],
      ['Ctrl ⇧ H', 'Expand / collapse handover summary'],
      ['Ctrl ⇧ K', 'Knowledge search'],
      ['Ctrl ⇧ V', 'Step-up verification'],
      ['Esc', 'Close overlay / cancel picker'],
      ['?', 'This cheat-sheet'],
    ],
  },
];

export function ShortcutSheet() {
  const { dialog, close } = useUi();
  return (
    <Dialog open={dialog === 'shortcuts'} onOpenChange={(o) => !o && close()}>
      <DialogContent title="Keyboard shortcuts" description="Every action works without a mouse. No destructive action uses a single unmodified key." className="w-[760px]">
        <div className="grid grid-cols-2 gap-6">
          {GROUPS.map((g) => (
            <div key={g.title}>
              <h3 className="mb-2 text-[11px] font-semibold uppercase tracking-wide text-faint">{g.title}</h3>
              <dl className="space-y-1.5">
                {g.items.map(([k, v]) => (
                  <div key={k} className="flex items-center justify-between gap-3 text-sm">
                    <dt className="text-fg">{v}</dt>
                    <dd className="flex shrink-0 gap-0.5">
                      {k.split(' ').map((p, i) => (
                        <Kbd key={i}>{p}</Kbd>
                      ))}
                    </dd>
                  </div>
                ))}
              </dl>
            </div>
          ))}
        </div>
      </DialogContent>
    </Dialog>
  );
}
