import { alertRules, metricDefinitions, type AlertChannel, type AlertRule } from '@akili/testing';
import {
  Badge,
  Button,
  Card,
  Dialog,
  DialogContent,
  DialogFooter,
  Field,
  Input,
  PageHeader,
  Select,
  Switch,
  Table,
  Td,
  Th,
  timeAgo,
  toast,
  Tooltip,
  Tr,
  useNow,
} from '@akili/ui';
import { Bell, Globe, Lock, Mail, MessageCircle, Moon, Plus, Smartphone, TriangleAlert, Webhook } from 'lucide-react';
import { useState } from 'react';
import { PageSkeleton } from '../components/common';
import { useSeed } from '../lib/query';
import { useOrgIds } from '../store/org';

const channelMeta: Record<AlertChannel, { label: string; Icon: typeof Bell }> = {
  in_app: { label: 'In-app', Icon: Bell },
  email: { label: 'Email', Icon: Mail },
  sms: { label: 'SMS', Icon: Smartphone },
  whatsapp: { label: 'WhatsApp', Icon: MessageCircle },
  webhook: { label: 'Webhook', Icon: Webhook },
};
const kindTone = { threshold: 'outline', trajectory: 'info', anomaly: 'ai' } as const;

function NewRuleDialog({ open, onOpenChange, onCreate }: { open: boolean; onOpenChange: (o: boolean) => void; onCreate: (r: AlertRule) => void }) {
  const [name, setName] = useState('');
  const [metric, setMetric] = useState('service_level');
  const [cmp, setCmp] = useState('<');
  const [value, setValue] = useState('');
  const [channel, setChannel] = useState<AlertChannel>('in_app');
  const def = metricDefinitions.find((d) => d.key === metric)!;
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent title="New alert rule" description="Thresholds reference a versioned metric. Minimum duration and hysteresis are required so a flapping value doesn’t page anyone.">
        <form
          onSubmit={(e) => {
            e.preventDefault();
            if (!name.trim() || !value.trim()) return;
            onCreate({
              id: `al_${Date.now()}`, name: name.trim(), metric: `${def.key}@v${def.version}`, condition: `${cmp} ${value}`, scope: 'Tenant', kind: 'threshold',
              minDuration: '5 min', hysteresis: '2 pts', channels: [channel], suppression: 'During declared incidents', enabled: true, firesThisShift: 0, reviewThreshold: 6,
            });
            setName('');
            setValue('');
          }}
        >
          <Field label="Rule name" htmlFor="rule-name">
            <Input id="rule-name" value={name} onChange={(e) => setName(e.target.value)} placeholder="e.g. Transfers queue SL below target" required />
          </Field>
          <div className="mt-3 grid grid-cols-[1fr_5rem_6rem] gap-2">
            <Field label="Metric" htmlFor="rule-metric">
              <Select id="rule-metric" value={metric} onChange={(e) => setMetric(e.target.value)}>
                {metricDefinitions.map((d) => (
                  <option key={d.key} value={d.key}>
                    {d.name} (v{d.version})
                  </option>
                ))}
              </Select>
            </Field>
            <Field label="Is" htmlFor="rule-cmp">
              <Select id="rule-cmp" value={cmp} onChange={(e) => setCmp(e.target.value)}>
                <option>{'<'}</option>
                <option>{'>'}</option>
                <option>{'≥'}</option>
                <option>{'≤'}</option>
              </Select>
            </Field>
            <Field label="Value" htmlFor="rule-value">
              <Input id="rule-value" value={value} onChange={(e) => setValue(e.target.value)} placeholder="80%" required />
            </Field>
          </div>
          <Field label="Deliver to" htmlFor="rule-channel" className="mt-3">
            <Select id="rule-channel" value={channel} onChange={(e) => setChannel(e.target.value as AlertChannel)}>
              {(Object.keys(channelMeta) as AlertChannel[]).map((c) => (
                <option key={c} value={c}>
                  {channelMeta[c].label}
                </option>
              ))}
            </Select>
          </Field>
          <p className="mt-3 text-xs text-muted">Defaults: 5 min minimum duration, 2-point hysteresis, suppressed during declared incidents. Adjust after creating.</p>
          <DialogFooter>
            <Button variant="ghost" onClick={() => onOpenChange(false)}>
              Cancel
            </Button>
            <Button type="submit" variant="primary" disabled={!name.trim() || !value.trim()}>
              Create rule
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}

export function AlertsPage() {
  const seed = useSeed('alerts', alertRules);
  const now = useNow();
  const orgIds = useOrgIds();
  const [rules, setRules] = useState<AlertRule[]>(alertRules);
  const [creating, setCreating] = useState(false);
  const visible = rules.filter((r) => !r.orgId || orgIds.includes(r.orgId));

  const toggle = (r: AlertRule, enabled: boolean) => {
    setRules((list) => list.map((x) => (x.id === r.id ? { ...x, enabled } : x)));
    toast(`${r.name} ${enabled ? 'enabled' : 'paused'}`, { tone: enabled ? 'good' : 'info', undo: () => setRules((list) => list.map((x) => (x.id === r.id ? { ...x, enabled: !enabled } : x))) });
  };

  return (
    <div className="p-6">
      <PageHeader
        title="Alert rules"
        description="Threshold, trajectory and anomaly alerts on registry metrics. Rules firing more often than their review limit in a shift are flagged for review."
        actions={
          <Button variant="primary" onClick={() => setCreating(true)}>
            <Plus aria-hidden />
            New rule
          </Button>
        }
      />
      {seed.isPending ? (
        <PageSkeleton tiles={3} />
      ) : (
        <Card className="overflow-hidden">
          <Table>
            <thead>
              <tr>
                <Th className="w-14">On</Th>
                <Th>Rule</Th>
                <Th>Condition</Th>
                <Th>Scope</Th>
                <Th>Delivery</Th>
                <Th>Quiet hours · suppression</Th>
                <Th>Last fired</Th>
              </tr>
            </thead>
            <tbody>
              {visible.map((r) => {
                const noisy = r.firesThisShift > r.reviewThreshold;
                return (
                  <Tr key={r.id} className={r.enabled ? '' : 'opacity-70'}>
                    <Td className="py-3 align-top">
                      {r.locked ? (
                        <Tooltip content={r.locked}>
                          <span className="inline-flex items-center gap-1 text-xs text-muted" tabIndex={0} aria-label={`Always on. ${r.locked}`}>
                            <Switch checked disabled aria-hidden tabIndex={-1} />
                            <Lock className="size-3" aria-hidden />
                          </span>
                        </Tooltip>
                      ) : (
                        <Switch checked={r.enabled} onCheckedChange={(v) => toggle(r, v)} aria-label={`${r.enabled ? 'Pause' : 'Enable'} ${r.name}`} />
                      )}
                    </Td>
                    <Td className="py-3 align-top">
                      <div className="font-medium text-fg">{r.name}</div>
                      <div className="mt-1 flex flex-wrap items-center gap-1.5">
                        <code className="font-mono text-[11px] text-faint">{r.metric}</code>
                        <Badge tone={kindTone[r.kind]}>{r.kind}</Badge>
                        {r.locked && (
                          <Badge tone="outline">
                            <Lock aria-hidden />
                            Required
                          </Badge>
                        )}
                      </div>
                    </Td>
                    <Td className="py-3 align-top text-xs">
                      <div className="font-medium text-fg">{r.condition}</div>
                      <div className="text-muted">
                        Min. {r.minDuration} · hysteresis {r.hysteresis}
                      </div>
                    </Td>
                    <Td className="py-3 align-top text-xs text-fg">
                      <span className="inline-flex items-center gap-1">
                        {!r.orgId && <Globe className="size-3 text-faint" aria-hidden />}
                        {r.scope}
                      </span>
                    </Td>
                    <Td className="py-3 align-top">
                      <div className="flex flex-wrap gap-1">
                        {r.channels.map((c) => {
                          const C = channelMeta[c];
                          return (
                            <Badge key={c} tone="outline">
                              <C.Icon aria-hidden />
                              {C.label}
                            </Badge>
                          );
                        })}
                      </div>
                    </Td>
                    <Td className="py-3 align-top text-xs">
                      {r.quietHours ? (
                        <span className="inline-flex items-center gap-1 text-fg">
                          <Moon className="size-3 text-faint" aria-hidden />
                          {r.quietHours}
                        </span>
                      ) : (
                        <span className="text-faint">No quiet hours</span>
                      )}
                      <div className="text-muted">{r.suppression}</div>
                    </Td>
                    <Td className="py-3 align-top text-xs">
                      <div className="text-fg">{r.lastFiredAt ? timeAgo(r.lastFiredAt, now) : 'Not this week'}</div>
                      <div className={noisy ? 'inline-flex items-center gap-1 font-medium text-warn' : 'text-muted'}>
                        {noisy && <TriangleAlert className="size-3" aria-hidden />}
                        {r.firesThisShift}× this shift{noisy ? ' · review required' : ''}
                      </div>
                    </Td>
                  </Tr>
                );
              })}
            </tbody>
          </Table>
        </Card>
      )}
      <NewRuleDialog
        open={creating}
        onOpenChange={setCreating}
        onCreate={(r) => {
          setRules((l) => [r, ...l]);
          setCreating(false);
          toast('Alert rule created', { tone: 'good', body: `${r.name} · ${r.metric} ${r.condition}` });
        }}
      />
    </div>
  );
}
