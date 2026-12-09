import type { Disposition } from '@akili/testing';
import { Button, Card, CardBody, CardHeader, Input } from '@akili/ui';
import { ChevronRight, CornerDownRight, FolderTree, Plus, Trash2 } from 'lucide-react';
import { useState } from 'react';
import { LockNote } from '../components/bits';
import { Page } from '../components/page';
import { VersionBar, useVersioned } from '../components/versioning';
import { useAdmin } from '../store';

/** Simulated usage over the last 30 days, by disposition id. */
const usage: Record<string, number> = { d_res_info: 6120, d_res_credit: 1404, d_res_change: 2210, d_fu_3p: 612, d_fu_cust: 940, d_fu_int: 288, d_esc_tl: 164, d_esc_comp: 71, d_nr_abandon: 830, d_nr_wrong: 96 };

export function DispositionsPage() {
  const { form, patch, dirty, reset } = useVersioned('dispositionSets', 'ds_tenant');
  const queues = useAdmin((s) => s.queues);
  const [newTop, setNewTop] = useState('');
  if (!form) return null;
  const tree = form.tree;
  const setTree = (t: Disposition[]) => patch({ tree: t });
  const rename = (id: string, label: string) => setTree(tree.map((n) => (n.id === id ? { ...n, label } : { ...n, children: n.children?.map((c) => (c.id === id ? { ...c, label } : c)) })));
  const remove = (id: string) => setTree(tree.filter((n) => n.id !== id).map((n) => ({ ...n, children: n.children?.filter((c) => c.id !== id) })));
  const addChild = (parent: string, label: string) => setTree(tree.map((n) => (n.id === parent ? { ...n, children: [...(n.children ?? []), { id: `d_${Date.now().toString(36)}`, label }] } : n)));
  const total = Object.values(usage).reduce((a, b) => a + b, 0);
  const required = queues.filter((q) => q.dispositionRequired).length;

  return (
    <Page title="Dispositions" description="The wrap-up codes agents choose when finishing a conversation. Two levels: outcome → reason. Used in reporting and to train AI routing; renaming keeps historical data intact.">
      <VersionBar kind="dispositionSets" id={form.id} form={form} dirty={dirty} onReset={reset} />
      <div className="grid gap-4 xl:grid-cols-[minmax(0,1fr)_320px]">
        <Card>
          <CardHeader title={form.name} description="Applies to every organisation unless a queue overrides it." icon={<FolderTree />} />
          <ul className="divide-y divide-border">
            {tree.map((n) => (
              <li key={n.id} className="px-4 py-3">
                <div className="flex items-center gap-2">
                  <ChevronRight className="size-4 text-muted" aria-hidden />
                  <Input aria-label={`Outcome ${n.label}`} value={n.label} onChange={(e) => rename(n.id, e.target.value)} className="h-8 w-64 font-medium" />
                  <span className="text-xs tabular text-muted">{(n.children ?? []).reduce((a, c) => a + (usage[c.id] ?? 0), 0).toLocaleString()} uses · 30 d</span>
                  <Button size="xs" variant="ghost" className="ml-auto" aria-label={`Remove ${n.label}`} disabled={(n.children ?? []).some((c) => (usage[c.id] ?? 0) > 0)} title={(n.children ?? []).some((c) => (usage[c.id] ?? 0) > 0) ? 'In use — retire its reasons first' : undefined} onClick={() => remove(n.id)}>
                    <Trash2 />
                  </Button>
                </div>
                <ul className="ml-6 mt-2 space-y-1.5">
                  {(n.children ?? []).map((c) => {
                    const u = usage[c.id] ?? 0;
                    return (
                      <li key={c.id} className="flex items-center gap-2">
                        <CornerDownRight className="size-3.5 text-faint" aria-hidden />
                        <Input aria-label={`Reason ${c.label}`} value={c.label} onChange={(e) => rename(c.id, e.target.value)} className="h-7 w-64 text-[13px]" />
                        <span className="flex w-40 items-center gap-2" aria-label={`${u} uses in 30 days`}>
                          <span className="h-1.5 flex-1 overflow-hidden rounded-full bg-surface-2">
                            <span className="block h-full rounded-full bg-primary/70" style={{ width: `${(u / 6120) * 100}%` }} />
                          </span>
                          <span className="w-12 text-right text-[11px] tabular text-muted">{u.toLocaleString()}</span>
                        </span>
                        <Button size="xs" variant="ghost" aria-label={`Remove ${c.label}`} onClick={() => remove(c.id)}>
                          <Trash2 />
                        </Button>
                      </li>
                    );
                  })}
                  <AddReason onAdd={(l) => addChild(n.id, l)} parent={n.label} />
                </ul>
              </li>
            ))}
          </ul>
          <form
            className="flex items-center gap-2 border-t border-border p-3"
            onSubmit={(e) => {
              e.preventDefault();
              if (!newTop.trim()) return;
              setTree([...tree, { id: `d_${Date.now().toString(36)}`, label: newTop.trim(), children: [] }]);
              setNewTop('');
            }}
          >
            <Input aria-label="New outcome" value={newTop} onChange={(e) => setNewTop(e.target.value)} placeholder="New outcome, e.g. Transferred" className="w-64" />
            <Button type="submit" size="sm" disabled={!newTop.trim()}>
              <Plus />
              Add outcome
            </Button>
          </form>
        </Card>
        <aside className="space-y-4">
          <Card>
            <CardHeader title="Usage · 30 days" />
            <CardBody className="space-y-2 text-[13px]">
              <div className="flex justify-between">
                <span className="text-muted">Dispositions recorded</span>
                <span className="font-medium tabular text-fg">{total.toLocaleString()}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-muted">Queues requiring a disposition</span>
                <span className="font-medium tabular text-fg">
                  {required} / {queues.length}
                </span>
              </div>
              <div className="flex justify-between">
                <span className="text-muted">AI-suggested, agent accepted</span>
                <span className="font-medium tabular text-fg">81%</span>
              </div>
            </CardBody>
          </Card>
          <LockNote title="History is preserved">
            Removing a reason retires it for new wrap-ups only. Past conversations keep the code they were given, so reports stay comparable across versions.
          </LockNote>
        </aside>
      </div>
    </Page>
  );
}

function AddReason({ onAdd, parent }: { onAdd: (l: string) => void; parent: string }) {
  const [v, setV] = useState('');
  return (
    <li>
      <form
        className="flex items-center gap-2"
        onSubmit={(e) => {
          e.preventDefault();
          if (!v.trim()) return;
          onAdd(v.trim());
          setV('');
        }}
      >
        <Plus className="size-3.5 text-faint" aria-hidden />
        <Input aria-label={`Add reason under ${parent}`} value={v} onChange={(e) => setV(e.target.value)} placeholder="Add reason" className="h-7 w-64 border-dashed text-[13px]" />
        {v.trim() && (
          <Button type="submit" size="xs">
            Add
          </Button>
        )}
      </form>
    </li>
  );
}
