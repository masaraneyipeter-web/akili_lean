import { LIVE } from '@akili/client';
import { bus } from '@akili/testing';
import {
  Kbd,
  Menu,
  MenuContent,
  MenuItem,
  MenuLabel,
  MenuSeparator,
  MenuTrigger,
  OccupancyMeter,
  Tooltip,
  cn,
  formatDuration,
  toast,
} from '@akili/ui';
import { FlaskConical, Keyboard, Wifi, WifiOff } from 'lucide-react';
import { degradationMeta, useDesk, type Degradation } from '../store';
import { useUi } from '../ui-store';

/** Thandi is a senior agent: capacity raised from the 1.0 default (limits are per agent, Part VIII §8.9.2). */
const CAPACITY = 1.5;

export function StatusBar() {
  const { degradation, setDegradation, occupancy, me, conversations, queued, simulateHandover } = useDesk();
  const open = useUi((s) => s.open);
  const used = conversations.filter((c) => c.state === 'active').reduce((a, c) => a + c.concurrencyCost, 0);
  const rtt = [74, 190, 420, 74, 0, 0][degradation];
  const online = degradation < 4;
  const meta = degradationMeta[degradation];

  return (
    <footer className="flex h-7 shrink-0 items-center gap-4 border-t border-border bg-surface px-3 text-[11px] text-muted" aria-label="Status">
      <Menu>
        <Tooltip content={`Connection level L${degradation} · ${meta.name}. ${meta.reason}.`}>
          <MenuTrigger className="inline-flex cursor-pointer items-center gap-1.5 rounded px-1 hover:bg-surface-2">
            {online ? <Wifi className={cn('size-3.5', degradation === 0 ? 'text-good' : 'text-warn')} /> : <WifiOff className="size-3.5 text-critical" />}
            <span className={cn('font-medium', degradation === 0 ? 'text-fg' : degradation < 4 ? 'text-warn' : 'text-critical')}>
              {online ? `Connected ${rtt} ms` : degradation === 4 ? 'Reconnecting…' : 'Offline'}
            </span>
            <span className="rounded bg-surface-2 px-1 font-semibold">L{degradation}</span>
          </MenuTrigger>
        </Tooltip>
        <MenuContent side="top" align="start" className="w-80">
          <MenuLabel>Degradation ladder · simulate (demo)</MenuLabel>
          {([0, 1, 2, 4, 5] as Degradation[]).map((l) => (
            <MenuItem key={l} onSelect={() => setDegradation(l)} className={cn(l === degradation && 'bg-surface-2')}>
              <span className="w-6 font-semibold text-fg">L{l}</span>
              <span className="flex flex-col">
                <span className="font-medium">{degradationMeta[l].name}</span>
                <span className="text-xs text-muted">Sheds: {degradationMeta[l].shed}</span>
              </span>
            </MenuItem>
          ))}
        </MenuContent>
      </Menu>
      {queued.length > 0 && (
        <span className="font-medium text-warn" role="status">
          {queued.length} queued — will send on reconnect
        </span>
      )}
      <Tooltip content="Occupancy (rolling 30 min). Target 78% · alarm at 85% (cannot be disabled)">
        <span className="inline-flex items-center gap-1.5">
          Occupancy <OccupancyMeter value={occupancy} width={56} />
        </span>
      </Tooltip>
      <Tooltip content={`Capacity used by active work: ${used.toFixed(2)} of ${CAPACITY} units (chat 0.25 · WhatsApp 0.25 · email 0.15)`}>
        <span>
          Capacity <b className={cn('tabular', used / CAPACITY > 0.9 ? 'text-warn' : 'text-fg')}>{Math.round((used / CAPACITY) * 100)}%</b>
        </span>
      </Tooltip>
      <span className="hidden md:inline">
        Handled <b className="tabular text-fg">{me.handledToday}</b>
      </span>
      <span className="hidden md:inline">
        AHT <b className="tabular text-fg">{formatDuration(me.ahtSec * 1000)}</b>
      </span>
      <span className="ml-auto" />
      {!LIVE && <Menu>
        <MenuTrigger className="inline-flex cursor-pointer items-center gap-1 rounded px-1.5 py-0.5 font-medium text-ai hover:bg-ai-soft">
          <FlaskConical className="size-3.5" /> Demo controls
        </MenuTrigger>
        <MenuContent side="top" align="end" className="w-72">
          <MenuLabel>Demo controls</MenuLabel>
          <MenuItem
            onSelect={() => {
              simulateHandover();
              toast('New handover offered', { body: 'An AI-to-human handover from Nyota Pay is in your work list.' });
            }}
          >
            Simulate an AI → human handover
          </MenuItem>
          <MenuItem onSelect={() => setDegradation(degradation === 0 ? 4 : 0)}>{degradation === 0 ? 'Drop the connection (L4)' : 'Restore the connection (L0)'}</MenuItem>
          <MenuSeparator />
          <MenuItem
            onSelect={() => {
              bus.reset();
              location.reload();
            }}
          >
            Reset the demo (all tabs)
          </MenuItem>
        </MenuContent>
      </Menu>}
      <button onClick={() => open('shortcuts')} className="inline-flex cursor-pointer items-center gap-1 rounded px-1 hover:bg-surface-2 hover:text-fg">
        <Keyboard className="size-3.5" /> Shortcuts <Kbd>?</Kbd>
      </button>
    </footer>
  );
}
