/**
 * AKILI production web chat widget (ADR-016): vanilla TypeScript, Shadow DOM, no framework.
 *
 *   <script async src="https://<akili-host>/widget.js" data-akili-key="wk_..."></script>
 *
 * Optional attributes: data-akili-api (API origin; defaults to the script's origin),
 * data-akili-name, data-akili-email (pre-identified visitor), data-akili-open="true".
 *
 * Messages typed while offline are queued in localStorage and sent on reconnect; the server
 * de-duplicates them by client id, so a retry never double-posts.
 */

export {};

interface Msg { id: string; role: 'customer' | 'ai_agent' | 'human_agent' | 'system'; author?: string; text: string; at: number; kind?: string; pending?: boolean; failed?: boolean }
interface Cfg { brandName: string; accent: string; greeting: string; aiEnabled: boolean; quickReplies: string[]; humanCheckSiteKey?: string | null }
interface Saved { visitorId?: string; token?: string; conversationId?: string; queue: { clientId: string; text: string; at: number }[] }

const script = (document.currentScript as HTMLScriptElement | null) ?? document.querySelector<HTMLScriptElement>('script[data-akili-key]');
const KEY = script?.dataset.akiliKey ?? '';
const API = (script?.dataset.akiliApi ?? (script?.src ? new URL(script.src).origin : location.origin)).replace(/\/$/, '');
const STORE = `akili-chat:${KEY}`;

const load = (): Saved => { try { return { queue: [], ...JSON.parse(localStorage.getItem(STORE) ?? '{}') }; } catch { return { queue: [] }; } };
const save = () => { try { localStorage.setItem(STORE, JSON.stringify(saved)); } catch { /* private mode: in-memory only */ } };
const rid = () => (crypto.randomUUID?.() ?? `${Date.now()}-${Math.random()}`).replace(/-/g, '').slice(0, 24);

let saved = load();
let cfg: Cfg = { brandName: 'Support', accent: '#0b6e64', greeting: 'Hi! How can we help today?', aiEnabled: false, quickReplies: [] };
let messages: Msg[] = [];
let closed = false;
let withHuman = false;
let ws: WebSocket | null = null;
let retry = 0;
let open = false;

async function api<T>(method: string, path: string, body?: unknown): Promise<T> {
  const headers: Record<string, string> = { 'content-type': 'application/json' };
  if (saved.token) headers['x-akili-visitor'] = saved.token;
  const res = await fetch(`${API}${path}`, { method, headers, body: body === undefined ? undefined : JSON.stringify(body) });
  if (!res.ok) {
    const err = new Error(`${res.status}`) as Error & { status: number; humanCheck?: boolean };
    err.status = res.status;
    if (res.status === 403) {
      const code = ((await res.json().catch(() => null)) as { error?: { code?: string } } | null)?.error?.code ?? '';
      err.humanCheck = code.startsWith('human_check');
    }
    throw err;
  }
  return res.json() as Promise<T>;
}

// ── DOM ────────────────────────────────────────────────────────────────────────────────────────────
const host = document.createElement('div');
host.setAttribute('data-akili-widget', '');
const root = host.attachShadow({ mode: 'open' });
const h = <K extends keyof HTMLElementTagNameMap>(tag: K, attrs: Record<string, string> = {}, ...kids: (Node | string)[]) => {
  const el = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs)) el.setAttribute(k, v);
  el.append(...kids);
  return el;
};

const style = h('style');
const launcher = h('button', { class: 'launcher', 'aria-label': 'Open chat', 'aria-expanded': 'false' });
launcher.innerHTML = '<svg viewBox="0 0 24 24" width="26" height="26" aria-hidden="true"><path fill="currentColor" d="M4 4h16a2 2 0 0 1 2 2v10a2 2 0 0 1-2 2H9l-5 4v-4a2 2 0 0 1-2-2V6a2 2 0 0 1 2-2z"/></svg>';
const title = h('h2', { id: 'akili-title' });
const status = h('p', { class: 'status' });
const closeBtn = h('button', { class: 'icon', 'aria-label': 'Minimise chat' }, '×');
const header = h('header', {}, h('div', {}, title, status), closeBtn);
const list = h('ol', { class: 'list', 'aria-live': 'polite', 'aria-relevant': 'additions', tabindex: '0', 'aria-label': 'Messages' });
const banner = h('div', { class: 'banner', role: 'status', hidden: '' });
const quick = h('div', { class: 'quick' });
const input = h('textarea', { rows: '1', placeholder: 'Type your message…', 'aria-label': 'Message', maxlength: '4000', dir: 'auto' });
const send = h('button', { class: 'send', 'aria-label': 'Send' }, 'Send');
const human = h('button', { class: 'link' }, 'Talk to a person');
const end = h('button', { class: 'link' }, 'End chat');
const foot = h('div', { class: 'foot' }, human, end);
const form = h('form', {}, input, send);
const panel = h('section', { class: 'panel', role: 'dialog', 'aria-labelledby': 'akili-title', hidden: '' }, header, banner, list, quick, form, foot);
root.append(style, panel, launcher);

function css() {
  style.textContent = `
:host { all: initial; }
* { box-sizing: border-box; font-family: system-ui, -apple-system, "Segoe UI", Roboto, sans-serif; }
.launcher { position: fixed; right: 20px; bottom: 20px; width: 56px; height: 56px; border-radius: 50%; border: 0; cursor: pointer;
  background: ${cfg.accent}; color: #fff; box-shadow: 0 6px 20px rgba(0,0,0,.2); z-index: 2147483000; display: grid; place-items: center; }
.launcher:focus-visible, button:focus-visible, textarea:focus-visible { outline: 3px solid ${cfg.accent}; outline-offset: 2px; }
.panel { position: fixed; right: 20px; bottom: 88px; width: 370px; max-width: calc(100vw - 24px); height: 560px; max-height: calc(100vh - 110px);
  background: #fff; color: #1b1f24; border-radius: 14px; box-shadow: 0 12px 40px rgba(0,0,0,.22); display: flex; flex-direction: column;
  overflow: hidden; z-index: 2147483000; font-size: 14px; line-height: 1.45; }
.panel[hidden] { display: none; }
@media (max-width: 480px) { .panel { inset: 0; width: 100%; max-width: none; height: 100%; max-height: none; border-radius: 0; } }
header { background: ${cfg.accent}; color: #fff; padding: 12px 14px; display: flex; align-items: center; justify-content: space-between; }
h2 { margin: 0; font-size: 15px; font-weight: 600; } .status { margin: 2px 0 0; font-size: 12px; opacity: .9; }
.icon { background: none; border: 0; color: #fff; font-size: 24px; line-height: 1; cursor: pointer; padding: 4px 8px; border-radius: 6px; }
.banner { background: #fff6e0; color: #5c4400; padding: 8px 14px; font-size: 12px; border-bottom: 1px solid #f0e0b0; }
.banner[hidden] { display: none; }
.list { list-style: none; margin: 0; padding: 14px; flex: 1; overflow-y: auto; display: flex; flex-direction: column; gap: 8px; background: #f7f8fa; }
.m { max-width: 82%; padding: 8px 11px; border-radius: 12px; white-space: pre-wrap; overflow-wrap: anywhere; }
.m .who { display: block; font-size: 11px; color: #5b6470; margin-bottom: 2px; font-weight: 600; }
.customer { align-self: flex-end; background: ${cfg.accent}; color: #fff; border-bottom-right-radius: 4px; }
.customer .who { color: rgba(255,255,255,.85); }
.ai_agent, .human_agent { align-self: flex-start; background: #fff; border: 1px solid #e3e6ea; border-bottom-left-radius: 4px; }
.sys { align-self: center; color: #5b6470; font-size: 12px; text-align: center; max-width: 90%; }
.disclosure { align-self: stretch; background: #eef4ff; color: #1f3a6b; border: 1px solid #d5e2fb; font-size: 12px; text-align: center; border-radius: 8px; padding: 6px 10px; }
.meta { font-size: 11px; opacity: .75; margin-top: 3px; display: block; }
.failed .meta { color: #ffd7d7; opacity: 1; }
.quick { display: flex; flex-wrap: wrap; gap: 6px; padding: 0 14px 8px; background: #f7f8fa; }
.quick button { border: 1px solid ${cfg.accent}; color: ${cfg.accent}; background: #fff; border-radius: 16px; padding: 5px 10px; font-size: 13px; cursor: pointer; }
form { display: flex; gap: 8px; padding: 10px; border-top: 1px solid #e3e6ea; background: #fff; }
textarea { flex: 1; resize: none; border: 1px solid #cfd4da; border-radius: 10px; padding: 8px 10px; font-size: 14px; max-height: 120px; color: inherit; }
.send { background: ${cfg.accent}; color: #fff; border: 0; border-radius: 10px; padding: 0 14px; font-weight: 600; cursor: pointer; }
.send:disabled { opacity: .5; cursor: default; }
.foot { display: flex; justify-content: space-between; padding: 0 12px 10px; background: #fff; }
.link { background: none; border: 0; color: #3d4652; font-size: 12px; text-decoration: underline; cursor: pointer; padding: 2px; }
.link[hidden] { display: none; }
@media (prefers-reduced-motion: no-preference) { .m { animation: in .15s ease-out; } @keyframes in { from { opacity: 0; transform: translateY(4px); } } }
@media (prefers-color-scheme: dark) {
  .panel { background: #16191d; color: #e8eaed; } .list, .quick { background: #0f1114; }
  .ai_agent, .human_agent { background: #1f2328; border-color: #2c3137; } .m .who, .sys, .link { color: #a9b1bb; }
  form, .foot { background: #16191d; border-color: #2c3137; } textarea { background: #0f1114; border-color: #3a4048; }
  .disclosure { background: #18243a; color: #c9d8f5; border-color: #24375a; } .quick button { background: #16191d; }
}`;
}

const time = (t: number) => new Date(t).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
function who(m: Msg) {
  if (m.role === 'ai_agent') return `${cfg.brandName} AI assistant`;
  if (m.role === 'human_agent') return `${m.author ?? 'Agent'} · Team`;
  return 'You';
}

function render() {
  title.textContent = cfg.brandName;
  status.textContent = closed ? 'Chat ended' : withHuman ? 'You’re chatting with our team' : cfg.aiEnabled ? 'AI assistant · a person can join any time' : 'We usually reply in a few minutes';
  const rows = messages.length ? messages : [{ id: 'greet', role: 'system', kind: 'greeting', text: cfg.greeting, at: Date.now() } as Msg];
  list.replaceChildren(...rows.map((m) => {
    if (m.kind === 'disclosure') return h('li', { class: 'disclosure', dir: 'auto' }, m.text);
    if (m.role === 'system' && m.kind !== 'greeting') return h('li', { class: 'sys', dir: 'auto' }, m.text);
    const li = h('li', { class: `m ${m.role === 'system' ? 'ai_agent' : m.role}${m.failed ? ' failed' : ''}`, dir: 'auto' },
      h('span', { class: 'who' }, m.role === 'system' ? cfg.brandName : who(m)), m.text,
      h('span', { class: 'meta' }, m.failed ? 'Not sent yet — will retry when you’re back online' : m.pending ? 'Sending…' : time(m.at)));
    return li;
  }));
  list.scrollTop = list.scrollHeight;
  quick.replaceChildren(...(messages.some((m) => m.role === 'customer') || closed ? [] : cfg.quickReplies.map((q) => {
    const b = h('button', { type: 'button' }, q);
    b.onclick = () => void submit(q);
    return b;
  })));
  human.hidden = closed || withHuman;
  end.hidden = closed || !saved.conversationId;
  input.disabled = false;
  input.placeholder = closed ? 'Type to start a new chat…' : 'Type your message…';
}

function setBanner(text: string | null) {
  if (text) { banner.textContent = text; banner.hidden = false; } else banner.hidden = true;
}

// ── Bot check (Cloudflare Turnstile) ──────────────────────────────────────────────────────────────
// Only when the platform has Turnstile keys, and only when a chat starts. Most visitors never see it
// (interaction-only); the host page must allow https://challenges.cloudflare.com (script and frame).
interface Turnstile { render(el: HTMLElement, o: Record<string, unknown>): string; remove(id: string): void }
let turnstile: Promise<Turnstile> | null = null;
function loadTurnstile(): Promise<Turnstile> {
  turnstile ??= new Promise<Turnstile>((resolve, reject) => {
    const s = document.createElement('script');
    s.src = 'https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit';
    s.async = true;
    s.onload = () => resolve((window as unknown as { turnstile: Turnstile }).turnstile);
    s.onerror = () => { turnstile = null; reject(new Error('bot check unavailable')); };
    document.head.append(s);
  });
  return turnstile;
}
async function humanToken(): Promise<string | undefined> {
  const sitekey = cfg.humanCheckSiteKey;
  if (!sitekey) return undefined;
  const ts = await loadTurnstile();
  // Turnstile's frame lives in the page, not in the widget's shadow root; placed just above the chat panel.
  const box = document.createElement('div');
  box.setAttribute('data-akili-check', '');
  box.style.cssText = 'position:fixed;right:24px;bottom:100px;z-index:2147483647';
  document.body.append(box);
  let id = '';
  try {
    return await new Promise<string>((resolve, reject) => {
      id = ts.render(box, { sitekey, action: 'chat_start', appearance: 'interaction-only',
        callback: resolve, 'error-callback': () => reject(new Error('bot check failed')), 'timeout-callback': () => reject(new Error('bot check timed out')) });
    });
  } finally {
    if (id) ts.remove(id);
    box.remove();
  }
}

// ── Session and transport ─────────────────────────────────────────────────────────────────────────
async function ensureSession() {
  if (saved.token && !closed) return;
  let token: string | undefined;
  try { token = await humanToken(); } catch {
    throw Object.assign(new Error('bot check'), { humanCheck: true });
  }
  const r = await api<{ conversationId: string; visitorId: string; token: string }>('POST', '/v1/widget/sessions', {
    key: KEY, visitorId: saved.visitorId, name: script?.dataset.akiliName, email: script?.dataset.akiliEmail, language: navigator.language?.slice(0, 5),
    humanToken: token,
  });
  saved = { ...saved, visitorId: r.visitorId, token: r.token, conversationId: r.conversationId };
  save();
  closed = false;
  messages = messages.filter((m) => m.pending || m.failed); // keep what the visitor is still sending
  connect();
}

async function refresh() {
  if (!saved.token) return;
  try {
    const r = await api<{ state: string; withHuman: boolean; items: Msg[] }>('GET', '/v1/widget/messages');
    const pending = messages.filter((m) => m.pending || m.failed);
    const extra = messages.filter((m) => !m.pending && !m.failed && !r.items.some((i) => i.id === m.id) && m.role === 'customer');
    messages = [...r.items, ...extra, ...pending.filter((p) => !r.items.some((i) => i.text === p.text && i.role === 'customer' && i.at >= p.at - 60_000))]
      .sort((a, b) => a.at - b.at);
    closed = r.state === 'closed';
    withHuman = r.withHuman;
    render();
  } catch (e) {
    if ((e as { status?: number }).status === 401 || (e as { status?: number }).status === 404) { saved = { ...saved, token: undefined, conversationId: undefined }; save(); }
  }
}

function connect() {
  if (!saved.token || ws) return;
  const url = `${API.replace(/^http/, 'ws')}/v1/widget/stream?token=${encodeURIComponent(saved.token)}`;
  const sock = new WebSocket(url);
  ws = sock;
  sock.onopen = () => { retry = 0; setBanner(null); void refresh().then(flush); };
  sock.onmessage = (ev) => {
    let f: any;
    try { f = JSON.parse(String(ev.data)); } catch { return; }
    if (f.type === 'message' && f.message && !messages.some((m) => m.id === f.message.id)) {
      messages.push(f.message);
      if (f.message.role === 'human_agent' || (f.message.kind === 'transition' && /joined/.test(f.message.text))) withHuman = true;
      render();
      if (!open) launcher.setAttribute('aria-label', 'Open chat — new message');
    } else if (f.type === 'conversation.closed') {
      closed = true;
      render();
    }
  };
  sock.onclose = (ev) => {
    ws = null;
    if (ev.code === 4401) { saved = { ...saved, token: undefined }; save(); return; }
    if (!saved.token || closed) return;
    setBanner('Reconnecting…');
    const wait = Math.min(30_000, 1000 * 2 ** retry++) * (0.7 + Math.random() * 0.6);
    setTimeout(connect, wait);
  };
}

/** Sends queued messages in order; stops at the first network failure and keeps the rest. */
let flushing: Promise<void> | null = null;
function flush(): Promise<void> {
  flushing ??= drain().finally(() => { flushing = null; });
  return flushing;
}
async function drain() {
  while (saved.queue.length) {
    const q = saved.queue[0];
    try {
      await ensureSession();
      const m = await api<Msg | { duplicate: true }>('POST', '/v1/widget/messages', { text: q.text, clientId: q.clientId });
      const local = messages.find((x) => x.id === q.clientId);
      if ('duplicate' in m) { if (local) Object.assign(local, { pending: false, failed: false }); } // the server already had it
      else if (local) Object.assign(local, m, { pending: false, failed: false });
      else if (!messages.some((x) => x.id === m.id)) messages.push(m);
      saved.queue.shift();
      save();
    } catch (e) {
      const st = (e as { status?: number }).status;
      if ((e as { humanCheck?: boolean }).humanCheck) { // keep the message; the visitor can retry after reloading
        for (const m of messages) if (saved.queue.some((x) => x.clientId === m.id)) { m.pending = false; m.failed = true; }
        setBanner('We couldn’t confirm you’re a person. Please reload the page and try again.');
        break;
      }
      if (st === 409) { closed = true; saved.token = undefined; save(); continue; } // chat ended: next attempt opens a new one
      if (st && st >= 400 && st < 500 && st !== 429) { saved.queue.shift(); save(); continue; }
      for (const m of messages) if (saved.queue.some((x) => x.clientId === m.id)) { m.pending = false; m.failed = true; }
      setBanner('You’re offline. Messages will send when the connection returns.');
      break;
    }
  }
  render();
}

async function submit(text: string) {
  const t = text.trim();
  if (!t) return;
  input.value = '';
  if (closed) { closed = false; saved.token = undefined; messages = []; }
  const clientId = rid();
  messages.push({ id: clientId, role: 'customer', text: t, at: Date.now(), pending: true });
  saved.queue.push({ clientId, text: t, at: Date.now() });
  save();
  render();
  await flush();
}

form.addEventListener('submit', (e) => { e.preventDefault(); void submit(input.value); });
input.addEventListener('keydown', (e) => { if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); void submit(input.value); } });
input.addEventListener('input', () => { input.style.height = 'auto'; input.style.height = `${Math.min(120, input.scrollHeight)}px`; });
human.onclick = async () => {
  try { await ensureSession(); await api('POST', '/v1/widget/handover'); await refresh(); } catch { setBanner('Could not reach the team. Please try again.'); }
};
end.onclick = async () => {
  try { await api('POST', '/v1/widget/close'); closed = true; render(); } catch { /* stays open */ }
};
function toggle(v = !open) {
  open = v;
  panel.hidden = !v;
  launcher.setAttribute('aria-expanded', String(v));
  launcher.setAttribute('aria-label', v ? 'Close chat' : 'Open chat');
  if (v) { render(); input.focus(); if (saved.token) { connect(); void refresh(); } } else launcher.focus();
}
launcher.onclick = () => toggle();
closeBtn.onclick = () => toggle(false);
panel.addEventListener('keydown', (e) => { if (e.key === 'Escape') toggle(false); });
addEventListener('online', () => void flush());

async function boot() {
  if (!KEY) { console.warn('[akili] data-akili-key is missing'); return; }
  try { cfg = { ...cfg, ...(await api<Cfg>('GET', `/v1/widget/config?key=${encodeURIComponent(KEY)}`)) }; } catch { /* defaults */ }
  css();
  document.body.append(host);
  if (saved.token) { connect(); await refresh(); }
  if (saved.queue.length) {
    messages.push(...saved.queue.map((q) => ({ id: q.clientId, role: 'customer' as const, text: q.text, at: q.at, failed: true })));
    void flush();
  }
  render();
  if (script?.dataset.akiliOpen === 'true') toggle(true);
}

if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', () => void boot());
else void boot();

/** Small public API for the host page. */
(window as unknown as { AkiliChat: unknown }).AkiliChat = { open: () => toggle(true), close: () => toggle(false) };
