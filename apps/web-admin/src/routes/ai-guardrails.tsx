import type { GuardrailRule } from '@akili/testing';
import { Badge, Button, Card, CardBody, CardHeader, Input, Segmented, Select, Switch, Textarea, cn } from '@akili/ui';
import { Ban, CheckCircle2, FileWarning, Lock, Plus, ShieldCheck, ShieldOff, Trash2 } from 'lucide-react';
import { useId, useMemo, useState } from 'react';
import { OrgTag } from '../components/bits';
import { Page } from '../components/page';
import { VersionBar, useVersioned } from '../components/versioning';
import { useAdmin } from '../store';

const catLabel: Record<GuardrailRule['category'], string> = {
  redaction: 'PII & PAN redaction — before anything is persisted',
  compliance: 'Compliance signals — hard interrupt',
  grounding: 'Grounding',
  security: 'Security',
  topic: 'Topics',
};

/** Tiny client-side preview of the redaction pass. */
function luhn(d: string) {
  let sum = 0;
  let alt = false;
  for (let i = d.length - 1; i >= 0; i--) {
    let n = Number(d[i]);
    if (alt) {
      n *= 2;
      if (n > 9) n -= 9;
    }
    sum += n;
    alt = !alt;
  }
  return sum % 10 === 0;
}
function redact(text: string) {
  const hits: string[] = [];
  let out = text.replace(/\b(?:\d[ -]?){13,19}\b/g, (m) => {
    const d = m.replace(/\D/g, '');
    if (d.length >= 13 && luhn(d)) {
      hits.push('Card number (PAN)');
      return '•••• •••• •••• ' + d.slice(-4) + (/[ -]$/.test(m) ? ' ' : '');
    }
    return m;
  });
  out = out.replace(/\b\d{11}\b/g, () => (hits.push('National ID (NIN)'), '[NIN redacted]'));
  out = out.replace(/\b\d{10}\b/g, () => (hits.push('Bank account (NUBAN)'), '[account redacted]'));
  out = out.replace(/\b(pin|otp|password)(\s*(?:is|:)?\s*)\w+/gi, (_m, kw: string, sep: string) => (hits.push('Credential / OTP'), `${kw}${sep}[redacted]`));
  out = out.replace(/\+?\d{3}[ ]?\d{2,3}[ ]?\d{3}[ ]?\d{3,4}\b/g, (m) => (m.length > 9 ? (hits.push('Phone number'), '[phone]') : m));
  return { out, hits: Array.from(new Set(hits)) };
}

export function GuardrailsPage() {
  const { form, patch, dirty, reset } = useVersioned('guardrails', 'gp_tenant');
  const orgs = useAdmin((s) => s.orgs);
  const [sample, setSample] = useState('My card 4539 1488 0343 6467 was charged twice. My NIN is 12345678901 and the OTP is 482913.');
  const preview = useMemo(() => redact(sample), [sample]);
  const [topic, setTopic] = useState('');
  const [topicOrg, setTopicOrg] = useState('tenant');
  const ids = { t: useId(), o: useId(), s: useId() };
  if (!form) return null;
  const setRule = (id: string, p: Partial<GuardrailRule>) => patch({ rules: form.rules.map((r) => (r.id === id ? { ...r, ...p } : r)) });
  const cats = Array.from(new Set(form.rules.map((r) => r.category)));
  return (
    <Page title="Guardrails" description="Detectors that run before the AI responds and before anything is stored. PII and card numbers are redacted pre-persistence; compliance signals interrupt the AI; unsourced claims are blocked.">
      <VersionBar kind="guardrails" id="gp_tenant" form={form} dirty={dirty} onReset={reset} />
      <Card className="mb-4 flex items-start gap-3 border-good/40 p-4">
        <span className="inline-flex size-9 shrink-0 items-center justify-center rounded-lg bg-good-soft text-good">
          <ShieldCheck className="size-4" aria-hidden />
        </span>
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-2">
            <span className="text-[13px] font-semibold text-fg">Fail-closed</span>
            <Badge tone="outline">
              <Lock aria-hidden />
              Always on
            </Badge>
          </div>
          <p className="mt-0.5 text-xs text-muted">If the guardrail service is unavailable or slow, the AI does not respond and the conversation routes to a person. Customers are never left without help, and an unchecked AI answer is never sent.</p>
        </div>
        <Switch checked disabled aria-label="Fail-closed (always on)" />
      </Card>
      <div className="grid gap-4 xl:grid-cols-[minmax(0,1fr)_380px]">
        <div className="space-y-4">
          {cats.map((c) => (
            <Card key={c}>
              <CardHeader title={catLabel[c]} className="border-b border-border pb-3" />
              <ul className="divide-y divide-border">
                {form.rules
                  .filter((r) => r.category === c)
                  .map((r) => (
                    <li key={r.id} className="flex flex-wrap items-start gap-3 px-4 py-3">
                      <div className="min-w-0 flex-1">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="text-[13px] font-medium text-fg">{r.name}</span>
                          <Badge tone={r.action === 'Hard interrupt' ? 'serious' : r.action === 'Redact pre-persistence' ? 'info' : 'neutral'}>{r.action}</Badge>
                          <span className="text-[11px] text-faint">{r.hits7d.toLocaleString()} hits · 7 d</span>
                        </div>
                        <p className="mt-0.5 text-xs text-muted">{r.description}</p>
                        {r.locked && (
                          <p className="mt-1 flex items-start gap-1.5 text-xs text-muted">
                            <Lock className="mt-0.5 size-3 shrink-0 text-fg" aria-hidden />
                            {r.lockReason}
                          </p>
                        )}
                      </div>
                      <div className="flex items-center gap-3">
                        {r.sensitivity && (
                          <Segmented
                            size="xs"
                            label={`${r.name} sensitivity`}
                            value={r.sensitivity}
                            onChange={(v) => setRule(r.id, { sensitivity: v })}
                            options={[
                              { value: 'standard', label: 'Standard' },
                              { value: 'high', label: 'High' },
                            ]}
                          />
                        )}
                        {r.locked ? (
                          <span className="inline-flex items-center gap-1 text-xs font-medium text-fg">
                            <Lock className="size-3" aria-hidden />
                            Always on
                          </span>
                        ) : (
                          <Switch aria-label={`${r.name} enabled`} checked={r.enabled} onCheckedChange={(v) => setRule(r.id, { enabled: v })} />
                        )}
                      </div>
                    </li>
                  ))}
              </ul>
            </Card>
          ))}
          <Card>
            <CardHeader title="Prohibited topics" description="The AI declines, explains briefly and offers a person." className="border-b border-border pb-3" />
            <ul className="divide-y divide-border">
              {form.prohibitedTopics.map((t, i) => (
                <li key={t.topic + i} className="flex items-start gap-3 px-4 py-2.5">
                  <Ban className="mt-0.5 size-4 shrink-0 text-critical" aria-hidden />
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center gap-2 text-[13px] font-medium text-fg">
                      {t.topic}
                      <OrgTag id={t.organizationId} short />
                    </div>
                    <div className="text-xs text-muted">Reply: “{t.response}”</div>
                  </div>
                  <Button variant="ghost" size="icon-sm" aria-label={`Remove ${t.topic}`} onClick={() => patch({ prohibitedTopics: form.prohibitedTopics.filter((_, j) => j !== i) })}>
                    <Trash2 />
                  </Button>
                </li>
              ))}
            </ul>
            <form
              className="flex flex-wrap items-end gap-2 border-t border-border p-3"
              onSubmit={(e) => {
                e.preventDefault();
                if (!topic.trim()) return;
                patch({ prohibitedTopics: [...form.prohibitedTopics, { topic: topic.trim(), organizationId: topicOrg, response: 'That’s not something I can help with, but a colleague can.' }] });
                setTopic('');
              }}
            >
              <div className="min-w-56 flex-1">
                <label htmlFor={ids.t} className="mb-1 block text-xs font-medium text-muted">
                  New topic
                </label>
                <Input id={ids.t} value={topic} onChange={(e) => setTopic(e.target.value)} placeholder="e.g. Tax advice" />
              </div>
              <div>
                <label htmlFor={ids.o} className="mb-1 block text-xs font-medium text-muted">
                  Applies to
                </label>
                <Select id={ids.o} value={topicOrg} onChange={(e) => setTopicOrg(e.target.value)} className="w-48">
                  <option value="tenant">Tenant-wide</option>
                  {orgs.map((o) => (
                    <option key={o.id} value={o.id}>
                      {o.name}
                    </option>
                  ))}
                </Select>
              </div>
              <Button type="submit" size="md" disabled={!topic.trim()}>
                <Plus />
                Add topic
              </Button>
            </form>
          </Card>
        </div>
        <aside className="space-y-4 xl:sticky xl:top-16 xl:self-start">
          <Card>
            <CardHeader title="Try the redaction pass" description="What gets stored when a customer types this" />
            <CardBody className="space-y-3">
              <div>
                <label htmlFor={ids.s} className="mb-1 block text-xs font-medium text-muted">
                  Customer message
                </label>
                <Textarea id={ids.s} rows={4} value={sample} onChange={(e) => setSample(e.target.value)} />
              </div>
              <div>
                <div className="mb-1 text-xs font-medium text-muted">Persisted as</div>
                <div className={cn('rounded-md border border-border bg-surface-2 p-2.5 font-mono text-[12px] leading-relaxed text-fg')}>{preview.out}</div>
              </div>
              <div className="flex flex-wrap gap-1.5">
                {preview.hits.length ? (
                  preview.hits.map((h) => (
                    <Badge key={h} tone="info">
                      <FileWarning aria-hidden />
                      {h}
                    </Badge>
                  ))
                ) : (
                  <Badge tone="good">
                    <CheckCircle2 aria-hidden />
                    Nothing to redact
                  </Badge>
                )}
              </div>
              <p className="flex items-start gap-1.5 text-[11px] text-faint">
                <ShieldOff className="mt-px size-3 shrink-0" aria-hidden />
                The original never reaches the transcript, summary, search index, embeddings, analytics, events or logs (acceptance criterion 8).
              </p>
            </CardBody>
          </Card>
        </aside>
      </div>
    </Page>
  );
}
