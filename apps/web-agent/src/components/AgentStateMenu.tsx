import type { AgentState } from '@akili/testing';
import {
  AgentStateDot,
  Avatar,
  Menu,
  MenuContent,
  MenuItem,
  MenuLabel,
  MenuSeparator,
  MenuTrigger,
  agentStateMeta,
  formatDuration,
  useNow,
} from '@akili/ui';
import { useAccountSecurity } from '@akili/client';
import { ChevronDown, Clock, LogOut, ShieldCheck } from 'lucide-react';
import { useDesk } from '../store';

const OPTIONS: { state: AgentState; reason?: string }[] = [
  { state: 'available' },
  { state: 'break', reason: 'Short break' },
  { state: 'lunch', reason: 'Lunch' },
  { state: 'meeting', reason: 'Team huddle' },
  { state: 'training', reason: 'Product training' },
  { state: 'admin', reason: 'Back-office work' },
];

export function AgentStateMenu() {
  const now = useNow();
  const { agentState, stateSince, stateReason, pendingState, me, setAgentState } = useDesk();
  const m = agentStateMeta[agentState];
  const account = useAccountSecurity();
  return (
    <div className="flex items-center gap-2">
      {pendingState && (
        <span className="hidden items-center gap-1 rounded-md bg-warn-soft px-2 py-1 text-[11px] font-medium text-warn lg:inline-flex" role="status">
          <Clock className="size-3" />
          {agentStateMeta[pendingState.state].label} pending — applies when current work ends
          <button className="ml-1 cursor-pointer underline" onClick={() => useDesk.setState({ pendingState: undefined })}>
            Cancel
          </button>
        </span>
      )}
      <Menu>
        <MenuTrigger
          className="inline-flex h-8 cursor-pointer items-center gap-2 rounded-md border border-border bg-surface pl-1 pr-2 text-xs hover:bg-surface-2"
          aria-label={`Your state: ${m.label}. Change state`}
        >
          <span className="relative">
            <Avatar initials={me.initials} size="sm" />
            <AgentStateDot state={agentState} className="absolute -bottom-0.5 -right-0.5" />
          </span>
          <span className="flex flex-col items-start leading-tight">
            <span className="font-semibold text-fg">{m.label}</span>
            <span className="tabular text-[10px] text-muted">{formatDuration(now - stateSince)}</span>
          </span>
          <ChevronDown className="size-3.5 text-muted" />
        </MenuTrigger>
        <MenuContent align="end" className="w-64">
          <MenuLabel>
            {me.name} · {stateReason ?? m.label}
          </MenuLabel>
          {OPTIONS.map((o) => (
            <MenuItem key={o.state} onSelect={() => setAgentState(o.state, o.reason)}>
              <AgentStateDot state={o.state} />
              <span>{agentStateMeta[o.state].label}</span>
              {o.reason && <span className="ml-auto text-xs text-faint">{o.reason}</span>}
            </MenuItem>
          ))}
          <MenuSeparator />
          <div className="px-2 py-1.5 text-[11px] leading-snug text-muted">
            Non-routable states wait until your active work is finished — they are queued, never ignored. Shortcut <b>Ctrl+Shift+B</b>.
          </div>
          {account.live && (
            <>
              <MenuSeparator />
              <MenuItem onSelect={account.openTwoFactor} disabled={account.mfaEnabled !== false}>
                <ShieldCheck className="size-4" />
                <span>{account.mfaEnabled ? 'Two-factor sign-in is on' : 'Turn on two-factor sign-in'}</span>
              </MenuItem>
              <MenuItem onSelect={() => void account.signOut()}>
                <LogOut className="size-4" />
                <span>Sign out</span>
              </MenuItem>
            </>
          )}
        </MenuContent>
      </Menu>
      {account.dialog}
    </div>
  );
}
