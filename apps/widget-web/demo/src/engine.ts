/**
 * Scripted AI for the demo chat surface. It imitates the MVP loop (Part XV §15.2,
 * steps 1–5): disclosure → authentication → grounded answer → read-only tool →
 * reversible write tool → handover with a complete context package.
 *
 * This is NOT how the AI works — svc-ai-orchestrator does. It exists so the
 * front end can be demonstrated end to end without a backend.
 */
import { aminaHandover, bus, uid, type Conversation, type HandoverPackage, type Message, type ToolCall } from '@akili/testing';
import { create } from 'zustand';

export type Stage = 'start' | 'otp' | 'asked_card' | 'offered_freeze' | 'frozen' | 'handover' | 'human' | 'ended';

export interface ToolCard {
  id: string;
  label: string;
  detail: string;
  sideEffect: boolean;
  at: number;
}

export type Item = { kind: 'msg'; m: Message } | { kind: 'tool'; t: ToolCard } | { kind: 'otp' } | { kind: 'queue' } | { kind: 'csat' } | { kind: 'tip' };

interface Chat {
  sessionId: string;
  open: boolean;
  stage: Stage;
  items: Item[];
  aiTyping: boolean;
  agentTyping: boolean;
  agentName?: string;
  verified: boolean;
  unknownCount: number;
  tools: ToolCall[];
  rating?: number;
  setOpen: (o: boolean) => void;
  say: (text: string, attachments?: { name: string; size: string }[]) => void;
  submitOtp: (code: string) => void;
  simulateAgent: () => void;
  end: () => void;
  rate: (n: number) => void;
  restart: () => void;
}

const AI = 'Nyota AI';
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

const aiMsg = (text: string, extra: Partial<Message> = {}): Message => ({
  id: uid('m'),
  role: 'ai_agent',
  author: AI,
  text,
  at: Date.now(),
  confidence: 0.9,
  model: 'gw-llm/balanced',
  promptVersion: 'nyota-support@22',
  ...extra,
});

const greeting = (): Item[] => [
  {
    kind: 'msg',
    m: {
      id: uid('d'),
      role: 'system',
      kind: 'disclosure',
      text: 'You’re chatting with Nyota’s AI assistant. A person can join at any time — just ask.',
      at: Date.now(),
    },
  },
  {
    kind: 'msg',
    m: aiMsg('Hi Amina 👋 How can I help today?', { quickReplies: ['A payment I don’t recognise', 'My card isn’t working', 'Talk to a person'] }),
  },
];

export const useChat = create<Chat>((set, get) => {
  const push = (it: Item) => set((s) => ({ items: [...s.items, it] }));
  const ai = async (text: string, extra: Partial<Message> = {}, think = 900) => {
    set({ aiTyping: true });
    await sleep(think);
    set({ aiTyping: false });
    const m = aiMsg(text, extra);
    push({ kind: 'msg', m });
    return m;
  };
  const tool = async (call: Omit<ToolCall, 'id' | 'at' | 'latencyMs' | 'success'>, label: string, detail: string) => {
    set({ aiTyping: true });
    await sleep(700);
    const t: ToolCall = { ...call, id: uid('tc'), at: Date.now(), latencyMs: 400 + Math.round(Math.random() * 300), success: !call.blockedReason };
    set((s) => ({ tools: [...s.tools, t], aiTyping: false }));
    push({ kind: 'tool', t: { id: t.id, label, detail, sideEffect: call.sideEffect, at: t.at } });
  };

  const handover = async (reasonCode: string, reasonText: string, preEmptive: boolean) => {
    const s0 = get();
    if (s0.stage === 'handover' || s0.stage === 'human') return;
    set({ stage: 'handover' });
    await ai(
      reasonCode === 'explicit_request'
        ? 'Of course — I’m bringing in a colleague now. They can see everything we’ve discussed, so you won’t need to repeat anything.'
        : 'I’m bringing in a colleague who can decide on the refund. They can see everything we’ve discussed, so you won’t need to repeat anything.',
      { kind: 'transition', confidence: 0.58 },
      700,
    );
    push({ kind: 'queue' });

    const s = get();
    const messages = s.items.filter((i): i is { kind: 'msg'; m: Message } => i.kind === 'msg').map((i) => ({ ...i.m, quickReplies: undefined }));
    const pkg: HandoverPackage = {
      ...aminaHandover,
      generatedAt: Date.now(),
      reasonCode,
      reasonText,
      preEmptive,
      tools: s.tools,
      summary: {
        ...aminaHandover.summary,
        established: s.verified ? aminaHandover.summary.established : [{ fact: 'Not yet verified', provenance: 'No OTP completed' }],
        attempted: s.tools.length ? aminaHandover.summary.attempted : ['Nothing yet — customer asked for a person straight away'],
        failed: reasonCode === 'explicit_request' ? ['None — explicit request for a person'] : aminaHandover.summary.failed,
      },
      auth: s.verified ? { ...aminaHandover.auth, at: Date.now() - 60_000, expiresAt: Date.now() + 29 * 60_000 } : { level: 'unverified', method: 'None yet', stepUpNeeded: 'OTP before any account action' },
      slice: s.tools.some((t) => t.tool === 'card.freeze')
        ? aminaHandover.slice
        : aminaHandover.slice.filter((x) => x.label !== 'Card'),
    };
    const conv: Conversation = {
      id: s.sessionId,
      workItemId: uid('wi'),
      channel: 'web_chat',
      customerId: 'cus_amina',
      organizationId: 'org_nyota',
      queue: 'Nyota · Disputes',
      state: 'offered',
      priority: 85,
      language: 'en-NG',
      offeredAt: Date.now(),
      offerTimeoutMs: 60_000,
      unread: 1,
      sentiment: pkg.sentiment,
      compliance: ['AI disclosed', ...(s.tools.some((t) => t.sideEffect) ? ['Card frozen'] : [])],
      tags: ['dispute', 'live-demo'],
      concurrencyCost: 0.25,
      aiHandled: true,
      waitingSince: Date.now(),
      handover: pkg,
      sla: { kind: 'first_response', policy: 'Premium chat · 2 min', startedAt: Date.now(), targetMs: 120_000 },
      messages: [
        ...messages,
        { id: uid('hm'), role: 'system', kind: 'handover_marker', text: `Handover · ${reasonText.split('.')[0]}`, at: Date.now() },
      ],
    };
    bus.publish({ type: 'handover.requested', sessionId: s.sessionId, conversation: conv });
    setTimeout(() => {
      if (get().stage === 'handover') push({ kind: 'tip' });
    }, 9000);
  };

  const respond = async (text: string) => {
    const t = text.toLowerCase();
    const { stage, verified } = get();

    // Explicit request for a human: pre-emptive, never a retention loop (Part VIII §8.5.1 #2)
    if (/\b(human|person|agent|someone|real|manager|talk to)\b/.test(t)) {
      return handover('explicit_request', 'Customer asked for a person. Handed over immediately, as policy requires.', true);
    }
    if (/refund|money back|reverse|return my/.test(t)) {
      if (!verified) {
        await ai('I can help with that. First I need to verify it’s you — I’ve sent a 6-digit code to +234 ••• ••• 1847.');
        set({ stage: 'otp' });
        push({ kind: 'otp' });
        return;
      }
      await tool({ tool: 'payments.refund', tier: 3, params: { txn: 'TXN-88213', amount: '12500' }, result: 'Not executed', sideEffect: false, blockedReason: 'Tier 3 — needs human decision' }, 'Refund needs a person', 'Refunds are decided by our team');
      return handover('tier3_tool_without_grant', 'Customer wants a refund for a debit she says she did not make. The refund tool is Tier 3 and needs a person to decide.', false);
    }
    if (stage === 'asked_card') {
      set({ stage: 'offered_freeze' });
      await ai('Thanks. I’d recommend freezing the card ending 4417 now so nothing else goes through. Shall I do that?', {
        citations: [{ articleId: 'kb_freeze', title: 'Freezing and unfreezing your card', anchor: '§1', version: 4 }],
        quickReplies: ['Yes, freeze it', 'No, leave it'],
      });
      return;
    }
    if (stage === 'offered_freeze' && /yes|freeze|ok|please/.test(t)) {
      await tool({ tool: 'card.freeze', tier: 2, params: { card: '•••• 4417' }, result: 'Card frozen', sideEffect: true }, 'Card •••• 4417 frozen', 'You can unfreeze it any time in the app');
      set({ stage: 'frozen' });
      await ai('Done — your card ending 4417 is frozen. Would you like me to start a dispute for the ₦12,500?', { quickReplies: ['I want my money back', 'That’s all for now'] });
      return;
    }
    if (/debit|payment|transaction|recogni|charge|12,?500|don.t know/.test(t)) {
      if (!verified) {
        await ai('I’m sorry to hear that. To look at your account I need to verify it’s you — I’ve sent a 6-digit code to +234 ••• ••• 1847.');
        set({ stage: 'otp' });
        push({ kind: 'otp' });
        return;
      }
    }
    if (/card/.test(t) && !/freeze/.test(t)) {
      await ai('If your card is being declined, check it isn’t frozen in Settings › Cards. If it still fails, I can look into it for you.', {
        citations: [{ articleId: 'kb_freeze', title: 'Freezing and unfreezing your card', anchor: '§2', version: 4 }],
        confidence: 0.81,
      });
      return;
    }
    if (/that.s all|thanks|thank you|bye/.test(t)) {
      await ai('You’re welcome, Amina. Is there anything else I can help with?', { quickReplies: ['No, that’s all'] });
      return;
    }
    const n = get().unknownCount + 1;
    set({ unknownCount: n });
    if (n >= 2) return handover('loop_detected', 'The AI could not understand the request twice in a row, so it handed over rather than ask again.', false);
    await ai('I’m not completely sure I understood. Could you tell me a little more — for example, is this about a payment, your card, or a transfer?', { confidence: 0.48 });
  };

  // Subscribe once the store exists (wire is hoisted).
  queueMicrotask(wire);

  return {
    sessionId: uid('live'),
    open: false,
    stage: 'start',
    items: greeting(),
    aiTyping: false,
    agentTyping: false,
    verified: false,
    unknownCount: 0,
    tools: [],
    setOpen: (open) => set({ open }),
    say: (text, attachments) => {
      const m: Message = { id: uid('c'), role: 'customer', text, at: Date.now(), attachments };
      push({ kind: 'msg', m });
      const st = get().stage;
      if (st === 'handover' || st === 'human') {
        bus.publish({ type: 'widget.customer_message', sessionId: get().sessionId, message: m });
        if (st === 'human' && get().agentName === 'Thandi (simulated)') simulatedReply();
        return;
      }
      if (st === 'ended') return;
      void respond(text);
    },
    submitOtp: async (code) => {
      set((s) => ({ items: s.items.filter((i) => i.kind !== 'otp'), stage: 'start' }));
      push({ kind: 'msg', m: { id: uid('c'), role: 'customer', text: code.replace(/./g, '•'), at: Date.now() } });
      await tool({ tool: 'customer.verify_otp', tier: 1, params: { destination: '+234 ••• ••• 1847' }, result: 'Verified', sideEffect: false }, 'Identity verified', 'One-time code to +234 ••• ••• 1847');
      set({ verified: true });
      await tool({ tool: 'transactions.lookup', tier: 1, params: { range: 'last 7 days' }, result: '1 match: TXN-88213', sideEffect: false }, 'Checked your recent transactions', 'Read-only — nothing was changed');
      set({ stage: 'asked_card' });
      await ai('Thanks, you’re verified. I can see a debit of ₦12,500 to “QuickMart POS 22” on 3 Dec at 18:42. Was your card with you at the time?', {
        quickReplies: ['Yes, it was with me', 'No, I lost it'],
        confidence: 0.94,
      });
    },
    simulateAgent: () => {
      set((s) => ({ items: s.items.filter((i) => i.kind !== 'tip' && i.kind !== 'queue') }));
      joined('Thandi (simulated)');
      setTimeout(() => agentSays('Hi Amina, I’m Thandi. I’ve read your conversation, so no need to repeat anything. I’ve added a provisional credit of ₦12,500 to your wallet while we raise a dispute with the merchant — it usually takes up to 10 business days.'), 2200);
    },
    end: () => {
      set({ stage: 'ended' });
      push({ kind: 'msg', m: { id: uid('s'), role: 'system', text: 'You ended the chat. A transcript has been emailed to a••••@m••l.com.', at: Date.now() } });
      push({ kind: 'csat' });
      bus.publish({ type: 'conversation.closed', sessionId: get().sessionId, by: 'customer', at: Date.now() });
    },
    rate: (n) => set({ rating: n }),
    restart: () =>
      set({ sessionId: uid('live'), stage: 'start', items: greeting(), verified: false, unknownCount: 0, tools: [], agentName: undefined, rating: undefined }),
  };

  function joined(name: string) {
    set((s) => ({
      stage: 'human',
      agentName: name,
      items: [...s.items.filter((i) => i.kind !== 'queue' && i.kind !== 'tip'), { kind: 'msg', m: { id: uid('s'), role: 'system', text: `${name.replace(' (simulated)', '')} from Nyota joined the chat`, at: Date.now() } }],
    }));
  }
  function agentSays(text: string) {
    set({ agentTyping: false });
    push({ kind: 'msg', m: { id: uid('h'), role: 'human_agent', author: (get().agentName ?? 'Agent').replace(' (simulated)', ''), text, at: Date.now() } });
  }
  function simulatedReply() {
    set({ agentTyping: true });
    setTimeout(() => agentSays('You’re welcome. Your card stays frozen until you unfreeze it in the app. Anything else I can help with?'), 2500);
  }
  // Wire the bus: a human in the Agent Desktop tab answers this widget.
  function wire() {
    bus.subscribe((e) => {
      const s = get();
      if (!('sessionId' in e) || e.sessionId !== s.sessionId) return;
      if (e.type === 'agent.accepted') joined(e.agentName.split(' ')[0]);
      if (e.type === 'agent.message') {
        if (s.stage !== 'human') joined('Thandi');
        set({ agentTyping: false });
        push({ kind: 'msg', m: { ...e.message, author: e.message.author ?? 'Agent' } });
      }
      if (e.type === 'agent.typing') set({ agentTyping: e.typing });
      if (e.type === 'conversation.closed' && e.by === 'agent') {
        push({ kind: 'msg', m: { id: uid('s'), role: 'system', text: 'The chat was closed by Nyota. Thanks for contacting us.', at: Date.now() } });
        push({ kind: 'csat' });
        set({ stage: 'ended' });
      }
    });
  }
});
