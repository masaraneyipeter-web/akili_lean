import { customerById, dispositions } from '@akili/testing';
import { AiBadge, Button, Dialog, DialogContent, DialogFooter, Field, Kbd, Textarea, cn, toast } from '@akili/ui';
import { useEffect, useState } from 'react';
import { useDesk } from '../store';

/** Auto wrap-up: the AI proposes disposition and notes; the agent confirms (one keystroke if unchanged). */
export function WrapUpDialog() {
  const id = useDesk((s) => s.wrapUpFor);
  const conv = useDesk((s) => s.conversations.find((c) => c.id === s.wrapUpFor));
  const close = () => useDesk.getState().requestWrapUp(null);
  const complete = useDesk((s) => s.complete);
  const proposed = conv?.handover ? 'd_res_credit' : conv?.channel === 'email' ? 'd_fu_cust' : 'd_fu_3p';
  const proposedNote = conv?.handover
    ? `${conv.handover.summary.wants}. ${conv.handover.summary.outstanding.join('; ')}.`
    : conv
      ? `Customer contacted about ${conv.tags[0] ?? 'their request'}. Follow-up in progress.`
      : '';
  const [disp, setDisp] = useState(proposed);
  const [note, setNote] = useState(proposedNote);
  useEffect(() => {
    setDisp(proposed);
    setNote(proposedNote);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [id]);
  if (!conv) return null;
  const cust = customerById(conv.customerId);
  const label = dispositions.flatMap((d) => d.children ?? []).find((d) => d.id === disp)?.label ?? disp;
  const submit = () => {
    complete(conv.id, label, note);
    toast('Interaction completed', { tone: 'good', body: `${cust.name} · ${label}` + (disp === proposed && note === proposedNote ? ' · AI wrap-up accepted unchanged' : ' · edited') });
    const pending = useDesk.getState().pendingState;
    if (pending && !useDesk.getState().conversations.some((c) => c.state === 'active')) useDesk.getState().setAgentState(pending.state, pending.reason);
  };
  return (
    <Dialog open={!!id} onOpenChange={(o) => !o && close()}>
      <DialogContent title={`Wrap up · ${cust.name}`} description="AI-proposed disposition and notes. Change anything — your edits are recorded.">
        <form
          onSubmit={(e) => {
            e.preventDefault();
            submit();
          }}
          onKeyDown={(e) => {
            if (e.key === 'Enter' && (e.ctrlKey || e.metaKey)) submit();
          }}
        >
          <div className="mb-1 flex items-center gap-2 text-xs font-medium text-muted">
            Disposition <AiBadge label="proposed" />
          </div>
          <div className="grid grid-cols-2 gap-3" role="radiogroup" aria-label="Disposition">
            {dispositions.map((g) => (
              <fieldset key={g.id} className="space-y-1">
                <legend className="mb-1 text-[11px] font-semibold uppercase tracking-wide text-faint">{g.label}</legend>
                {g.children?.map((d) => (
                  <label
                    key={d.id}
                    className={cn('flex cursor-pointer items-center gap-2 rounded-md border px-2.5 py-1.5 text-xs', disp === d.id ? 'border-primary bg-primary-soft text-primary-soft-fg' : 'border-border hover:bg-surface-2')}
                  >
                    <input type="radio" name="disp" className="accent-[var(--primary)]" checked={disp === d.id} onChange={() => setDisp(d.id)} />
                    {d.label}
                    {d.id === proposed && <span className="ml-auto text-[10px] text-ai">AI</span>}
                  </label>
                ))}
              </fieldset>
            ))}
          </div>
          <Field label="Wrap-up note (internal)" className="mt-4">
            <Textarea rows={3} value={note} onChange={(e) => setNote(e.target.value)} />
          </Field>
          <DialogFooter>
            <span className="mr-auto text-[11px] text-faint">
              <Kbd>Ctrl</Kbd> <Kbd>↵</Kbd> to confirm
            </span>
            <Button variant="ghost" onClick={close}>
              Cancel
            </Button>
            <Button variant="primary" type="submit">
              Complete
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
