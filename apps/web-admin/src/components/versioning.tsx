import type { FieldChange, VersionEntry, VersionMeta } from '@akili/testing';
import { Badge, Button, Dialog, DialogContent, DialogFooter, Input, Label, cn, timeAgo, dateTime, toast } from '@akili/ui';
import { Archive, CheckCircle2, CircleDot, GitCommitVertical, History, Loader2, RotateCcw, Rocket, Save, Undo2, Zap } from 'lucide-react';
import { useEffect, useMemo, useRef, useState } from 'react';
import { diffEntities, stripMeta } from '../lib/diff';
import { LIVE, isStoredOnly, liveWrites } from '../lib/live';
import { useAdmin, type EntityOf, type Kind } from '../store';

/* ------------------------------------------------------------------ hook */

/**
 * Local editable copy of a versioned config object. Edits stay local until
 * "Save draft" or "Publish"; publishing makes them live with no deployment.
 */
export function useVersioned<K extends Kind>(kind: K, id: string) {
  const entity = useAdmin((s) => (s[kind] as unknown as { id: string }[]).find((e) => e.id === id)) as EntityOf<K> | undefined;
  const [form, setForm] = useState<EntityOf<K> | undefined>(entity);
  const seen = useRef(entity);
  useEffect(() => {
    if (entity !== seen.current) {
      seen.current = entity;
      setForm(entity);
    }
  }, [entity]);
  const dirty = useMemo(() => !!form && !!entity && JSON.stringify(stripMeta(form)) !== JSON.stringify(stripMeta(entity)), [form, entity]);
  const patch = (p: Partial<EntityOf<K>>) => setForm((f) => (f ? ({ ...f, ...p } as EntityOf<K>) : f));
  const reset = () => setForm(entity);
  return { entity, form, setForm, patch, dirty, reset };
}

/* ------------------------------------------------------------- VersionBar */

export function VersionStatus({ meta, className }: { meta: VersionMeta; className?: string }) {
  return meta.status === 'draft' ? (
    <Badge tone="note" className={className}>
      <CircleDot aria-hidden />
      Draft v{meta.version}
    </Badge>
  ) : (
    <Badge tone="good" className={className}>
      <CheckCircle2 aria-hidden />
      Live v{meta.liveVersion}
    </Badge>
  );
}

export function VersionBar<K extends Kind>({
  kind,
  id,
  form,
  dirty,
  onReset,
  className,
  canPublish = true,
  publishBlockedReason,
  onPublished,
}: {
  kind: K;
  id: string;
  form?: EntityOf<K>;
  dirty: boolean;
  onReset: () => void;
  className?: string;
  canPublish?: boolean;
  publishBlockedReason?: string;
  onPublished?: (version: number) => void;
}) {
  const entity = useAdmin((s) => (s[kind] as unknown as { id: string; meta: VersionMeta }[]).find((e) => e.id === id));
  const saveDraft = useAdmin((s) => s.saveDraft);
  const discardDraft = useAdmin((s) => s.discardDraft);
  const [publishOpen, setPublishOpen] = useState(false);
  const [historyOpen, setHistoryOpen] = useState(false);
  const [flash, setFlash] = useState<{ v: number; ms: number } | null>(null);
  useEffect(() => {
    if (!flash) return;
    const t = setTimeout(() => setFlash(null), 9000);
    return () => clearTimeout(t);
  }, [flash]);
  if (!entity || !form) return null;
  const meta = entity.meta;
  const nextVersion = meta.status === 'draft' ? meta.version : meta.version + 1;

  return (
    <div className={cn('sticky top-0 z-20 -mx-6 mb-4 border-b border-border bg-bg/90 px-6 py-2.5 backdrop-blur', className)}>
      <div className="flex flex-wrap items-center gap-x-3 gap-y-2">
        <GitCommitVertical className="size-4 text-muted" aria-hidden />
        <VersionStatus meta={meta} />
        {dirty && (
          <Badge tone="warn">
            <CircleDot aria-hidden />
            Unsaved changes
          </Badge>
        )}
        <div className="min-w-0 flex-1 truncate text-xs text-muted" aria-live="polite">
          {flash ? (
            <span className="inline-flex items-center gap-1.5 font-medium text-good">
              <Zap className="size-3.5" aria-hidden />
              Published v{flash.v} · live in {(flash.ms / 1000).toFixed(1)} s · no deployment
            </span>
          ) : meta.status === 'draft' ? (
            <>
              Draft saved {timeAgo(meta.updatedAt)} by {meta.updatedBy} · {meta.liveVersion > 0 ? `v${meta.liveVersion} is serving traffic` : 'not yet serving traffic'}
            </>
          ) : (
            <>
              Published {timeAgo(meta.updatedAt)} by {meta.updatedBy}
            </>
          )}
        </div>
        <div className="flex items-center gap-1.5">
          <Button size="sm" variant="ghost" onClick={() => setHistoryOpen(true)}>
            <History />
            History
            <span className="text-faint">({meta.history.length})</span>
          </Button>
          {dirty ? (
            <Button size="sm" variant="ghost" onClick={onReset}>
              <Undo2 />
              Discard changes
            </Button>
          ) : (
            meta.status === 'draft' &&
            meta.liveVersion > 0 && (
              <Button
                size="sm"
                variant="ghost"
                onClick={() => {
                  discardDraft(kind, id);
                  toast(`Draft v${meta.version} discarded`, { body: `v${meta.liveVersion} remains live.` });
                }}
              >
                <Undo2 />
                Discard draft
              </Button>
            )
          )}
          <Button
            size="sm"
            disabled={!dirty}
            onClick={() => {
              const v = saveDraft(kind, id, form);
              if (!LIVE) toast(`Draft v${v} saved`, { body: 'Not live yet — publish when ready. Audited.', tone: 'info' });
              else void liveWrites.settled().then((ok) => ok && toast(`Draft v${v} saved`, { body: 'Not live yet — publish when ready. Audited.', tone: 'info' }));
            }}
          >
            <Save />
            Save draft
          </Button>
          <Button size="sm" variant="primary" disabled={(!dirty && meta.status !== 'draft') || !canPublish} title={!canPublish ? publishBlockedReason : undefined} onClick={() => setPublishOpen(true)}>
            <Rocket />
            Publish v{nextVersion}
          </Button>
        </div>
      </div>
      {isStoredOnly(kind) && (
        <p className="mt-2 flex items-center gap-1.5 text-xs text-muted">
          <Archive className="size-3.5 shrink-0" aria-hidden />
          Saved and versioned, but this deployment does not act on this setting yet.
        </p>
      )}
      <PublishDialog
        open={publishOpen}
        onOpenChange={setPublishOpen}
        kind={kind}
        id={id}
        form={form}
        version={nextVersion}
        onDone={(v, ms) => {
          setFlash({ v, ms });
          onPublished?.(v);
        }}
      />
      <HistoryDrawer open={historyOpen} onOpenChange={setHistoryOpen} kind={kind} id={id} />
    </div>
  );
}

/* ---------------------------------------------------------- PublishDialog */

export function PublishDialog<K extends Kind>({
  open,
  onOpenChange,
  kind,
  id,
  form,
  version,
  onDone,
}: {
  open: boolean;
  onOpenChange: (o: boolean) => void;
  kind: K;
  id: string;
  form: EntityOf<K>;
  version: number;
  onDone?: (v: number, ms: number) => void;
}) {
  const baseline = useAdmin((s) => s.baseline);
  const publish = useAdmin((s) => s.publish);
  const [note, setNote] = useState('');
  const [busy, setBusy] = useState(false);
  const changes = useMemo(() => (open ? diffEntities(baseline(kind, id), stripMeta(form)) : []), [open, baseline, kind, id, form]);
  return (
    <Dialog open={open} onOpenChange={(o) => !busy && onOpenChange(o)}>
      <DialogContent
        title={`Publish version ${version}`}
        description={
          LIVE
            ? isStoredOnly(kind)
              ? 'Stored as the live version and recorded in the audit log. This deployment does not act on this setting yet.'
              : 'Takes effect as soon as it is saved. No deployment. Recorded in the audit log.'
            : 'Takes effect in seconds across cell eu-1. No deployment, no engineering involvement. Recorded in the audit log.'
        }
        className="w-[560px]"
      >
        <SectionDiff changes={changes} />
        <div className="mt-4">
          <Label htmlFor="pub-note">Change note (shown in version history and audit log)</Label>
          <Input id="pub-note" value={note} onChange={(e) => setNote(e.target.value)} placeholder="e.g. Relax overflow for weekend staffing" />
        </div>
        <DialogFooter>
          <Button variant="ghost" onClick={() => onOpenChange(false)} disabled={busy}>
            Cancel
          </Button>
          <Button
            variant="primary"
            disabled={busy}
            onClick={() => {
              setBusy(true);
              if (LIVE) {
                const t0 = performance.now();
                const v = publish(kind, id, form, note.trim() || undefined);
                void liveWrites.settled().then((ok) => {
                  setBusy(false);
                  onOpenChange(false);
                  if (!ok) return;
                  setNote('');
                  const ms = Math.round(performance.now() - t0);
                  toast(`Published v${v} · live in ${(ms / 1000).toFixed(1)} s`, { body: 'No deployment. Change recorded in the audit log.', tone: 'good', ms: 5000 });
                  onDone?.(v, ms);
                });
                return;
              }
              const ms = 600 + Math.round(Math.random() * 900);
              setTimeout(() => {
                const v = publish(kind, id, form, note.trim() || undefined);
                setBusy(false);
                setNote('');
                onOpenChange(false);
                toast(`Published v${v} · live in ${(ms / 1000).toFixed(1)} s`, { body: 'No deployment. Change recorded in the audit log.', tone: 'good', ms: 5000 });
                onDone?.(v, ms);
              }, ms);
            }}
          >
            {busy ? <Loader2 className="animate-spin" /> : <Rocket />}
            {busy ? 'Publishing…' : `Publish v${version}`}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

export function SectionDiff({ changes, empty = 'No field changes compared with the live version.' }: { changes: FieldChange[]; empty?: string }) {
  if (!changes.length) return <p className="rounded-md border border-dashed border-border px-3 py-3 text-xs text-muted">{empty}</p>;
  return (
    <div className="overflow-hidden rounded-md border border-border">
      <table className="w-full text-xs">
        <thead className="bg-surface-2 text-left text-[11px] uppercase tracking-wide text-faint">
          <tr>
            <th className="px-3 py-1.5 font-semibold">Field</th>
            <th className="px-3 py-1.5 font-semibold">Before</th>
            <th className="px-3 py-1.5 font-semibold">After</th>
          </tr>
        </thead>
        <tbody>
          {changes.map((c, i) => (
            <tr key={i} className="border-t border-border align-top">
              <td className="px-3 py-1.5 font-medium text-fg">{c.field}</td>
              <td className="px-3 py-1.5 text-muted">
                <span className="rounded bg-critical-soft px-1 text-critical line-through decoration-critical/50">{c.before}</span>
              </td>
              <td className="px-3 py-1.5 text-fg">
                <span className="rounded bg-good-soft px-1 text-good">{c.after}</span>
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

/* ----------------------------------------------------------- HistoryDrawer */

const stateBadge: Record<VersionEntry['state'], { tone: 'good' | 'note' | 'neutral' | 'warn'; label: string }> = {
  live: { tone: 'good', label: 'Live' },
  draft: { tone: 'note', label: 'Draft' },
  superseded: { tone: 'neutral', label: 'Superseded' },
  rolled_back: { tone: 'warn', label: 'Rolled back' },
};

export function HistoryDrawer({ open, onOpenChange, kind, id }: { open: boolean; onOpenChange: (o: boolean) => void; kind: Kind; id: string }) {
  const entity = useAdmin((s) => (s[kind] as unknown as { id: string; name: string; meta: VersionMeta }[]).find((e) => e.id === id));
  const restore = useAdmin((s) => s.restoreVersion);
  if (!entity) return null;
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent side="right" title="Version history" description={`${entity.name} · every change is versioned and audited`} className="w-[480px]">
        <ol className="relative space-y-4 border-l border-border pl-5">
          {entity.meta.history.map((h) => (
            <li key={`${h.version}-${h.state}`} className="relative">
              <span className={cn('absolute -left-[26px] top-1 size-3 rounded-full border-2 border-surface', h.state === 'live' ? 'bg-good' : h.state === 'draft' ? 'bg-note' : 'bg-border-strong')} aria-hidden />
              <div className="flex flex-wrap items-center gap-2">
                <span className="text-sm font-semibold text-fg">v{h.version}</span>
                <Badge tone={stateBadge[h.state].tone}>{stateBadge[h.state].label}</Badge>
                <span className="text-xs text-muted" title={new Date(h.at).toLocaleString()}>
                  {dateTime(h.at)}
                </span>
              </div>
              <div className="mt-1 text-[13px] text-fg">{h.note}</div>
              <div className="mt-0.5 text-xs text-muted">by {h.actor}</div>
              {h.changes.length > 0 && (
                <ul className="mt-2 space-y-1 rounded-md bg-surface-2 p-2 text-xs">
                  {h.changes.slice(0, 6).map((c, i) => (
                    <li key={i} className="flex flex-wrap gap-x-1.5">
                      <span className="font-medium text-fg">{c.field}:</span>
                      <span className="text-muted line-through">{c.before}</span>
                      <span aria-hidden className="text-faint">
                        →
                      </span>
                      <span className="sr-only">changed to</span>
                      <span className="text-fg">{c.after}</span>
                    </li>
                  ))}
                  {h.changes.length > 6 && <li className="text-faint">+{h.changes.length - 6} more</li>}
                </ul>
              )}
              {h.snapshot && h.state === 'superseded' && (
                <Button
                  size="xs"
                  variant="secondary"
                  className="mt-2"
                  onClick={() => {
                    restore(kind, id, h.version);
                    onOpenChange(false);
                    toast(`v${h.version} restored as a draft`, { body: 'Review and publish to make it live.' });
                  }}
                >
                  <RotateCcw className="!size-3" />
                  Restore as draft
                </Button>
              )}
            </li>
          ))}
        </ol>
        {entity.meta.history.length < entity.meta.version && (
          <p className="mt-4 text-xs text-faint">Showing the {entity.meta.history.length} most recent of {entity.meta.version} versions. The full history is in the audit log.</p>
        )}
      </DialogContent>
    </Dialog>
  );
}

/** Compact "v12 · 2 d ago" cell for list tables. */
export function VersionCell({ meta }: { meta: VersionMeta }) {
  return (
    <span className="inline-flex flex-col">
      <span className="inline-flex items-center gap-1.5">
        <VersionStatus meta={meta} />
      </span>
      <span className="mt-0.5 text-[11px] text-faint">{timeAgo(meta.updatedAt)}</span>
    </span>
  );
}
