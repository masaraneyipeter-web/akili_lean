import { Badge, Button, Card, CardBody, CardHeader, cn, toast } from '@akili/ui';
import { AlertOctagon, CheckCircle2, ClipboardCopy, Cpu, Globe2, HardDrive, Loader2, MemoryStick, Monitor, Network, RefreshCw, Timer, TriangleAlert, Wifi } from 'lucide-react';
import { useCallback, useEffect, useState, type ReactNode } from 'react';
import { Page } from '../components/page';

type Status = 'pass' | 'warn' | 'fail' | 'info';
type Check = { id: string; name: string; icon: ReactNode; value: string; requirement: string; status: Status; guidance: string };

interface NetInfo {
  effectiveType?: string;
  downlink?: number;
  rtt?: number;
  saveData?: boolean;
}

function browserCheck(): Check {
  const ua = navigator.userAgent;
  const edge = ua.match(/Edg\/(\d+)/);
  const chrome = ua.match(/(?:HeadlessChrome|Chrome|CriOS)\/(\d+)/);
  const firefox = ua.match(/Firefox\/(\d+)/);
  const safari = !chrome && ua.match(/Version\/(\d+(?:\.\d+)?).*Safari/);
  const base = { id: 'browser', name: 'Browser', icon: <Globe2 />, requirement: 'Chrome or Edge 111 or newer' };
  if (chrome) {
    const v = Number(chrome[1]);
    const name = edge ? `Microsoft Edge ${edge[1]}` : /HeadlessChrome/.test(ua) ? `Chrome ${v} (headless)` : `Chrome ${v}`;
    if (v >= 111) return { ...base, value: name, status: 'pass', guidance: 'Supported. Chromium browsers update themselves — keep automatic updates on.' };
    if (v === 110) return { ...base, value: name, status: 'warn', guidance: 'One version below the supported floor. Some layouts may render incorrectly. Update Chrome from Settings → About Chrome.' };
    return { ...base, value: name, status: 'fail', guidance: 'Unsupported. AKILI’s styling needs Chrome 111+ (modern CSS colour and cascade features). Chrome 109 and older — including the last builds for Windows 7/8.1 — cannot run it. Update Chrome or ask IT for a supported machine.' };
  }
  if (firefox) {
    const v = Number(firefox[1]);
    return { ...base, value: `Firefox ${v}`, status: v >= 128 ? 'warn' : 'fail', guidance: v >= 128 ? 'Works, but agents should use Chrome or Edge — that is what we test the agent desktop against.' : 'Too old. Use Chrome or Edge 111+.' };
  }
  if (safari) return { ...base, value: `Safari ${safari[1]}`, status: Number(safari[1]) >= 16.4 ? 'warn' : 'fail', guidance: 'Safari works for admins. Agents should use Chrome or Edge.' };
  return { ...base, value: 'Unrecognised browser', status: 'fail', guidance: 'Use Chrome or Edge 111 or newer.' };
}

function memoryCheck(): Check {
  const gb = (navigator as Navigator & { deviceMemory?: number }).deviceMemory;
  const base = { id: 'memory', name: 'Memory', icon: <MemoryStick />, requirement: '4 GB RAM or more' };
  if (gb === undefined) return { ...base, value: 'Not reported', status: 'info', guidance: 'This browser does not report memory. Check the machine has at least 4 GB.' };
  const v = gb >= 8 ? '8 GB or more' : `${gb} GB`;
  if (gb >= 4) return { ...base, value: v, status: 'pass', guidance: 'Enough for the agent desktop with several conversations open.' };
  return { ...base, value: v, status: 'fail', guidance: 'Below 4 GB the browser will discard tabs and the agent desktop will reload mid-conversation. Close other applications or use a machine with more memory.' };
}

function screenCheck(): Check {
  const w = window.screen.width;
  const h = window.screen.height;
  const base = { id: 'screen', name: 'Screen resolution', icon: <Monitor />, requirement: '1366 × 768 or larger' };
  const value = `${w} × ${h}${window.devicePixelRatio !== 1 ? ` @${window.devicePixelRatio}x` : ''} · window ${window.innerWidth} × ${window.innerHeight}`;
  if (w >= 1366 && h >= 768) return { ...base, value, status: 'pass', guidance: 'The full three-pane agent layout fits without scrolling.' };
  if (w >= 1280 && h >= 720) return { ...base, value, status: 'warn', guidance: 'Usable, but the customer context pane collapses. A 1366 × 768 screen or larger is recommended.' };
  return { ...base, value, status: 'fail', guidance: 'Too small for the agent desktop. Use a larger screen or an external monitor.' };
}

function cpuCheck(): Check {
  const n = navigator.hardwareConcurrency;
  const base = { id: 'cpu', name: 'Processor', icon: <Cpu />, requirement: '4 logical cores or more' };
  if (!n) return { ...base, value: 'Not reported', status: 'info', guidance: 'Could not read the core count.' };
  if (n >= 4) return { ...base, value: `${n} logical cores`, status: 'pass', guidance: 'Sufficient.' };
  return { ...base, value: `${n} logical cores`, status: 'warn', guidance: 'Two-core machines struggle with many open conversations. Keep other applications closed.' };
}

function connectionCheck(): Check {
  const c = (navigator as Navigator & { connection?: NetInfo }).connection;
  const base = { id: 'connection', name: 'Connection type', icon: <Wifi />, requirement: 'Stable broadband or 4G' };
  if (!c || !c.effectiveType) return { ...base, value: 'Not exposed by this browser', status: 'info', guidance: 'The round-trip test below is the more reliable signal.' };
  const value = `${c.effectiveType.toUpperCase()}${c.downlink ? ` · ~${c.downlink} Mbit/s` : ''}${c.rtt ? ` · reported RTT ${c.rtt} ms` : ''}${c.saveData ? ' · data saver on' : ''}`;
  if (c.effectiveType === '4g') return { ...base, value, status: c.saveData ? 'warn' : 'pass', guidance: c.saveData ? 'Data saver is on — turn it off for AKILI so real-time updates are not delayed.' : 'Good.' };
  if (c.effectiveType === '3g') return { ...base, value, status: 'warn', guidance: 'Chat and email work; expect slower attachments. AKILI degrades gracefully but agents notice.' };
  return { ...base, value, status: 'fail', guidance: 'Too slow for real-time work. Move to a wired connection or better Wi-Fi.' };
}

function storageCheck(): Check {
  const base = { id: 'storage', name: 'Local storage & cookies', icon: <HardDrive />, requirement: 'Enabled for akili.africa' };
  try {
    localStorage.setItem('akili-readiness', '1');
    localStorage.removeItem('akili-readiness');
    return { ...base, value: 'Available', status: 'pass', guidance: 'Drafts autosave locally so nothing is lost on a refresh.' };
  } catch {
    return { ...base, value: 'Blocked', status: 'fail', guidance: 'A browser policy blocks storage. Ask IT to allow it for the AKILI domain.' };
  }
}

async function rttCheck(): Promise<Check> {
  const base = { id: 'rtt', name: 'Round trip to cell eu-1', icon: <Timer />, requirement: 'Under 300 ms' };
  const samples: number[] = [];
  const url = location.href.split('#')[0];
  for (let i = 0; i < 5; i++) {
    const t = performance.now();
    try {
      await fetch(`${url}${url.includes('?') ? '&' : '?'}rtt=${Date.now()}-${i}`, { cache: 'no-store', method: 'HEAD' });
    } catch {
      /* offline */
    }
    samples.push(performance.now() - t);
  }
  samples.sort((a, b) => a - b);
  const local = samples[2];
  // Demo: this page is served locally, so add a simulated path to the eu-1 edge (Nairobi → Frankfurt ≈ 150–200 ms).
  const c = (navigator as Navigator & { connection?: NetInfo }).connection;
  const path = c?.rtt ? Math.max(c.rtt, 120) : 150 + Math.round(Math.random() * 50);
  const ms = Math.round(local + path);
  const value = `${ms} ms · median of 5 probes`;
  const demo = ` (Demo: ${Math.round(local)} ms measured locally + ${path} ms simulated path to eu-1.)`;
  if (ms < 300) return { ...base, value, status: 'pass', guidance: 'Typing, presence and SLA timers will feel instant.' + demo };
  if (ms < 500) return { ...base, value, status: 'warn', guidance: 'Workable. Agents may notice lag on typing indicators. Prefer a wired connection.' + demo };
  return { ...base, value, status: 'fail', guidance: 'Too slow for real-time chat. Check the connection, VPN or proxy — VPNs that route via another continent often add 200 ms or more.' + demo };
}

const statusMeta: Record<Status, { label: string; tone: 'good' | 'warn' | 'critical' | 'info'; Icon: typeof CheckCircle2 }> = {
  pass: { label: 'Pass', tone: 'good', Icon: CheckCircle2 },
  warn: { label: 'Warning', tone: 'warn', Icon: TriangleAlert },
  fail: { label: 'Fail', tone: 'critical', Icon: AlertOctagon },
  info: { label: 'Not measured', tone: 'info', Icon: Network },
};

export function ReadinessPage() {
  const [checks, setChecks] = useState<Check[] | null>(null);
  const [running, setRunning] = useState(false);
  const run = useCallback(async () => {
    setRunning(true);
    setChecks(null);
    const sync = [browserCheck(), memoryCheck(), screenCheck(), cpuCheck(), connectionCheck(), storageCheck()];
    const rtt = await rttCheck();
    await new Promise((r) => setTimeout(r, 400));
    setChecks([sync[0], sync[1], sync[2], rtt, sync[4], sync[3], sync[5]]);
    setRunning(false);
  }, []);
  useEffect(() => {
    void run();
  }, [run]);

  const fails = checks?.filter((c) => c.status === 'fail').length ?? 0;
  const warns = checks?.filter((c) => c.status === 'warn').length ?? 0;
  const verdict = !checks ? null : fails ? { label: 'Not ready', tone: 'critical' as const, text: `${fails} requirement${fails > 1 ? 's' : ''} not met. AKILI will not work reliably on this machine until fixed.`, Icon: AlertOctagon } : warns ? { label: 'Ready, with warnings', tone: 'warn' as const, text: 'AKILI will run. Fix the warnings for the best agent experience.', Icon: TriangleAlert } : { label: 'Ready for AKILI', tone: 'good' as const, text: 'This machine meets every requirement for the agent desktop and admin console.', Icon: CheckCircle2 };

  const copy = () => {
    if (!checks) return;
    const txt = [`AKILI environment check — ${new Date().toLocaleString()}`, verdict?.label ?? '', '', ...checks.map((c) => `[${statusMeta[c.status].label.toUpperCase()}] ${c.name}: ${c.value} (needs ${c.requirement})`), '', `User agent: ${navigator.userAgent}`].join('\n');
    navigator.clipboard?.writeText(txt).catch(() => undefined);
    toast('Report copied', { body: 'Paste it into an email to the customer’s IT team.', tone: 'good' });
  };

  return (
    <Page
      title="Environment check"
      description="A pre-sales check of this browser and machine against AKILI’s requirements. Run it on a prospect’s agent PC to find problems before the pilot, not during it."
      actions={
        <>
          <Button size="sm" onClick={copy} disabled={!checks}>
            <ClipboardCopy />
            Copy report
          </Button>
          <Button size="sm" variant="primary" onClick={() => void run()} disabled={running}>
            {running ? <Loader2 className="animate-spin" /> : <RefreshCw />}
            {running ? 'Checking…' : 'Run again'}
          </Button>
        </>
      }
    >
      <div className="grid gap-4 xl:grid-cols-[minmax(0,1fr)_320px]">
        <div className="space-y-4">
          <Card className={cn('flex items-center gap-4 p-5', verdict && (verdict.tone === 'good' ? 'border-good/40' : verdict.tone === 'warn' ? 'border-warn/40' : 'border-critical/40'))} aria-live="polite">
            {verdict ? (
              <>
                <span className={cn('inline-flex size-12 shrink-0 items-center justify-center rounded-xl', verdict.tone === 'good' ? 'bg-good-soft text-good' : verdict.tone === 'warn' ? 'bg-warn-soft text-warn' : 'bg-critical-soft text-critical')}>
                  <verdict.Icon className="size-6" aria-hidden />
                </span>
                <div className="min-w-0 flex-1">
                  <div className="text-lg font-semibold text-fg">{verdict.label}</div>
                  <div className="text-sm text-muted">{verdict.text}</div>
                </div>
                <div className="flex gap-1.5">
                  <Badge tone="good">{checks!.filter((c) => c.status === 'pass').length} pass</Badge>
                  {warns > 0 && <Badge tone="warn">{warns} warning</Badge>}
                  {fails > 0 && <Badge tone="critical">{fails} fail</Badge>}
                </div>
              </>
            ) : (
              <>
                <Loader2 className="size-6 animate-spin text-muted" aria-hidden />
                <div className="text-sm text-muted">Measuring this browser, machine and network…</div>
              </>
            )}
          </Card>
          <div className="grid gap-3 md:grid-cols-2">
            {(checks ?? []).map((c) => {
              const m = statusMeta[c.status];
              return (
                <Card key={c.id} className="p-4">
                  <div className="flex items-start gap-3">
                    <span className="inline-flex size-8 shrink-0 items-center justify-center rounded-lg bg-surface-2 text-muted [&_svg]:size-4" aria-hidden>
                      {c.icon}
                    </span>
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-[13px] font-semibold text-fg">{c.name}</span>
                        <Badge tone={m.tone}>
                          <m.Icon aria-hidden />
                          {m.label}
                        </Badge>
                      </div>
                      <div className="mt-1 text-sm font-medium text-fg">{c.value}</div>
                      <div className="text-xs text-faint">Requirement: {c.requirement}</div>
                      <p className="mt-2 text-xs leading-relaxed text-muted">{c.guidance}</p>
                    </div>
                  </div>
                </Card>
              );
            })}
          </div>
        </div>
        <aside className="space-y-4">
          <Card>
            <CardHeader title="Supported environment" description="For agents, supervisors and admins" />
            <CardBody>
              <ul className="space-y-2 text-[13px]">
                {[
                  ['Browser', 'Chrome or Edge 111+'],
                  ['Unsupported', 'Chrome 109 and older (incl. Windows 7/8.1)'],
                  ['Memory', '4 GB RAM minimum'],
                  ['Screen', '1366 × 768 minimum'],
                  ['Network', 'Round trip under 300 ms to the serving cell'],
                  ['Headset', 'Not needed at MVP — voice arrives in V1'],
                ].map(([k, v]) => (
                  <li key={k} className="flex justify-between gap-3">
                    <span className="text-muted">{k}</span>
                    <span className="text-right font-medium text-fg">{v}</span>
                  </li>
                ))}
              </ul>
            </CardBody>
          </Card>
          <Card>
            <CardBody className="pt-4 text-xs leading-relaxed text-muted">
              <div className="mb-1 font-medium text-fg">Why Chrome 111?</div>
              The interface uses modern CSS (cascade layers, colour mixing) that Chrome added in version 111. Older browsers would show broken layouts, so we check up front instead of failing on an agent’s first shift.
            </CardBody>
          </Card>
        </aside>
      </div>
    </Page>
  );
}
