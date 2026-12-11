/**
 * AKILI inbound email: a Cloudflare Email Worker (free with Cloudflare Email Routing).
 *
 * Email Routing hands every message sent to a routed address (support@client.example) to this
 * Worker, which parses it and POSTs a signed JSON summary to the platform. If the platform cannot
 * take it, the message is forwarded to FALLBACK_ADDRESS so nothing is lost.
 *
 * Settings (wrangler.toml [vars] and secrets):
 *   AKILI_INBOUND_URL      https://<your platform host>/v1/channels/email/inbound
 *   EMAIL_INBOUND_SECRET   (secret) the same value as the platform's EMAIL_INBOUND_SECRET
 *   FALLBACK_ADDRESS       optional, a verified destination address in Email Routing
 */
import PostalMime from 'postal-mime';

const MAX_TEXT = 200_000;

async function hmacHex(secret, message) {
  const key = await crypto.subtle.importKey('raw', new TextEncoder().encode(secret), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']);
  const sig = await crypto.subtle.sign('HMAC', key, new TextEncoder().encode(message));
  return [...new Uint8Array(sig)].map((b) => b.toString(16).padStart(2, '0')).join('');
}

/** Plain text from HTML, for senders that only send HTML. */
function htmlToText(html) {
  return html
    .replace(/<(style|script)[\s\S]*?<\/\1>/gi, '')
    .replace(/<br\s*\/?>/gi, '\n').replace(/<\/(p|div|li|tr|h\d)>/gi, '\n')
    .replace(/<[^>]+>/g, '')
    .replace(/&nbsp;/g, ' ').replace(/&amp;/g, '&').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&#39;/g, "'")
    .replace(/\n{3,}/g, '\n\n').trim();
}

/** true when DMARC passed (or SPF and DKIM both did), false when a check failed, null when there is no verdict. */
function senderAuthenticated(results) {
  if (!results) return null;
  const r = results.toLowerCase();
  if (/\bdmarc=pass\b/.test(r) || (/\bspf=pass\b/.test(r) && /\bdkim=pass\b/.test(r))) return true;
  if (/\b(dmarc|spf|dkim)=(fail|softfail)\b/.test(r)) return false;
  return null;
}

export default {
  async email(message, env) {
    try {
      const mail = await PostalMime.parse(message.raw);
      const list = (v) => (v ?? []).map((a) => a.address).filter(Boolean);
      const payload = {
        from: { address: mail.from?.address ?? message.from, name: mail.from?.name || null },
        to: [...new Set([message.to, ...list(mail.to)])],
        cc: list(mail.cc),
        subject: mail.subject ?? '',
        text: (mail.text || (mail.html ? htmlToText(mail.html) : '')).slice(0, MAX_TEXT),
        messageId: mail.messageId || `${crypto.randomUUID()}@cloudflare-email.invalid`,
        inReplyTo: mail.inReplyTo || null,
        references: (mail.references ?? '').split(/\s+/).filter(Boolean).slice(0, 100),
        autoSubmitted: message.headers.get('auto-submitted'),
        precedence: message.headers.get('precedence'),
        // Did the sender's domain vouch for this message? Cloudflare records SPF, DKIM and DMARC results here.
        senderAuthenticated: senderAuthenticated(message.headers.get('authentication-results')),
        // Attachment bodies are not uploaded in the lean footprint; the agent sees their names.
        attachments: (mail.attachments ?? []).slice(0, 50).map((a) => ({ filename: a.filename ?? null, mimeType: a.mimeType ?? null, size: a.content?.byteLength ?? null })),
      };
      // One line per message, for `wrangler tail`: did Cloudflare hand over a sender verdict at all? No addresses or
      // content. If `authResults` is always false, senderAuthenticated is always null and spoofed mail is not flagged.
      console.log(JSON.stringify({ msg: 'akili inbound', authResults: message.headers.has('authentication-results'),
        senderAuthenticated: payload.senderAuthenticated }));
      const body = JSON.stringify(payload);
      const ts = Math.floor(Date.now() / 1000);
      const res = await fetch(env.AKILI_INBOUND_URL, {
        method: 'POST',
        headers: { 'content-type': 'application/json', 'x-akili-timestamp': String(ts), 'x-akili-signature': await hmacHex(env.EMAIL_INBOUND_SECRET, `${ts}.${body}`) },
        body,
      });
      if (res.status >= 500 || res.status === 403) throw new Error(`platform answered ${res.status}`);
    } catch (err) {
      console.log(`akili inbound failed: ${err && err.message}`);
      if (env.FALLBACK_ADDRESS) await message.forward(env.FALLBACK_ADDRESS);
      else message.setReject('Temporarily unable to accept this message; please try again later.');
    }
  },
};
