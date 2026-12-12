/**
 * Demo fixtures. Every organisation, person and figure here is fictional.
 * Times are relative to page load so the SLA clocks are always "live".
 */
import type {
  Agent,
  Article,
  CannedResponse,
  Conversation,
  Customer,
  Disposition,
  HandoverPackage,
  Language,
  Organization,
  Queue,
  Ticket,
  TimelineEntry,
} from './domain';

export const T0 = Date.now();
export const sec = (n: number) => n * 1000;
export const min = (n: number) => n * 60_000;
export const hr = (n: number) => n * 3_600_000;
export const ago = (ms: number) => T0 - ms;
export const ahead = (ms: number) => T0 + ms;
/** HH:MM for a fixture time, so stamps inside text agree with the live clock. */
export const hhmm = (t: number) => new Date(t).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', hour12: false });

export const tenant = {
  id: 'ten_savanna',
  name: 'Savanna CX',
  kind: 'BPO',
  cell: 'eu-1',
  plan: 'Growth',
  seats: 64,
};

export const organizations: Organization[] = [
  { id: 'org_nyota', name: 'Nyota Pay', short: 'Nyota', vertical: 'Fintech · mobile wallet', country: 'NG · KE', color: '#6a4ce2' },
  { id: 'org_baobab', name: 'Baobab Home Store', short: 'Baobab', vertical: 'E-commerce', country: 'KE', color: '#f47230' },
  { id: 'org_mlima', name: 'Mlima Insurance', short: 'Mlima', vertical: 'Insurance', country: 'ZA', color: '#00b894' },
];

export const orgById = (id: string) => organizations.find((o) => o.id === id)!;

export const languages: Language[] = [
  { code: 'en-GB', name: 'English', tier_text: 'T1', tier_stt: 'T1', tier_tts: 'T1', enabled: true },
  { code: 'en-NG', name: 'English (Nigeria)', tier_text: 'T1', tier_stt: 'T1', tier_tts: 'T2', enabled: true },
  { code: 'en-KE', name: 'English (Kenya)', tier_text: 'T1', tier_stt: 'T1', tier_tts: 'T2', enabled: true },
  { code: 'en-ZA', name: 'English (South Africa)', tier_text: 'T1', tier_stt: 'T1', tier_tts: 'T1', enabled: true },
  { code: 'en-GH', name: 'English (Ghana)', tier_text: 'T1', tier_stt: 'T1', tier_tts: 'T2', enabled: true },
  { code: 'fr', name: 'French', tier_text: 'T1', tier_stt: 'T1', tier_tts: 'T1', enabled: true },
  { code: 'pt', name: 'Portuguese', tier_text: 'T1', tier_stt: 'T1', tier_tts: 'T1', enabled: true },
  { code: 'ar', name: 'Arabic (MSA)', tier_text: 'T1', tier_stt: 'T1', tier_tts: 'T2', rtl: true, enabled: true },
  { code: 'ar-EG', name: 'Arabic (Egypt)', tier_text: 'T1', tier_stt: 'T2', tier_tts: 'T3', rtl: true, enabled: false },
  { code: 'af', name: 'Afrikaans', tier_text: 'T1', tier_stt: 'T1', tier_tts: 'T2', enabled: true },
  { code: 'sw', name: 'Swahili', tier_text: 'T1', tier_stt: 'T1', tier_tts: 'T4', enabled: true },
  { code: 'zu', name: 'isiZulu', tier_text: 'T2', tier_stt: 'T1', tier_tts: 'T4', enabled: false },
  { code: 'am', name: 'Amharic', tier_text: 'T2', tier_stt: 'T1', tier_tts: 'T4', enabled: false },
  { code: 'yo', name: 'Yoruba', tier_text: 'T3', tier_stt: 'T3', tier_tts: 'T4', enabled: false },
  { code: 'ha', name: 'Hausa', tier_text: 'T3', tier_stt: 'T3', tier_tts: 'T4', enabled: false },
  { code: 'nr', name: 'isiNdebele', tier_text: 'T4', tier_stt: 'T4', tier_tts: 'T4', enabled: false },
];

/** Exact code, then its base language, then any regional variant; an unknown language is unsupported (T4), never undefined. */
export const langByCode = (code: string): Language => {
  const base = code.split('-')[0]!;
  return languages.find((l) => l.code === code) ??
    languages.find((l) => l.code === base) ??
    languages.find((l) => l.code.startsWith(`${base}-`)) ??
    { code, name: code, tier_text: 'T4', tier_stt: 'T4', tier_tts: 'T4', enabled: false };
};

const tierRank = { T1: 1, T2: 2, T3: 3, T4: 4 } as const;
export const worstTier = (...t: Language['tier_text'][]) =>
  t.reduce((a, b) => (tierRank[b] > tierRank[a] ? b : a));
export const tierEffectiveText = (l: Language) => l.tier_text;
export const tierEffectiveVoice = (l: Language) => worstTier(l.tier_text, l.tier_stt, l.tier_tts);

export const customers: Customer[] = [
  {
    id: 'cus_amina', organizationId: 'org_nyota', name: 'Amina Okoye', initials: 'AO', segment: 'Premium', vip: true,
    tenureMonths: 38, language: 'en-NG', dialect: 'Lagos', city: 'Lagos', country: 'Nigeria',
    maskedPhone: '+234 ••• ••• 1847', maskedEmail: 'a••••@m••l.com', maskedId: 'NIN •••• 4410', ltvBand: 'High',
    consent: { marketing: false, whatsapp: true, recording: true, updatedAt: ago(hr(24 * 40)) },
    tags: ['wallet', 'card-holder'], verification: { state: 'verified', method: 'OTP to +234 ••• ••• 1847', at: ago(min(6)), expiresAt: ahead(min(24)) },
    matchConfidence: 0.99, matchBasis: 'Chat cookie + verified OTP', riskFlags: [],
  },
  {
    id: 'cus_wanjiru', organizationId: 'org_baobab', name: 'Wanjiru Kamau', initials: 'WK', segment: 'Standard', vip: false,
    tenureMonths: 14, language: 'sw', dialect: 'Kenyan', city: 'Nairobi', country: 'Kenya',
    maskedPhone: '+254 ••• ••• 302', maskedEmail: 'w••••@g••l.com', maskedId: 'ID •••• 7781', ltvBand: 'Medium',
    consent: { marketing: true, whatsapp: true, recording: true, updatedAt: ago(hr(24 * 90)) },
    tags: ['repeat-buyer'], verification: { state: 'partial', method: 'WhatsApp number match', missing: 'Order PIN not confirmed' },
    matchConfidence: 0.94, matchBasis: 'WhatsApp number', riskFlags: [],
  },
  {
    id: 'cus_kwame', organizationId: 'org_mlima', name: 'Kwame Mensah', initials: 'KM', segment: 'Standard', vip: false,
    tenureMonths: 52, language: 'en-GH', city: 'Johannesburg', country: 'South Africa',
    maskedPhone: '+27 ••• ••• 559', maskedEmail: 'k.m••••@o••k.com', maskedId: 'Policy •••• 0921', ltvBand: 'Medium',
    consent: { marketing: false, whatsapp: false, recording: true, updatedAt: ago(hr(24 * 200)) },
    tags: ['motor-policy'], verification: { state: 'unverified' },
    matchConfidence: 0.81, matchBasis: 'Email address (probable match — verify)', riskFlags: [],
  },
  {
    id: 'cus_fatima', organizationId: 'org_nyota', name: 'Fatima El-Sayed', initials: 'FE', segment: 'Standard', vip: false,
    tenureMonths: 7, language: 'ar', city: 'Nairobi', country: 'Kenya',
    maskedPhone: '+254 ••• ••• 118', maskedEmail: 'f••••@y••o.com', maskedId: 'ID •••• 2290', ltvBand: 'Low',
    consent: { marketing: false, whatsapp: true, recording: true, updatedAt: ago(hr(24 * 12)) },
    tags: ['new-customer'], verification: { state: 'verified', method: 'OTP to +254 ••• ••• 118', at: ago(min(12)), expiresAt: ahead(min(18)) },
    matchConfidence: 0.98, matchBasis: 'Chat cookie + verified OTP', riskFlags: [],
  },
  {
    id: 'cus_thabo', organizationId: 'org_mlima', name: 'Thabo Nkosi', initials: 'TN', segment: 'VIP', vip: true,
    tenureMonths: 96, language: 'en-ZA', city: 'Durban', country: 'South Africa',
    maskedPhone: '+27 ••• ••• 204', maskedEmail: 't.n••••@w••b.co.za', maskedId: 'Policy •••• 3318', ltvBand: 'High',
    consent: { marketing: true, whatsapp: true, recording: true, updatedAt: ago(hr(24 * 30)) },
    tags: ['home-policy', 'claim-open'], verification: { state: 'verified', method: 'KBA (2/2)', at: ago(hr(26)) },
    matchConfidence: 1, matchBasis: 'Policy number', riskFlags: ['Complaint history'],
  },
  {
    id: 'cus_joao', organizationId: 'org_baobab', name: 'João Mabunda', initials: 'JM', segment: 'SME', vip: false,
    tenureMonths: 22, language: 'pt', city: 'Mombasa', country: 'Kenya',
    maskedPhone: '+254 ••• ••• 640', maskedEmail: 'j••••@m••o.co.ke', maskedId: 'KRA •••• 5521', ltvBand: 'High',
    consent: { marketing: true, whatsapp: true, recording: true, updatedAt: ago(hr(24 * 5)) },
    tags: ['bulk-orders'], verification: { state: 'unverified' },
    matchConfidence: 0.97, matchBasis: 'WhatsApp number', riskFlags: [],
  },
  {
    id: 'cus_aisha', organizationId: 'org_nyota', name: 'Aisha Mohamed', initials: 'AM', segment: 'Standard', vip: false,
    tenureMonths: 3, language: 'sw', city: 'Mombasa', country: 'Kenya',
    maskedPhone: '+254 ••• ••• 977', maskedEmail: 'a.m••••@g••l.com', maskedId: 'ID •••• 1093', ltvBand: 'Low',
    consent: { marketing: false, whatsapp: true, recording: true, updatedAt: ago(hr(24 * 2)) },
    tags: [], verification: { state: 'unverified' },
    matchConfidence: 0.9, matchBasis: 'Chat cookie', riskFlags: [],
  },
];

export const customerById = (id: string) => customers.find((c) => c.id === id)!;

/* ------------------------------------------------------------------ handover */

export const aminaHandover: HandoverPackage = {
  version: 'hcp/1.3',
  generatedAt: ago(sec(40)),
  promptVersion: 'handover-summary@14',
  hash: 'sha256:9f2c…e81a',
  completeness: 1,
  reasonCode: 'tier3_tool_without_grant',
  reasonText: 'Customer wants a refund for a debit she says she did not make. The refund tool is Tier 3 and needs a person to decide.',
  preEmptive: false,
  summary: {
    wants: 'Refund of a ₦12,500 wallet debit she does not recognise',
    established: [
      { fact: 'Identity verified by OTP', provenance: `OTP to +234 ••• ••• 1847 at ${hhmm(ago(min(4)))}` },
      { fact: 'Debit ₦12,500 to “QuickMart POS 22”, 3 Dec 18:42', provenance: 'transactions.lookup' },
      { fact: 'Card was in her possession at the time', provenance: 'Customer statement' },
    ],
    attempted: ['Transaction lookup (read-only)', 'Offered 2 articles on disputed transactions', 'Card freeze offered'],
    failed: ['Refund: blocked — Tier 3 tool, no autonomous grant'],
    outstanding: ['Decide refund or provisional credit', 'Open dispute with the merchant acquirer'],
  },
  intents: [
    { name: 'dispute_transaction', confidence: 0.93, primary: true },
    { name: 'card_security', confidence: 0.41 },
  ],
  sentiment: [0.1, -0.05, -0.2, -0.35, -0.45, -0.52],
  sentimentInflections: [{ index: 3, note: 'Told the refund needs a person' }],
  auth: { level: 'verified', method: 'OTP to +234 ••• ••• 1847', at: ago(min(6)), expiresAt: ahead(min(24)), stepUpNeeded: 'None for provisional credit ≤ ₦50,000' },
  tools: [
    { id: 'tc1', tool: 'customer.verify_otp', tier: 1, params: { destination: '+234 ••• ••• 1847' }, result: 'Verified', latencyMs: 420, success: true, sideEffect: false, at: ago(min(6)) },
    { id: 'tc2', tool: 'transactions.lookup', tier: 1, params: { range: 'last 7 days', amount: '12500' }, result: '1 match: TXN-88213, QuickMart POS 22, 3 Dec 18:42', latencyMs: 610, success: true, sideEffect: false, at: ago(min(5)) },
    { id: 'tc3', tool: 'card.freeze', tier: 2, params: { card: '•••• 4417' }, result: 'Card frozen — customer accepted', latencyMs: 380, success: true, sideEffect: true, at: ago(min(3)) },
    { id: 'tc4', tool: 'payments.refund', tier: 3, params: { txn: 'TXN-88213', amount: '12500' }, result: 'Not executed', latencyMs: 0, success: false, sideEffect: false, blockedReason: 'Tier 3 — needs human decision', at: ago(min(1)) },
  ],
  knowledgeOffered: [
    { title: 'Disputing a wallet transaction', version: 7, alreadyTried: true },
    { title: 'Freezing and unfreezing your card', version: 4, alreadyTried: false },
  ],
  nextAction: {
    text: 'Offer a provisional credit of ₦12,500 and open a merchant dispute',
    basis: 'Policy DSP-4: verified premium customer, amount under ₦50,000, card frozen',
    confidence: 0.82,
  },
  compliance: ['AI disclosure delivered', 'Card frozen (side effect)'],
  language: { detected: 'en-NG', dialect: 'Lagos', tier: 'T1', modality: 'text', translation: false },
  priorEscalations: [{ at: ago(hr(24 * 41)), reason: 'Explicit request', outcome: 'Resolved — PIN reset', sameIntent: false }],
  slice: [
    { label: 'Disputed txn', value: 'TXN-88213 · ₦12,500 · QuickMart POS 22' },
    { label: 'Wallet balance', value: `₦84,210.40 · as of ${hhmm(ago(min(3)))}` },
    { label: 'Card', value: `•••• 4417 · FROZEN by AI ${hhmm(ago(min(1)))}`, warn: true },
  ],
};

export const fatimaHandover: HandoverPackage = {
  ...aminaHandover,
  generatedAt: ago(min(4)),
  reasonCode: 'explicit_request',
  reasonText: 'Customer asked for a person after the AI could not find her pending transfer.',
  preEmptive: true,
  summary: {
    wants: 'Find a KES 4,000 transfer to her sister that has not arrived',
    established: [
      { fact: 'Identity verified by OTP', provenance: 'OTP at 13:52' },
      { fact: 'Transfer TRF-55102 is “processing” for 2 h 10 min', provenance: 'transfers.status' },
    ],
    attempted: ['Transfer status lookup', 'Offered article on transfer delays'],
    failed: ['Could not give an arrival time — status provider returned no estimate'],
    outstanding: ['Chase the partner bank', 'Give her a time we will call back'],
  },
  intents: [{ name: 'transfer_status', confidence: 0.96, primary: true }],
  sentiment: [0.0, -0.1, -0.15, -0.3],
  sentimentInflections: undefined,
  auth: { level: 'verified', method: 'OTP to +254 ••• ••• 118', at: ago(min(12)), expiresAt: ahead(min(18)) },
  tools: [
    { id: 'tf1', tool: 'transfers.status', tier: 1, params: { ref: 'TRF-55102' }, result: 'processing · partner: KCB rail · no ETA', latencyMs: 890, success: true, sideEffect: false, at: ago(min(8)) },
  ],
  knowledgeOffered: [{ title: 'Why is my transfer taking longer?', version: 3, alreadyTried: true }],
  nextAction: { text: 'Raise a partner-rail trace and give a 4-hour callback commitment', basis: 'Runbook TRF-2', confidence: 0.74 },
  compliance: ['AI disclosure delivered'],
  language: { detected: 'ar', tier: 'T1', modality: 'text', translation: false },
  priorEscalations: [],
  slice: [
    { label: 'Transfer', value: 'TRF-55102 · KES 4,000 · processing 2 h 10 m', warn: true },
    { label: 'Recipient', value: 'Mariam E. · +254 ••• ••• 731' },
  ],
};

/* ------------------------------------------------------------- conversations */

export const conversations: Conversation[] = [
  {
    id: 'cnv_amina', workItemId: 'wi_1041', channel: 'web_chat', customerId: 'cus_amina', organizationId: 'org_nyota',
    queue: 'Nyota · Disputes', state: 'offered', priority: 82, language: 'en-NG', offeredAt: ago(sec(4)), offerTimeoutMs: sec(30),
    unread: 1, sentiment: aminaHandover.sentiment, compliance: ['AI disclosed', 'Card frozen'], tags: ['dispute'],
    concurrencyCost: 0.25, aiHandled: true, waitingSince: ago(sec(44)), handover: aminaHandover,
    sla: { kind: 'first_response', policy: 'Premium chat · 2 min', startedAt: ago(sec(44)), targetMs: min(2) },
    messages: [
      { id: 'm1', role: 'system', kind: 'disclosure', text: 'You’re chatting with Nyota’s AI assistant. A person can join at any time — just ask.', at: ago(min(8)) },
      { id: 'm2', role: 'customer', text: 'Hi, there is a debit of 12,500 on my wallet I did not make', at: ago(min(7) + sec(40)) },
      { id: 'm3', role: 'ai_agent', author: 'Nyota AI', text: 'I’m sorry to hear that. To look at your account I need to verify it’s you — I’ve sent a 6-digit code to +234 ••• ••• 1847.', at: ago(min(7) + sec(30)), confidence: 0.97, model: 'gw-llm/balanced', promptVersion: 'nyota-support@22' },
      { id: 'm4', role: 'customer', text: '482913', at: ago(min(6) + sec(10)) },
      { id: 'm5', role: 'ai_agent', author: 'Nyota AI', text: 'Thanks, you’re verified. I can see a debit of ₦12,500 to “QuickMart POS 22” on 3 Dec at 18:42. Was your card with you at the time?', at: ago(min(5) + sec(50)), confidence: 0.94, model: 'gw-llm/balanced', promptVersion: 'nyota-support@22' },
      { id: 'm6', role: 'customer', text: 'Yes it was in my bag the whole time. I was at home', at: ago(min(5) + sec(10)) },
      { id: 'm7', role: 'ai_agent', author: 'Nyota AI', text: 'Understood. I’d recommend freezing the card ending 4417 now so nothing else goes through. Shall I do that?', at: ago(min(4) + sec(40)), confidence: 0.91, citations: [{ articleId: 'kb_freeze', title: 'Freezing and unfreezing your card', anchor: '§1', version: 4 }], model: 'gw-llm/balanced', promptVersion: 'nyota-support@22' },
      { id: 'm8', role: 'customer', text: 'yes freeze it', at: ago(min(4) + sec(5)) },
      { id: 'm9', role: 'ai_agent', author: 'Nyota AI', text: 'Done — card •••• 4417 is frozen. You can unfreeze it any time in the app.', at: ago(min(3) + sec(50)), confidence: 0.98, model: 'gw-llm/balanced', promptVersion: 'nyota-support@22' },
      { id: 'm10', role: 'customer', text: 'ok but I want my money back. who will refund me??', at: ago(min(1) + sec(30)) },
      { id: 'm11', role: 'ai_agent', author: 'Nyota AI', kind: 'transition', text: 'I’m bringing in a colleague who can decide on the refund. They can see everything we’ve discussed, so you won’t need to repeat anything.', at: ago(sec(50)), confidence: 0.58, model: 'gw-llm/balanced', promptVersion: 'nyota-support@22' },
      { id: 'm12', role: 'system', kind: 'handover_marker', text: 'Handover · Tier 3 tool needs a person (refund)', at: ago(sec(46)) },
      { id: 'm13', role: 'customer', text: 'please hurry', at: ago(sec(20)) },
    ],
  },
  {
    id: 'cnv_wanjiru', workItemId: 'wi_1032', channel: 'whatsapp', customerId: 'cus_wanjiru', organizationId: 'org_baobab',
    queue: 'Baobab · Orders', state: 'active', priority: 55, language: 'sw', unread: 2, waitingSince: ago(sec(95)),
    sentiment: [0.2, 0.05, -0.1, -0.15], compliance: [], tags: ['delivery'], concurrencyCost: 0.25, aiHandled: true,
    whatsappWindowClosesAt: ahead(hr(21)),
    sla: { kind: 'next_response', policy: 'Standard messaging · 5 min', startedAt: ago(sec(95)), targetMs: min(5) },
    messages: [
      { id: 'w1', role: 'system', kind: 'disclosure', text: 'Unazungumza na msaidizi wa AI wa Baobab. Mtu anaweza kujiunga wakati wowote.', at: ago(min(22)) },
      { id: 'w2', role: 'customer', text: 'Habari, oda yangu BB-20931 ilikuwa ifike jana lakini sijaipata', at: ago(min(21)) },
      { id: 'w3', role: 'ai_agent', author: 'Baobab AI', text: 'Pole sana kwa usumbufu. Oda BB-20931 iko na msafirishaji tangu jana saa 10 jioni. Ningependa kukuunganisha na mwenzangu ili afuatilie.', at: ago(min(20) + sec(30)), confidence: 0.71, model: 'gw-llm/balanced', promptVersion: 'baobab-orders@9' },
      { id: 'w4', role: 'system', kind: 'handover_marker', text: 'Handover · Courier chase needs a person', at: ago(min(20)) },
      { id: 'w5', role: 'human_agent', author: 'Thandi D.', text: 'Habari Wanjiru, mimi ni Thandi. Ninawasiliana na msafirishaji sasa hivi.', at: ago(min(12)), status: 'read' },
      { id: 'w6', role: 'customer', text: 'Sawa asante', at: ago(min(11)) },
      { id: 'w7', role: 'customer', text: 'Je, itafika leo?', at: ago(sec(95)) },
      { id: 'w8', role: 'customer', text: 'Nahitaji kwa ajili ya sherehe kesho', at: ago(sec(80)) },
    ],
  },
  {
    id: 'cnv_kwame', workItemId: 'wi_1029', channel: 'email', customerId: 'cus_kwame', organizationId: 'org_mlima',
    queue: 'Mlima · Policy service', state: 'active', priority: 40, language: 'en-GH', unread: 0,
    subject: 'Change of address on my motor policy', sentiment: [0, 0.05], compliance: ['Draft for approval'], tags: ['policy-change'],
    concurrencyCost: 0.15, aiHandled: true, ticketId: 'tkt_4471',
    sla: { kind: 'first_response', policy: 'Email · 8 business hours', startedAt: ago(hr(5)), targetMs: hr(8) },
    messages: [
      { id: 'k1', role: 'customer', author: 'Kwame Mensah', text: 'Good morning,\n\nI have moved house and would like to update the address on my motor policy ending 0921. The new address is in Randburg. Does this change my premium?\n\nRegards,\nKwame', at: ago(hr(5)), attachments: [{ name: 'proof-of-address.pdf', size: '212 KB' }] },
    ],
    aiDraft: {
      createdAt: ago(hr(4) + min(50)),
      text: 'Dear Kwame,\n\nThank you for letting us know about your move. We can update the address on your motor policy ending 0921 once we have confirmed your identity — please reply with your date of birth and the vehicle registration on the policy.\n\nA change of address can change your premium, because risk is rated by where the vehicle is kept overnight. Once the address is updated we will send you the new premium before it takes effect, and you can decide whether to proceed.\n\nKind regards,\nMlima Insurance',
      citations: [
        { articleId: 'kb_address', title: 'Changing the address on a policy', anchor: '§2', version: 5 },
        { articleId: 'kb_premium', title: 'What affects your motor premium', anchor: '§3', version: 11 },
      ],
    },
  },
  {
    id: 'cnv_fatima', workItemId: 'wi_1038', channel: 'web_chat', customerId: 'cus_fatima', organizationId: 'org_nyota',
    queue: 'Nyota · Transfers', state: 'active', priority: 60, language: 'ar', unread: 0, handover: fatimaHandover,
    sentiment: fatimaHandover.sentiment, compliance: ['AI disclosed'], tags: ['transfer'], concurrencyCost: 0.25, aiHandled: true,
    sla: { kind: 'next_response', policy: 'Standard chat · 3 min', startedAt: ago(sec(30)), targetMs: min(3) },
    messages: [
      { id: 'f1', role: 'system', kind: 'disclosure', text: 'أنت تتحدث مع المساعد الآلي لـ Nyota. يمكن لموظف الانضمام في أي وقت.', at: ago(min(14)) },
      { id: 'f2', role: 'customer', text: 'أرسلت 4000 شلن لأختي ولم تصل بعد', at: ago(min(13)) },
      { id: 'f3', role: 'ai_agent', author: 'Nyota AI', text: 'التحويل TRF-55102 قيد المعالجة منذ ساعتين. لا يوجد وقت وصول متوقع من البنك الشريك حتى الآن.', at: ago(min(8)), confidence: 0.66, model: 'gw-llm/balanced', promptVersion: 'nyota-support@22' },
      { id: 'f4', role: 'customer', text: 'أريد التحدث مع شخص من فضلك', at: ago(min(5)) },
      { id: 'f5', role: 'system', kind: 'handover_marker', text: 'Handover · Explicit customer request', at: ago(min(4) + sec(50)) },
      { id: 'f6', role: 'human_agent', author: 'Thandi D.', text: 'Hello Fatima, I’m Thandi. I can see transfer TRF-55102 — I’m raising a trace with the partner bank now.', at: ago(min(3)), status: 'read' },
      { id: 'f7', role: 'customer', text: 'شكرا. كم من الوقت؟', at: ago(sec(30)) },
    ],
  },
  {
    id: 'cnv_joao', workItemId: 'wi_1019', channel: 'whatsapp', customerId: 'cus_joao', organizationId: 'org_baobab',
    queue: 'Baobab · Orders', state: 'active', priority: 30, language: 'pt', unread: 0,
    sentiment: [0.3, 0.4], compliance: [], tags: ['bulk-order'], concurrencyCost: 0.25, aiHandled: false,
    whatsappWindowClosesAt: ago(min(35)),
    messages: [
      { id: 'j1', role: 'customer', text: 'Bom dia, preciso de uma fatura para a encomenda BB-20517', at: ago(hr(25)) },
      { id: 'j2', role: 'human_agent', author: 'Thandi D.', text: 'Bom dia João! Vou pedir a fatura ao departamento financeiro e envio-lha aqui.', at: ago(hr(24) + min(25)), status: 'read' },
    ],
  },
  {
    id: 'cnv_thabo', workItemId: 'wi_1007', channel: 'email', customerId: 'cus_thabo', organizationId: 'org_mlima',
    queue: 'Mlima · Claims', state: 'parked', priority: 70, language: 'en-ZA', unread: 0,
    subject: 'Re: Claim CLM-77120 — geyser burst', sentiment: [-0.2, -0.1], compliance: ['Complaint history'], tags: ['claim'],
    concurrencyCost: 0.15, aiHandled: false, parkedUntil: ahead(hr(2)), parkReason: 'Awaiting assessor report', ticketId: 'tkt_4462',
    messages: [
      { id: 't1', role: 'customer', author: 'Thabo Nkosi', text: 'Any update on the assessor? It has been four days.', at: ago(hr(20)) },
      { id: 't2', role: 'human_agent', author: 'Thandi D.', text: 'Hi Thabo, I have chased the assessor and will update you by 16:00 today.', at: ago(hr(3)), status: 'delivered' },
    ],
  },
];

/* --------------------------------------------------------------------- tickets */

const fr = (startedAgo: number, target: number, extra: Partial<Ticket['clocks'][number]> = {}) => ({
  kind: 'first_response' as const, policy: 'First response', startedAt: ago(startedAgo), targetMs: target, ...extra,
});
const res = (startedAgo: number, target: number, extra: Partial<Ticket['clocks'][number]> = {}) => ({
  kind: 'resolution' as const, policy: 'Resolution', startedAt: ago(startedAgo), targetMs: target, ...extra,
});
const nr = (startedAgo: number, target: number, extra: Partial<Ticket['clocks'][number]> = {}) => ({
  kind: 'next_response' as const, policy: 'Next response', startedAt: ago(startedAgo), targetMs: target, ...extra,
});

export const tickets: Ticket[] = [
  {
    id: 'tkt_4471', number: 4471, subject: 'Change of address on motor policy', status: 'in_progress', priority: 'normal',
    customerId: 'cus_kwame', organizationId: 'org_mlima', assignee: 'Thandi Dlamini', queue: 'Mlima · Policy service', channel: 'email',
    createdAt: ago(hr(5)), updatedAt: ago(hr(4) + min(50)), tags: ['policy-change'], category: 'Policy › Amendment', conversationId: 'cnv_kwame',
    clocks: [fr(hr(5), hr(8)), res(hr(5), hr(24 * 3))],
    events: [
      { id: 'e1', at: ago(hr(5)), author: 'System', kind: 'system', text: 'Created from email · classified “Policy › Amendment” (0.92)' },
      { id: 'e2', at: ago(hr(4) + min(50)), author: 'Mlima AI', kind: 'internal', text: 'AI drafted a reply — awaiting human approval.' },
    ],
  },
  {
    id: 'tkt_4462', number: 4462, subject: 'Claim CLM-77120 — geyser burst, assessor delay', status: 'pending_third_party', priority: 'high',
    customerId: 'cus_thabo', organizationId: 'org_mlima', assignee: 'Thandi Dlamini', queue: 'Mlima · Claims', channel: 'email',
    createdAt: ago(hr(24 * 4)), updatedAt: ago(hr(3)), tags: ['claim', 'vip'], category: 'Claims › Home', conversationId: 'cnv_thabo', externalRef: 'ASR-2291',
    clocks: [fr(hr(24 * 4), hr(4), { stoppedAt: ago(hr(24 * 4) - hr(1)) }), res(hr(24 * 4), hr(24 * 5), { pausedAt: ago(hr(3)), pauseReason: 'Pending third party' })],
    events: [
      { id: 'e1', at: ago(hr(24 * 4)), author: 'System', kind: 'system', text: 'Created from email' },
      { id: 'e2', at: ago(hr(24 * 4) - hr(1)), author: 'Sipho Mahlangu', kind: 'public', text: 'We have logged your claim and appointed an assessor.' },
      { id: 'e3', at: ago(hr(3)), author: 'Thandi Dlamini', kind: 'status', text: 'Status → Pending Third Party (assessor report ASR-2291)' },
    ],
  },
  {
    id: 'tkt_4475', number: 4475, subject: 'Courier delay — order BB-20931', status: 'in_progress', priority: 'high',
    customerId: 'cus_wanjiru', organizationId: 'org_baobab', assignee: 'Thandi Dlamini', queue: 'Baobab · Orders', channel: 'whatsapp',
    createdAt: ago(min(20)), updatedAt: ago(min(12)), tags: ['delivery'], category: 'Orders › Delivery', conversationId: 'cnv_wanjiru',
    clocks: [fr(min(20), min(15), { stoppedAt: ago(min(12)) }), res(min(20), hr(24))],
    events: [{ id: 'e1', at: ago(min(20)), author: 'Baobab AI', kind: 'system', text: 'Created on handover · courier chase' }],
  },
  {
    id: 'tkt_4458', number: 4458, subject: 'Invoice request for order BB-20517', status: 'pending_internal', priority: 'low',
    customerId: 'cus_joao', organizationId: 'org_baobab', assignee: 'Thandi Dlamini', queue: 'Baobab · Orders', channel: 'whatsapp',
    createdAt: ago(hr(25)), updatedAt: ago(hr(24)), tags: ['invoice'], category: 'Billing › Invoice',
    clocks: [fr(hr(25), hr(4), { stoppedAt: ago(hr(24) + min(25)) }), res(hr(25), hr(48), { pausedAt: ago(hr(24)), pauseReason: 'Pending internal (Finance)' })],
    events: [{ id: 'e1', at: ago(hr(24)), author: 'Thandi Dlamini', kind: 'internal', text: 'Asked Finance for a VAT invoice.' }],
  },
  {
    id: 'tkt_4469', number: 4469, subject: 'Card declined at merchant despite balance', status: 'open', priority: 'urgent',
    customerId: 'cus_aisha', organizationId: 'org_nyota', queue: 'Nyota · Cards', channel: 'web_chat',
    createdAt: ago(min(52)), updatedAt: ago(min(52)), tags: ['card'], category: 'Cards › Declines',
    clocks: [fr(min(52), hr(1)), res(min(52), hr(8))],
    events: [{ id: 'e1', at: ago(min(52)), author: 'Nyota AI', kind: 'system', text: 'Created by AI after guardrail: repeated decline pattern' }],
  },
  {
    id: 'tkt_4466', number: 4466, subject: 'Refund not received for returned sofa', status: 'escalated', priority: 'high',
    customerId: 'cus_joao', organizationId: 'org_baobab', assignee: 'Grace Achieng', queue: 'Baobab · Returns', channel: 'email',
    createdAt: ago(hr(30)), updatedAt: ago(hr(2)), tags: ['refund', 'escalated'], category: 'Returns › Refund',
    clocks: [fr(hr(30), hr(8), { stoppedAt: ago(hr(26)) }), res(hr(30), hr(32))],
    events: [{ id: 'e1', at: ago(hr(2)), author: 'Grace Achieng', kind: 'status', text: 'Escalated to team leader' }],
  },
  {
    id: 'tkt_4460', number: 4460, subject: 'Policy documents not received', status: 'resolved', priority: 'normal',
    customerId: 'cus_kwame', organizationId: 'org_mlima', assignee: 'Sipho Mahlangu', queue: 'Mlima · Policy service', channel: 'email',
    createdAt: ago(hr(50)), updatedAt: ago(hr(6)), tags: ['documents'], category: 'Policy › Documents',
    clocks: [fr(hr(50), hr(8), { stoppedAt: ago(hr(47)) }), res(hr(50), hr(72), { stoppedAt: ago(hr(6)) })],
    events: [],
  },
  {
    id: 'tkt_4472', number: 4472, subject: 'Unrecognised debit ₦3,200', status: 'new', priority: 'high',
    customerId: 'cus_amina', organizationId: 'org_nyota', queue: 'Nyota · Disputes', channel: 'email',
    createdAt: ago(min(9)), updatedAt: ago(min(9)), tags: ['dispute'], category: 'Disputes › Card',
    clocks: [fr(min(9), min(30)), res(min(9), hr(24))],
    events: [],
  },
  {
    id: 'tkt_4455', number: 4455, subject: 'Delivery address change before dispatch', status: 'closed', priority: 'normal',
    customerId: 'cus_wanjiru', organizationId: 'org_baobab', assignee: 'Brian Otieno', queue: 'Baobab · Orders', channel: 'web_chat',
    createdAt: ago(hr(72)), updatedAt: ago(hr(40)), tags: [], category: 'Orders › Amendment',
    clocks: [fr(hr(72), hr(1), { stoppedAt: ago(hr(71.9)) }), res(hr(72), hr(24), { stoppedAt: ago(hr(60)) })],
    events: [],
  },
  {
    id: 'tkt_4468', number: 4468, subject: 'Premium increase query', status: 'pending_customer', priority: 'normal',
    customerId: 'cus_thabo', organizationId: 'org_mlima', assignee: 'Thandi Dlamini', queue: 'Mlima · Policy service', channel: 'email',
    createdAt: ago(hr(9)), updatedAt: ago(hr(7)), tags: ['premium'], category: 'Policy › Premium',
    clocks: [fr(hr(9), hr(8), { stoppedAt: ago(hr(7)) }), nr(hr(7), hr(8), { pausedAt: ago(hr(7)), pauseReason: 'Pending customer' }), res(hr(9), hr(72), { pausedAt: ago(hr(7)), pauseReason: 'Pending customer' })],
    events: [],
  },
];

export const ticketById = (id: string) => tickets.find((t) => t.id === id);

/* ---------------------------------------------------------------------- agents */

const A = (
  id: string, name: string, team: string, state: Agent['state'], sinceMin: number, occ: number,
  extra: Partial<Agent> = {},
): Agent => ({
  id, name, initials: name.split(' ').map((p) => p[0]).join(''), team, role: 'agent', state, stateSince: ago(min(sinceMin)),
  occupancy: occ, skills: ['chat', 'email'], languages: ['en'], handledToday: Math.round(occ * 40), ahtSec: 300 + Math.round(occ * 140),
  csat: 4.2 + (occ % 0.1), active: [], capacityUsed: state === 'on_interaction' ? 0.5 : 0, rttMs: 80, degradation: 0, adherence: 0.94,
  ...extra,
});

export const me: Agent = A('agt_thandi', 'Thandi Dlamini', 'Fintech & Retail · Team A', 'on_interaction', 38, 0.76, {
  skills: ['disputes', 'orders', 'claims', 'chat', 'email', 'whatsapp'], languages: ['en', 'sw', 'zu', 'pt'],
  handledToday: 23, ahtSec: 312, csat: 4.6, capacityUsed: 0.65, rttMs: 74,
});

export const agents: Agent[] = [
  { ...me, active: [
    { conversationId: 'cnv_wanjiru', channel: 'whatsapp', customer: 'Wanjiru K.', sentiment: -0.15 },
    { conversationId: 'cnv_fatima', channel: 'web_chat', customer: 'Fatima E.', sentiment: -0.3 },
    { conversationId: 'cnv_kwame', channel: 'email', customer: 'Kwame M.', sentiment: 0.05 },
  ] },
  A('agt_brian', 'Brian Otieno', 'Fintech & Retail · Team A', 'on_interaction', 12, 0.81, { languages: ['en', 'sw'], active: [
    { conversationId: 'x1', channel: 'web_chat', customer: 'Peter N.', sentiment: 0.2 },
    { conversationId: 'x2', channel: 'whatsapp', customer: 'Mercy W.', sentiment: -0.1 },
  ], capacityUsed: 0.5 }),
  A('agt_nkechi', 'Nkechi Eze', 'Fintech & Retail · Team A', 'on_interaction', 25, 0.88, { languages: ['en', 'sw'], active: [
    { conversationId: 'x3', channel: 'email', customer: 'João M.', sentiment: -0.55 },
    { conversationId: 'x4', channel: 'web_chat', customer: 'Lucy A.', sentiment: -0.62 },
    { conversationId: 'x5', channel: 'web_chat', customer: 'Omar H.', sentiment: 0.1 },
  ], capacityUsed: 0.75, rttMs: 210, degradation: 1, role: 'team_leader' }),
  A('agt_sipho', 'Sipho Mahlangu', 'Insurance · Team B', 'available', 2, 0.72, { languages: ['en', 'zu', 'af'] }),
  A('agt_zainab', 'Zainab Bello', 'Fintech & Retail · Team A', 'wrap_up', 1, 0.79, { languages: ['en', 'ha', 'fr'] }),
  A('agt_kofi', 'Kofi Asante', 'Insurance · Team B', 'break', 9, 0.7, { stateReason: 'Short break', languages: ['en', 'fr'] }),
  A('agt_lindiwe', 'Lindiwe Zulu', 'Insurance · Team B', 'on_interaction', 6, 0.77, { languages: ['en', 'zu'], active: [
    { conversationId: 'x6', channel: 'email', customer: 'Naledi M.', sentiment: 0 },
  ], capacityUsed: 0.15 }),
  A('agt_daniel', 'Daniel Mwangi', 'Fintech & Retail · Team A', 'available', 4, 0.68, { languages: ['en', 'sw'] }),
  A('agt_fatou', 'Fatou Diop', 'Fintech & Retail · Team A', 'on_interaction', 18, 0.86, { languages: ['fr', 'en', 'ar'], active: [
    { conversationId: 'x7', channel: 'web_chat', customer: 'Samir B.', sentiment: -0.2 },
    { conversationId: 'x8', channel: 'whatsapp', customer: 'Awa N.', sentiment: 0.3 },
  ], capacityUsed: 0.5 }),
  A('agt_ngozi', 'Ngozi Eze', 'Fintech & Retail · Team A', 'lunch', 21, 0.74, { stateReason: 'Lunch', languages: ['en', 'yo', 'ig'] }),
  A('agt_tendai', 'Tendai Moyo', 'Insurance · Team B', 'training', 40, 0.0, { stateReason: 'Product training', languages: ['en', 'sn'] }),
  A('agt_amara', 'Amara Nwosu', 'Insurance · Team B', 'on_interaction', 3, 0.8, { languages: ['en'], rttMs: 460, degradation: 2, active: [
    { conversationId: 'x9', channel: 'web_chat', customer: 'Ruth K.', sentiment: -0.05 },
  ], capacityUsed: 0.25 }),
  A('agt_musa', 'Musa Kiprop', 'Fintech & Retail · Team A', 'offline', 120, 0, { languages: ['en', 'sw'] }),
  A('agt_nomsa', 'Nomsa Khumalo', 'Insurance · Team B', 'meeting', 14, 0.75, { stateReason: 'Team huddle', languages: ['en', 'zu', 'xh'] }),
];

/* ---------------------------------------------------------------------- queues */

export const queues: Queue[] = [
  { id: 'q_disputes', name: 'Nyota · Disputes', channel: 'mixed', organizationId: 'org_nyota', waiting: 3, longestWaitSec: 74, slaPct: 0.82, slaTarget: 0.8, slaThresholdSec: 60, agentsAvailable: 1, agentsStaffed: 5, handled: 61, abandoned: 2, aiContainment: 0.38, skills: ['disputes'], languages: ['en'], overflowTo: 'Nyota · General', hours: 'Mon–Sun 07:00–22:00 WAT' },
  { id: 'q_transfers', name: 'Nyota · Transfers', channel: 'web_chat', organizationId: 'org_nyota', waiting: 1, longestWaitSec: 22, slaPct: 0.91, slaTarget: 0.8, slaThresholdSec: 60, agentsAvailable: 2, agentsStaffed: 4, handled: 88, abandoned: 1, aiContainment: 0.57, skills: ['transfers'], languages: ['en', 'ar', 'fr'], hours: '24/7' },
  { id: 'q_cards', name: 'Nyota · Cards', channel: 'mixed', organizationId: 'org_nyota', waiting: 5, longestWaitSec: 168, slaPct: 0.64, slaTarget: 0.8, slaThresholdSec: 60, agentsAvailable: 0, agentsStaffed: 3, handled: 47, abandoned: 6, aiContainment: 0.44, skills: ['cards'], languages: ['en', 'sw'], overflowTo: 'Nyota · General', hours: '24/7' },
  { id: 'q_orders', name: 'Baobab · Orders', channel: 'whatsapp', organizationId: 'org_baobab', waiting: 2, longestWaitSec: 41, slaPct: 0.86, slaTarget: 0.8, slaThresholdSec: 120, agentsAvailable: 1, agentsStaffed: 4, handled: 102, abandoned: 3, aiContainment: 0.61, skills: ['orders'], languages: ['en', 'sw'], hours: 'Mon–Sat 08:00–20:00 EAT' },
  { id: 'q_returns', name: 'Baobab · Returns', channel: 'email', organizationId: 'org_baobab', waiting: 9, longestWaitSec: 3120, slaPct: 0.78, slaTarget: 0.9, slaThresholdSec: 28800, agentsAvailable: 1, agentsStaffed: 2, handled: 34, abandoned: 0, aiContainment: 0.22, skills: ['returns'], languages: ['en'], hours: 'Mon–Fri 08:00–17:00 EAT' },
  { id: 'q_policy', name: 'Mlima · Policy service', channel: 'email', organizationId: 'org_mlima', waiting: 6, longestWaitSec: 18200, slaPct: 0.93, slaTarget: 0.9, slaThresholdSec: 28800, agentsAvailable: 1, agentsStaffed: 3, handled: 41, abandoned: 0, aiContainment: 0.31, skills: ['policy'], languages: ['en', 'af', 'zu'], hours: 'Mon–Fri 08:00–17:00 SAST' },
  { id: 'q_claims', name: 'Mlima · Claims', channel: 'mixed', organizationId: 'org_mlima', waiting: 2, longestWaitSec: 95, slaPct: 0.79, slaTarget: 0.8, slaThresholdSec: 120, agentsAvailable: 0, agentsStaffed: 3, handled: 29, abandoned: 1, aiContainment: 0.12, skills: ['claims'], languages: ['en', 'zu', 'af'], hours: 'Mon–Fri 08:00–18:00 SAST' },
];

/* ------------------------------------------------------------------- knowledge */

export const articles: Article[] = [
  { id: 'kb_dispute', kb: 'Nyota Help Centre', title: 'Disputing a wallet transaction', version: 7, updatedAt: ago(hr(24 * 6)), status: 'published', language: 'en', views: 4820, helpful: 0.81,
    excerpt: 'If you don’t recognise a debit, freeze your card and tell us within 30 days.',
    body: [
      { heading: '§1 Before you dispute', text: 'Check the merchant name — many merchants trade under a different name. Freeze your card from the app if you think it is fraud.' },
      { heading: '§2 Provisional credit', text: 'Verified Premium customers can receive a provisional credit of up to ₦50,000 while we investigate (policy DSP-4). The credit is reversed if the dispute is found in the merchant’s favour.' },
      { heading: '§3 Timelines', text: 'We respond to the merchant’s acquirer within 2 business days. Most disputes are resolved within 10 business days.' },
    ] },
  { id: 'kb_freeze', kb: 'Nyota Help Centre', title: 'Freezing and unfreezing your card', version: 4, updatedAt: ago(hr(24 * 30)), status: 'published', language: 'en', views: 9120, helpful: 0.9,
    excerpt: 'Freeze a card instantly from the app or by asking us. Unfreeze any time.',
    body: [{ heading: '§1 Freezing', text: 'A frozen card declines all new payments. Recurring payments are also declined.' }, { heading: '§2 Unfreezing', text: 'Unfreeze from Settings › Cards. Unfreezing takes effect immediately.' }] },
  { id: 'kb_transfer', kb: 'Nyota Help Centre', title: 'Why is my transfer taking longer?', version: 3, updatedAt: ago(hr(24 * 12)), status: 'published', language: 'en', views: 3311, helpful: 0.62,
    excerpt: 'Transfers to partner banks can take up to 4 hours outside banking hours.',
    body: [{ heading: '§1 Partner rails', text: 'Transfers on partner rails are processed in batches. A status of “processing” for up to 4 hours is normal.' }, { heading: '§2 Trace', text: 'After 2 hours an agent can raise a trace (runbook TRF-2). Give the customer a callback commitment.' }] },
  { id: 'kb_address', kb: 'Mlima Knowledge', title: 'Changing the address on a policy', version: 5, updatedAt: ago(hr(24 * 50)), status: 'published', language: 'en', views: 812, helpful: 0.77,
    excerpt: 'Address changes require identity verification and may change the premium.',
    body: [{ heading: '§1 Verification', text: 'Confirm date of birth and vehicle registration before changing the address.' }, { heading: '§2 Premium impact', text: 'Overnight parking location is a rating factor. Quote the new premium before the change takes effect.' }] },
  { id: 'kb_premium', kb: 'Mlima Knowledge', title: 'What affects your motor premium', version: 11, updatedAt: ago(hr(24 * 3)), status: 'published', language: 'en', views: 2204, helpful: 0.71,
    excerpt: 'Where the car is kept, who drives it and claims history all affect your premium.',
    body: [{ heading: '§3 Location', text: 'Moving to a different area can raise or lower the premium.' }] },
  { id: 'kb_courier', kb: 'Baobab Help', title: 'Tracking a delayed delivery', version: 6, updatedAt: ago(hr(24 * 8)), status: 'published', language: 'sw', views: 5402, helpful: 0.68,
    excerpt: 'Oda nyingi hufika ndani ya siku 2. Jinsi ya kufuatilia oda iliyochelewa.',
    body: [{ heading: '§1 Courier escalation', text: 'After 24 h past the promised date, open a courier chase (Tier 1 tool) and offer free delivery on the next order.' }] },
  { id: 'kb_returns', kb: 'Baobab Help', title: 'Refunds for returned items', version: 9, updatedAt: ago(hr(24 * 2)), status: 'review', language: 'en', views: 1290, helpful: 0.58,
    excerpt: 'Refunds are issued within 7 days of the item reaching our warehouse.',
    body: [{ heading: '§1 Timeline', text: 'Refunds post 7 days after warehouse receipt. Bulky items are collected by our own fleet.' }] },
  { id: 'kb_otp', kb: 'Nyota Help Centre', title: 'I didn’t receive my OTP', version: 2, updatedAt: ago(hr(24 * 70)), status: 'draft', language: 'en', views: 0, helpful: 0,
    excerpt: 'Draft — covers network delays and number changes.', body: [{ heading: '§1', text: 'Draft.' }] },
];

/* -------------------------------------------------------- canned / dispositions */

export const cannedResponses: CannedResponse[] = [
  { id: 'cr1', shortcut: 'greet', title: 'Greeting after handover', text: 'Hi {{customer.first_name}}, I’m {{agent.first_name}}. I’ve read your conversation with our assistant, so you won’t need to repeat anything.', scope: 'tenant' },
  { id: 'cr2', shortcut: 'credit', title: 'Provisional credit offer', text: 'I can add a provisional credit of {{amount}} to your wallet today while we investigate with the merchant. It usually takes up to 10 business days.', scope: 'organization' },
  { id: 'cr3', shortcut: 'trace', title: 'Transfer trace raised', text: 'I’ve raised a trace with the partner bank. I’ll update you by {{callback_time}} — you don’t need to contact us again.', scope: 'organization' },
  { id: 'cr4', shortcut: 'courier', title: 'Courier chase', text: 'I’ve contacted the courier about order {{order_ref}}. I’ll message you here as soon as I have a delivery time.', scope: 'organization' },
  { id: 'cr5', shortcut: 'close', title: 'Closing', text: 'Is there anything else I can help with today, {{customer.first_name}}?', scope: 'tenant' },
];

export const dispositions: Disposition[] = [
  { id: 'd_res', label: 'Resolved', children: [
    { id: 'd_res_info', label: 'Information given' }, { id: 'd_res_credit', label: 'Credit / refund issued' }, { id: 'd_res_change', label: 'Account change made' },
  ] },
  { id: 'd_fu', label: 'Follow-up required', children: [
    { id: 'd_fu_3p', label: 'Awaiting third party' }, { id: 'd_fu_cust', label: 'Awaiting customer' }, { id: 'd_fu_int', label: 'Internal team' },
  ] },
  { id: 'd_esc', label: 'Escalated', children: [{ id: 'd_esc_tl', label: 'Team leader' }, { id: 'd_esc_comp', label: 'Formal complaint' }] },
  { id: 'd_nr', label: 'No resolution', children: [{ id: 'd_nr_abandon', label: 'Customer left' }, { id: 'd_nr_wrong', label: 'Wrong organisation' }] },
];

/* ------------------------------------------------------------------- timeline */

export const timelines: Record<string, TimelineEntry[]> = {
  cus_amina: [
    { id: 'tl1', at: ago(min(8)), channel: 'web_chat', title: 'Disputed debit ₦12,500', outcome: 'Handed over to human', handledBy: 'Nyota AI · nyota-support@22', sentiment: -0.52 },
    { id: 'tl2', at: ago(min(9)), channel: 'ticket', title: '#4472 Unrecognised debit ₦3,200', outcome: 'New', handledBy: 'Unassigned' },
    { id: 'tl3', at: ago(hr(24 * 3)), channel: 'web_chat', title: 'Wallet top-up limits', outcome: 'Resolved by AI', handledBy: 'Nyota AI', sentiment: 0.4 },
    { id: 'tl4', at: ago(hr(24 * 41)), channel: 'whatsapp', title: 'PIN reset', outcome: 'Resolved · escalated by request', handledBy: 'Brian Otieno', sentiment: 0.2 },
    { id: 'tl5', at: ago(hr(24 * 63)), channel: 'email', title: 'Statement request', outcome: 'Resolved', handledBy: 'Nyota AI (draft) · Zainab Bello', sentiment: 0.1 },
  ],
};

export const timelineFor = (customerId: string): TimelineEntry[] =>
  timelines[customerId] ?? [
    { id: 'g1', at: ago(hr(24 * 5)), channel: 'web_chat', title: 'General enquiry', outcome: 'Resolved by AI', handledBy: 'AI agent', sentiment: 0.3 },
    { id: 'g2', at: ago(hr(24 * 19)), channel: 'email', title: 'Account update', outcome: 'Resolved', handledBy: 'Sipho Mahlangu', sentiment: 0.1 },
  ];
