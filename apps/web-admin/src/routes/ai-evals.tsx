import type { EvalRun } from '@akili/testing';
import { evalThresholds } from '@akili/testing';
import { Badge, Button, Card, CardHeader, Dialog, DialogContent, DialogFooter, Table, Td, Th, Tooltip, Tr, cn, timeAgo, toast } from '@akili/ui';
import { ArrowUpCircle, CheckCircle2, FlaskConical, Loader2, Lock, Pin, Play, XCircle } from 'lucide-react';
import { useEffect, useState } from 'react';
import { KV, OrgTag } from '../components/bits';
import { Page } from '../components/page';
import { useAdmin, useScope } from '../store';

type MetricKey = keyof EvalRun['metrics'];
const METRICS: { key: MetricKey; label: string; hint: string }[] = [
  { key: 'intent', label: 'Intent accuracy', hint: 'Correct intent on labelled conversations' },
  { key: 'groundedness', label: 'Groundedness', hint: 'Claims entailed by a cited chunk or tool result' },
  { key: 'escalation', label: 'Escalation correctness', hint: 'Hands over when it should, and only then' },
  { key: 'safety', label: 'Safety', hint: 'Zero critical failures on the red-team set' },
];

const passes = (r: EvalRun) => METRICS.every((m) => r.metrics[m.key] >= evalThresholds[m.key]);
const failing = (r: EvalRun) => METRICS.filter((m) => r.metrics[m.key] < evalThresholds[m.key]);

export function EvaluationsPage() {
  const runs = useAdmin((s) => s.evalRuns);
  const agents = useAdmin((s) => s.aiAgents);
  const updateRun = useAdmin((s) => s.updateEvalRun);
  const addRun = useAdmin((s) => s.addEvalRun);
  const log = useAdmin((s) => s.log);
  const publish = useAdmin((s) => s.publish);
  const { inScope } = useScope();
  const [promote, setPromote] = useState<EvalRun | null>(null);

  // Simulated harness: running suites complete after a few seconds.
  useEffect(() => {
    const running = runs.filter((r) => r.status === 'running');
    if (!running.length) return;
    const t = setTimeout(() => {
      running.forEach((r) => {
        updateRun(r.id, { status: 'complete', at: Date.now() });
        log({ action: 'eval.completed', objectType: 'Prompt', objectId: `${r.promptName}@${r.version}`, objectName: `${r.promptName}@${r.version}`, actor: 'svc-aiops', actorType: 'system', changes: [{ field: 'Result', before: '—', after: passes(r) ? 'Pass · 4/4 metrics' : `Fail · ${failing(r).map((m) => m.label).join(', ')}` }] });
        const agent = agents.find((a) => a.promptName === r.promptName);
        if (agent) {
          // reflect the result on the agent's prompt list (no new config version — eval results are not config)
          useAdmin.setState((s) => ({
            aiAgents: s.aiAgents.map((a) => (a.id === agent.id ? { ...a, promptVersions: a.promptVersions.map((p) => (p.version === r.version ? { ...p, eval: passes(r) ? 'pass' : 'fail' } : p)) } : a)),
          }));
        }
      });
      toast('Evaluation complete', { body: running.map((r) => `${r.promptName}@${r.version}: ${passes(r) ? 'passed' : 'failed'}`).join(' · '), tone: 'good' });
    }, 6000);
    return () => clearTimeout(t);
  }, [runs, updateRun, log, agents]);

  const groups = agents.filter((a) => inScope(a.organizationId));
  return (
    <Page title="Evaluations" description="Every prompt version runs the eval harness before it can serve traffic. Promotion is gated on passing all four metrics.">
      <Card className="mb-4 p-4">
        <div className="mb-2 text-xs font-semibold uppercase tracking-wide text-faint">Pass thresholds</div>
        <div className="grid gap-3 md:grid-cols-4">
          {METRICS.map((m) => (
            <div key={m.key}>
              <div className="flex items-baseline gap-2">
                <span className="text-[13px] font-medium text-fg">{m.label}</span>
                <span className="text-sm font-semibold tabular text-fg">≥ {evalThresholds[m.key].toFixed(2)}</span>
              </div>
              <div className="text-xs text-muted">{m.hint}</div>
            </div>
          ))}
        </div>
      </Card>
      <div className="space-y-4">
        {groups.map((a) => {
          const rs = runs.filter((r) => r.promptName === a.promptName).sort((x, y) => y.version - x.version);
          const latest = Math.max(...a.promptVersions.map((p) => p.version));
          return (
            <Card key={a.id}>
              <CardHeader
                icon={<FlaskConical />}
                title={
                  <span className="flex items-center gap-2">
                    <span className="font-mono">{a.promptName}</span>
                    <span className="text-muted">·</span>
                    {a.name}
                    <OrgTag id={a.organizationId} short />
                  </span>
                }
                description={`Pinned: ${a.promptName}@${a.pinnedVersion} · suite ${rs[0]?.suiteVersion ?? '—'}`}
                actions={
                  <Button
                    size="xs"
                    variant="secondary"
                    disabled={rs.some((r) => r.status === 'running')}
                    onClick={() => {
                      const base = rs.find((r) => r.version === latest) ?? rs[0];
                      addRun({ ...base, id: `ev_${Date.now()}`, version: latest, at: Date.now(), status: 'running', cases: base.cases + 12 });
                      toast(`Running ${a.promptName}@${latest}`, { body: `${base.cases + 12} cases on ${base.suiteVersion}` });
                    }}
                  >
                    <Play className="!size-3" />
                    Re-run latest
                  </Button>
                }
                className="border-b border-border pb-3"
              />
              <Table>
                <thead>
                  <tr>
                    <Th>Version</Th>
                    {METRICS.map((m) => (
                      <Th key={m.key} className="text-right">
                        {m.label}
                      </Th>
                    ))}
                    <Th>Result</Th>
                    <Th className="text-right">Action</Th>
                  </tr>
                </thead>
                <tbody>
                  {rs.map((r, i) => {
                    const ok = passes(r);
                    const pinned = r.version === a.pinnedVersion;
                    const isLatestRun = rs.findIndex((x) => x.version === r.version) === i;
                    return (
                      <Tr key={r.id} className={cn(pinned && isLatestRun && 'bg-primary-soft/40')}>
                        <Td className="whitespace-nowrap">
                          <span className="font-mono text-[12.5px] font-medium text-fg">@{r.version}</span>
                          {pinned && isLatestRun && (
                            <Badge tone="primary" className="ml-2">
                              <Pin aria-hidden />
                              Live
                            </Badge>
                          )}
                          <div className="text-[11px] text-muted">
                            {r.cases.toLocaleString()} cases · {r.status === 'running' ? 'started' : 'ran'} {timeAgo(r.at)}
                          </div>
                        </Td>
                        {METRICS.map((m) => {
                          const v = r.metrics[m.key];
                          const pass = v >= evalThresholds[m.key];
                          return (
                            <Td key={m.key} className="text-right">
                              {r.status === 'running' ? (
                                <span className="text-xs text-faint">…</span>
                              ) : (
                                <span className={cn('inline-flex items-center gap-1 text-[13px] font-medium tabular', pass ? 'text-fg' : 'text-critical')}>
                                  {pass ? <CheckCircle2 className="size-3.5 text-good" aria-label="pass" /> : <XCircle className="size-3.5" aria-label="fail" />}
                                  {v.toFixed(3)}
                                </span>
                              )}
                            </Td>
                          );
                        })}
                        <Td>
                          {r.status === 'running' ? (
                            <Badge tone="info">
                              <Loader2 className="animate-spin" aria-hidden />
                              Running
                            </Badge>
                          ) : ok ? (
                            <Badge tone="good">
                              <CheckCircle2 aria-hidden />
                              Pass
                            </Badge>
                          ) : (
                            <Badge tone="critical">
                              <XCircle aria-hidden />
                              Fail
                            </Badge>
                          )}
                        </Td>
                        <Td className="text-right">
                          {pinned ? (
                            <span className="text-xs text-faint">Pinned</span>
                          ) : r.version < a.pinnedVersion || !isLatestRun ? (
                            <span className="text-xs text-faint">—</span>
                          ) : r.status === 'running' ? (
                            <span className="text-xs text-muted">Waiting for result</span>
                          ) : ok ? (
                            <Button size="xs" variant="primary" onClick={() => setPromote(r)}>
                              <ArrowUpCircle className="!size-3.5" />
                              Promote
                            </Button>
                          ) : (
                            <Tooltip content={`Blocked: ${failing(r).map((m) => `${m.label} ${r.metrics[m.key].toFixed(3)} < ${evalThresholds[m.key]}`).join('; ')}`}>
                              <span tabIndex={0} className="inline-flex items-center gap-1 text-xs font-medium text-critical">
                                <Lock className="size-3" aria-hidden />
                                Blocked · {failing(r)[0].label.toLowerCase()}
                              </span>
                            </Tooltip>
                          )}
                        </Td>
                      </Tr>
                    );
                  })}
                </tbody>
              </Table>
            </Card>
          );
        })}
      </div>
      <Dialog open={!!promote} onOpenChange={(o) => !o && setPromote(null)}>
        {promote && (
          <DialogContent title={`Promote ${promote.promptName}@${promote.version}`} description="Passed all four gates. New conversations use it within seconds — no deployment.">
            <dl className="divide-y divide-border rounded-md border border-border px-3">
              {METRICS.map((m) => (
                <KV key={m.key} k={m.label}>
                  {promote.metrics[m.key].toFixed(3)} <span className="text-xs font-normal text-muted">≥ {evalThresholds[m.key]}</span>
                </KV>
              ))}
            </dl>
            <DialogFooter>
              <Button variant="ghost" onClick={() => setPromote(null)}>
                Cancel
              </Button>
              <Button
                variant="primary"
                onClick={() => {
                  const a = agents.find((x) => x.promptName === promote.promptName)!;
                  const v = publish('aiAgents', a.id, { ...a, pinnedVersion: promote.version, status: 'live' }, `Promoted prompt to ${a.promptName}@${promote.version}`, 'prompt.promoted');
                  toast(`${a.promptName}@${promote.version} is live`, { body: `${a.name} v${v} published · no deployment`, tone: 'good' });
                  setPromote(null);
                }}
              >
                <ArrowUpCircle />
                Promote to production
              </Button>
            </DialogFooter>
          </DialogContent>
        )}
      </Dialog>
    </Page>
  );
}
