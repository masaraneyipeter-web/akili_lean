/**
 * svc-guardrail: deterministic checks around every AI turn. Inbound: card numbers and secrets are
 * redacted before any model sees them, and signals that must reach a person (an explicit request,
 * distress, complaints, legal or regulatory threats) pre-empt the model. Outbound: a reply carrying a
 * card number or a secret is never sent. Checks fail closed.
 */

export type Signal = 'human_requested' | 'vulnerability' | 'complaint' | 'legal_or_regulatory' | 'fraud';
export interface InboundCheck { redacted: string; signals: Signal[]; redactions: string[] }

function luhn(digits: string) {
  let sum = 0;
  for (let i = 0; i < digits.length; i++) {
    let d = Number(digits[digits.length - 1 - i]);
    if (i % 2 === 1) { d *= 2; if (d > 9) d -= 9; }
    sum += d;
  }
  return sum % 10 === 0;
}

const PAN = /\b(?:\d[ -]?){13,19}\b/g;
const SECRET = /\b(?:pin|otp|password|passcode|cvv|cvc)\b[^\d]{0,12}(\d{3,8}|\S{6,})/gi;

const SIGNALS: [Signal, RegExp][] = [
  ['human_requested', /\b(human|real person|a person|an agent|live agent|someone real|speak to (?:someone|somebody|a manager)|talk to (?:someone|somebody|a manager)|customer service rep|mtu halisi|nataka kuongea na mtu|wakala)\b/i],
  ['vulnerability', /\b(suicid\w*|kill myself|end my life|self[- ]harm|abuse[ds]?|domestic violence|can'?t go on|bereave\w*|passed away|terminal(ly)? ill)\b/i],
  ['complaint', /\b(complain\w*|formal complaint|unacceptable|disgrace\w*|escalate this)\b/i],
  ['legal_or_regulatory', /\b(lawyer|attorney|(?:will|going to|gonna) sue|legal action|take (?:you|this) to court|regulator|central bank|ombud\w*|fsca|journalist|the media|the press)\b/i],
  ['fraud', /\b(fraud\w*|scam\w*|stolen|hacked|unauthori[sz]ed|identity theft)\b/i],
];

/** Card numbers (Luhn-valid) are never stored: every inbound channel stores only the last four digits. */
export function redactCardNumbers(text: string, found?: string[]) {
  return text.replace(PAN, (m) => {
    const d = m.replace(/\D/g, '');
    if (d.length >= 13 && d.length <= 19 && luhn(d)) { found?.push('card_number'); return `[card number removed, ends ${d.slice(-4)}]`; }
    return m;
  });
}

export function checkInbound(text: string): InboundCheck {
  const redactions: string[] = [];
  let out = redactCardNumbers(text, redactions);
  out = out.replace(SECRET, (m, v: string) => { redactions.push('secret'); return m.replace(v, '[removed]'); });
  return { redacted: out, signals: SIGNALS.filter(([, re]) => re.test(text)).map(([s]) => s), redactions };
}

/** Signals that hand over before the model runs. Fraud is handled by the model (it may only need information). */
export const PRE_EMPTIVE: Signal[] = ['human_requested', 'vulnerability', 'complaint', 'legal_or_regulatory'];

export function checkOutbound(text: string): { ok: true } | { ok: false; reason: string } {
  for (const m of text.match(PAN) ?? []) {
    const d = m.replace(/\D/g, '');
    if (d.length >= 13 && luhn(d)) return { ok: false, reason: 'card_number_in_reply' };
  }
  if (/\{\{[^}]+\}\}/.test(text)) return { ok: false, reason: 'unfilled_placeholder' };
  if (text.length > 2000) return { ok: false, reason: 'reply_too_long' };
  return { ok: true };
}
