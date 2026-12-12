import type { BusinessCalendar, DayHours, Holiday } from '@akili/testing';
import { Badge, Button, Card, CardBody, CardHeader, Input, Label, Select, Switch, Table, Td, Th, Tr, cn, toast } from '@akili/ui';
import { Link } from '@tanstack/react-router';
import { CalendarDays, CalendarPlus, Clock, Plus, Trash2 } from 'lucide-react';
import { useEffect, useId, useState } from 'react';
import { OrgTag } from '../components/bits';
import { FormRow, Section, TextRow } from '../components/form';
import { Page } from '../components/page';
import { VersionBar, VersionStatus, useVersioned } from '../components/versioning';
import { useAdmin, useScope } from '../store';

const DAYS = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday'];
const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const TZ = ['Africa/Lagos', 'Africa/Nairobi', 'Africa/Johannesburg', 'Africa/Accra', 'Africa/Cairo', 'Africa/Kigali', 'Africa/Casablanca'];

/** Current weekday (0 = Monday) and HH:MM in a time zone. */
function nowIn(tz: string) {
  const parts = new Intl.DateTimeFormat('en-GB', { timeZone: tz, weekday: 'short', hour: '2-digit', minute: '2-digit', hour12: false }).formatToParts(new Date());
  const get = (t: string) => parts.find((p) => p.type === t)?.value ?? '';
  const wd = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'].indexOf(get('weekday'));
  const hh = get('hour') === '24' ? '00' : get('hour');
  return { day: wd, time: `${hh}:${get('minute')}` };
}

function openState(cal: BusinessCalendar) {
  const n = nowIn(cal.timezone);
  const today = new Date();
  const hol = cal.holidays.find((h) => h.month === today.getMonth() + 1 && h.day === today.getDate());
  const d = cal.hours.find((h) => h.day === n.day);
  const open = !hol && !!d?.open && !!d.close && n.time >= d.open && n.time < d.close;
  return { open, time: n.time, holiday: hol, today: d };
}

function nextOccurrence(h: Holiday) {
  const now = new Date();
  let d = new Date(now.getFullYear(), h.month - 1, h.day);
  if (d.getTime() < new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime()) d = new Date(now.getFullYear() + 1, h.month - 1, h.day);
  const days = Math.round((d.getTime() - new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime()) / 86400000);
  return { date: d, days };
}

function useTick(ms: number) {
  const [, set] = useState(0);
  useEffect(() => {
    const t = setInterval(() => set((x) => x + 1), ms);
    return () => clearInterval(t);
  }, [ms]);
}

export function HoursPage() {
  const cals = useAdmin((s) => s.calendars);
  const { inScope } = useScope();
  const list = cals.filter((c) => inScope(c.organizationId));
  const [sel, setSel] = useState(list[0]?.id ?? cals[0]?.id ?? '');
  const current = list.find((c) => c.id === sel) ?? list[0];
  useTick(30000);
  return (
    <Page title="Business hours & holidays" description="Calendars define when SLA clocks run and when queues accept live chat. Each organisation keeps its own time zone and public holidays." wide>
      <div className="grid gap-4 lg:grid-cols-[280px_minmax(0,1fr)]">
        <nav aria-label="Calendars" className="space-y-2">
          {list.map((c) => {
            const s = openState(c);
            return (
              <button
                key={c.id}
                type="button"
                onClick={() => setSel(c.id)}
                aria-current={c.id === current?.id ? 'true' : undefined}
                className={cn('block w-full cursor-pointer rounded-lg border bg-surface p-3 text-left transition-colors hover:border-primary/50 focus-visible:outline-2 focus-visible:outline-primary', c.id === current?.id ? 'border-primary ring-1 ring-primary' : 'border-border')}
              >
                <div className="flex items-start justify-between gap-2">
                  <span className="text-[13px] font-medium text-fg">{c.name}</span>
                  <span className={cn('inline-flex shrink-0 items-center gap-1 text-[11px] font-medium', s.open ? 'text-good' : 'text-muted')}>
                    <span className={cn('size-1.5 rounded-full', s.open ? 'bg-good' : 'bg-faint')} aria-hidden />
                    {s.open ? 'Open' : 'Closed'}
                  </span>
                </div>
                <div className="mt-1 flex flex-wrap items-center gap-2 text-xs text-muted">
                  <OrgTag id={c.organizationId} short />
                  <span>{c.timezone}</span>
                </div>
                <div className="mt-1.5 flex items-center gap-2 text-[11px] text-faint">
                  <VersionStatus meta={c.meta} />
                  {c.holidays.length} holidays
                </div>
              </button>
            );
          })}
        </nav>
        {current && <CalendarEditor key={current.id} id={current.id} />}
      </div>
    </Page>
  );
}

function CalendarEditor({ id }: { id: string }) {
  const { form, patch, dirty, reset } = useVersioned('calendars', id);
  const sla = useAdmin((s) => s.slaPolicies);
  const queues = useAdmin((s) => s.queues);
  const tzId = useId();
  const [hName, setHName] = useState('');
  const [hDate, setHDate] = useState('');
  const [hMove, setHMove] = useState(false);
  if (!form) return null;
  const c = form;
  const s = openState(c);
  const setDay = (day: number, p: Partial<DayHours>) => patch({ hours: c.hours.map((h) => (h.day === day ? { ...h, ...p } : h)) });
  const weeklyHours = c.hours.reduce((a, h) => {
    if (!h.open || !h.close) return a;
    const [oh, om] = h.open.split(':').map(Number);
    const [ch, cm] = h.close.split(':').map(Number);
    return a + (ch * 60 + cm - (oh * 60 + om)) / 60;
  }, 0);
  const holidays = [...c.holidays].sort((a, b) => nextOccurrence(a).days - nextOccurrence(b).days);
  const usedBySla = sla.filter((p) => p.calendarId === c.id);
  const usedByQ = queues.filter((q) => q.calendarId === c.id);

  return (
    <div className="min-w-0">
      <VersionBar kind="calendars" id={c.id} form={form} dirty={dirty} onReset={reset} className="mx-0 rounded-lg border" />
      <div className="grid gap-4 2xl:grid-cols-[minmax(0,1fr)_300px]">
        <div className="order-last space-y-4 2xl:order-first">
          <Section title="Calendar" icon={<CalendarDays />}>
            <TextRow label="Name" value={c.name} onChange={(v) => patch({ name: v })} />
            <FormRow label="Time zone" htmlFor={tzId} hint="SLA clocks and opening hours are evaluated in this zone, whatever the agent’s location.">
              <Select id={tzId} value={c.timezone} onChange={(e) => patch({ timezone: e.target.value })} className="max-w-64">
                {TZ.map((t) => (
                  <option key={t}>{t}</option>
                ))}
              </Select>
            </FormRow>
          </Section>

          <Section title="Weekly hours" description={`${weeklyHours.toFixed(0)} hours per week`} icon={<Clock />} bodyClassName="py-2">
            <div className="divide-y divide-border">
              {c.hours.map((h) => {
                const open = !!h.open;
                const allDay = h.open === '00:00' && h.close === '24:00';
                return (
                  <div key={h.day} className={cn('flex flex-wrap items-center gap-3 py-2', s.today?.day === h.day && 'font-medium')}>
                    <span className="w-28 text-[13px] text-fg">
                      {DAYS[h.day]}
                      {nowIn(c.timezone).day === h.day && <span className="ml-1.5 text-[11px] font-normal text-primary">today</span>}
                    </span>
                    <Switch checked={open} onCheckedChange={(v) => setDay(h.day, v ? { open: '08:00', close: '17:00' } : { open: null, close: null })} aria-label={`${DAYS[h.day]} open`} />
                    {open ? (
                      <>
                        <Input type="time" aria-label={`${DAYS[h.day]} opens`} value={h.open ?? ''} disabled={allDay} onChange={(e) => setDay(h.day, { open: e.target.value })} className="w-32 tabular" />
                        <span className="text-xs text-muted">to</span>
                        <Input type="time" aria-label={`${DAYS[h.day]} closes`} value={allDay ? '23:59' : (h.close ?? '')} disabled={allDay} onChange={(e) => setDay(h.day, { close: e.target.value })} className="w-32 tabular" />
                        <label className="ml-1 inline-flex items-center gap-1.5 text-xs text-muted">
                          <input type="checkbox" className="size-3.5 accent-primary" checked={allDay} onChange={(e) => setDay(h.day, e.target.checked ? { open: '00:00', close: '24:00' } : { open: '08:00', close: '17:00' })} />
                          24 hours
                        </label>
                      </>
                    ) : (
                      <span className="text-xs text-muted">Closed — SLA clocks paused, chat shows the offline form</span>
                    )}
                  </div>
                );
              })}
            </div>
          </Section>

          <Section title="Public holidays" description="Treated as closed. Moveable feasts are confirmed each year by gazette or government announcement." icon={<CalendarPlus />} bodyClassName="px-0 py-0">
            <Table>
              <thead>
                <tr>
                  <Th>Holiday</Th>
                  <Th>Date</Th>
                  <Th>Next</Th>
                  <Th />
                </tr>
              </thead>
              <tbody>
                {holidays.map((h) => {
                  const n = nextOccurrence(h);
                  return (
                    <Tr key={h.id}>
                      <Td>
                        <span className="text-[13px] text-fg">{h.name}</span>
                        {h.moveable && (
                          <Badge tone="warn" className="ml-2">
                            Moveable
                          </Badge>
                        )}
                        {h.note && <span className="block text-xs text-muted">{h.note}</span>}
                      </Td>
                      <Td className="whitespace-nowrap text-[13px] tabular text-fg">
                        {h.day} {MONTHS[h.month - 1]}
                      </Td>
                      <Td className="whitespace-nowrap text-xs text-muted">
                        {n.days === 0 ? <span className="font-medium text-primary">Today</span> : n.days <= 14 ? <span className="font-medium text-fg">in {n.days} days</span> : n.date.toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' })}
                      </Td>
                      <Td className="text-right">
                        <Button size="xs" variant="ghost" aria-label={`Remove ${h.name}`} onClick={() => patch({ holidays: c.holidays.filter((x) => x.id !== h.id) })}>
                          <Trash2 />
                        </Button>
                      </Td>
                    </Tr>
                  );
                })}
                {!holidays.length && (
                  <tr>
                    <td colSpan={4} className="px-4 py-6 text-center text-xs text-muted">
                      No holidays — this calendar runs every day of the year.
                    </td>
                  </tr>
                )}
              </tbody>
            </Table>
            <form
              className="flex flex-wrap items-end gap-2 border-t border-border p-3"
              onSubmit={(e) => {
                e.preventDefault();
                if (!hName.trim() || !hDate) return;
                const [, m, d] = hDate.split('-').map(Number);
                patch({ holidays: [...c.holidays, { id: `h_${Date.now().toString(36)}`, name: hName.trim(), month: m, day: d, moveable: hMove || undefined }] });
                toast(`${hName.trim()} added`, { body: 'Save a draft or publish to apply it.' });
                setHName('');
                setHDate('');
                setHMove(false);
              }}
            >
              <div>
                <Label htmlFor="hol-name">Holiday name</Label>
                <Input id="hol-name" value={hName} onChange={(e) => setHName(e.target.value)} placeholder="e.g. Utamaduni Day" className="w-56" />
              </div>
              <div>
                <Label htmlFor="hol-date">Date</Label>
                <Input id="hol-date" type="date" value={hDate} onChange={(e) => setHDate(e.target.value)} className="w-40" />
              </div>
              <label className="mb-1.5 inline-flex items-center gap-1.5 text-xs text-muted">
                <input type="checkbox" className="size-3.5 accent-primary" checked={hMove} onChange={(e) => setHMove(e.target.checked)} />
                Moveable
              </label>
              <Button type="submit" size="sm" disabled={!hName.trim() || !hDate}>
                <Plus />
                Add holiday
              </Button>
            </form>
          </Section>
        </div>

        <aside className="grid gap-4 self-start sm:grid-cols-2 2xl:order-last 2xl:grid-cols-1">
          <Card>
            <CardHeader title="Right now" />
            <CardBody className="space-y-2">
              <div className="flex items-center gap-2">
                <span className={cn('size-2.5 rounded-full', s.open ? 'bg-good' : 'bg-faint')} aria-hidden />
                <span className="text-lg font-semibold text-fg">{s.open ? 'Open' : 'Closed'}</span>
                <span className="text-sm tabular text-muted">· {s.time} local</span>
              </div>
              <p className="text-xs text-muted">
                {s.holiday
                  ? `Closed for ${s.holiday.name}.`
                  : s.open
                    ? `SLA clocks are running for tickets on this calendar. Closes at ${s.today?.close === '24:00' ? 'midnight' : s.today?.close}.`
                    : 'SLA clocks are paused until the next opening. Web chat shows the offline message and creates a ticket.'}
              </p>
              <p className="text-xs text-faint">{c.timezone}</p>
            </CardBody>
          </Card>
          <Card>
            <CardHeader title="Used by" />
            <CardBody className="space-y-3 text-[13px]">
              <div>
                <div className="mb-1 text-[11px] font-semibold uppercase tracking-wide text-faint">SLA policies</div>
                {usedBySla.length ? (
                  usedBySla.map((p) => (
                    <Link key={p.id} to={`/sla/${p.id}`} className="block text-primary hover:underline">
                      {p.name}
                    </Link>
                  ))
                ) : (
                  <span className="text-xs text-muted">None</span>
                )}
              </div>
              <div>
                <div className="mb-1 text-[11px] font-semibold uppercase tracking-wide text-faint">Queues</div>
                {usedByQ.length ? (
                  usedByQ.map((q) => (
                    <Link key={q.id} to={`/queues/${q.id}`} className="block text-primary hover:underline">
                      {q.name}
                    </Link>
                  ))
                ) : (
                  <span className="text-xs text-muted">None</span>
                )}
              </div>
              <p className="text-xs text-muted">Publishing applies to open tickets at their next clock tick. Breaches already recorded are never re-rated.</p>
            </CardBody>
          </Card>
        </aside>
      </div>
    </div>
  );
}
