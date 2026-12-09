import { useShallow } from 'zustand/react/shallow';
import { customerById } from '@akili/testing';
import { useEffect, useRef, useState } from 'react';
import { useDesk } from '../store';

/** Offers are announced assertively, but never steal focus from a composer. */
export function OfferAnnouncer() {
  const offered = useDesk(useShallow((s) => s.conversations.filter((c) => c.state === 'offered')));
  const seen = useRef(new Set<string>());
  const [msg, setMsg] = useState('');
  useEffect(() => {
    for (const c of offered) {
      if (!seen.current.has(c.id)) {
        seen.current.add(c.id);
        const name = customerById(c.customerId)?.name ?? 'Customer';
        setMsg(`New ${c.channel.replace('_', ' ')} offered from ${name}, queue ${c.queue}. Press Control Shift A to accept.`);
        if (document.hidden) document.title = '● New offer · AKILI';
      }
    }
  }, [offered]);
  useEffect(() => {
    const onVis = () => !document.hidden && (document.title = 'AKILI · Agent Desktop');
    document.addEventListener('visibilitychange', onVis);
    return () => document.removeEventListener('visibilitychange', onVis);
  }, []);
  return (
    <div aria-live="assertive" className="sr-only">
      {msg}
    </div>
  );
}
