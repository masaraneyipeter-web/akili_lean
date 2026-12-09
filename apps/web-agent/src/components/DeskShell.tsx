import { Outlet, useNavigate } from '@tanstack/react-router';
import { useHotkeys } from '@akili/ui';
import { useEffect } from 'react';
import { catchUpFromBus, urgency, useDesk } from '../store';
import { useUi } from '../ui-store';
import { GlobalBar } from './GlobalBar';
import { StatusBar } from './StatusBar';
import { CommandPalette } from './CommandPalette';
import { ShortcutSheet } from './ShortcutSheet';
import { ActionDialogs } from './ActionDialogs';
import { WrapUpDialog } from './WrapUpDialog';
import { OfferAnnouncer } from './OfferAnnouncer';

export function DeskShell() {
  const nav = useNavigate();
  const open = useUi((s) => s.open);

  useEffect(() => {
    catchUpFromBus();
  }, []);

  const stack = () => {
    const now = Date.now();
    return useDesk
      .getState()
      .conversations.filter((c) => c.state === 'active')
      .sort((a, b) => urgency(b, now) - urgency(a, now));
  };
  const jump = (i: number) => {
    const c = stack()[i];
    if (c) {
      useDesk.getState().setActive(c.id);
      nav({ to: '/' });
    }
  };
  const cycle = (d: 1 | -1) => {
    const s = stack();
    if (!s.length) return;
    const idx = s.findIndex((c) => c.id === useDesk.getState().activeId);
    jump((idx + d + s.length) % s.length);
  };
  const active = () => useDesk.getState().activeId;

  useHotkeys({
    'ctrl+k': () => open('palette'),
    '?': () => open('shortcuts'),
    'ctrl+shift+a': () => {
      const offered = useDesk.getState().conversations.find((c) => c.state === 'offered');
      if (offered) {
        useDesk.getState().accept(offered.id);
        nav({ to: '/' });
      }
    },
    'ctrl+shift+r': () => {
      const offered = useDesk.getState().conversations.find((c) => c.state === 'offered');
      if (offered) open('reject', offered.id);
    },
    'ctrl+]': () => cycle(1),
    'ctrl+[': () => cycle(-1),
    ...Object.fromEntries(Array.from({ length: 9 }, (_, i) => [`alt+${i + 1}`, () => jump(i)])),
    'ctrl+shift+b': () => open('break'),
    'ctrl+shift+h': () => {
      const id = active();
      if (id) useDesk.getState().toggleHandover(id);
    },
    'ctrl+shift+k': () => {
      useUi.getState().setContextTab('knowledge');
      setTimeout(() => document.getElementById('kb-search')?.focus(), 30);
    },
    'ctrl+shift+n': () => {
      document.dispatchEvent(new CustomEvent('akili:composer-mode', { detail: 'internal' }));
    },
    'ctrl+shift+p': () => {
      const id = active();
      if (id) open('park', id);
    },
    'ctrl+shift+e': () => {
      const id = active();
      if (id) open('escalate', id);
    },
    'ctrl+shift+w': () => {
      const id = active();
      if (id) useDesk.getState().requestWrapUp(id);
    },
    'ctrl+shift+d': () => {
      const id = active();
      if (id) useDesk.getState().requestWrapUp(id);
    },
    'ctrl+shift+v': () => {
      const id = active();
      if (id) open('stepup', id);
    },
    'ctrl+shift+s': () => document.dispatchEvent(new CustomEvent('akili:insert-suggestion')),
  });

  return (
    <div className="flex h-full min-h-0 flex-col">
      <GlobalBar />
      <div className="min-h-0 flex-1">
        <Outlet />
      </div>
      <StatusBar />
      <CommandPalette />
      <ShortcutSheet />
      <ActionDialogs />
      <WrapUpDialog />
      <OfferAnnouncer />
    </div>
  );
}
