# Connecting WhatsApp and email

This runbook covers connecting a customer's WhatsApp number and support email address to AKILI. Web chat needs no setup beyond pasting the snippet that `GET /v1/channels` returns.

## Web chat: bot check (Cloudflare Turnstile, free)

The chat widget asks Cloudflare Turnstile whether a visitor is a person before a chat starts, so a script cannot open chats in bulk and spend a customer's AI budget. Most visitors never see it; a few get a one-click check above the chat panel.

1. In Cloudflare, go to *Turnstile → Add widget*, mode **Managed**. Add every customer website hostname that will carry the widget (for example `shop.acme.example`). The free plan allows up to 10 hostnames per widget; see *More than 10 hostnames* below when you outgrow that.
2. Put the two keys in the host's `.env` as `TURNSTILE_SITE_KEY` and `TURNSTILE_SECRET_KEY`, then `docker compose --env-file .env up -d platform`. This is the widget named `default`. Without any widget the platform logs a warning at start and the widget runs with no bot check.
3. When you onboard a customer, add their website hostname to their Turnstile widget (the `default` one unless you assigned another). In the Admin Console, set the widget's **allowed domains** to the same sites: a token solved on any other site is refused.
4. If the customer's website sends a Content-Security-Policy, it must allow `https://challenges.cloudflare.com` in `script-src` and `frame-src`.

### More than 10 hostnames

One platform can use any number of Turnstile widgets, and each customer (tenant) uses one of them. Several customers can share a widget while it has room.

1. In Cloudflare, add another widget (mode **Managed**), for example named `AKILI w2`.
2. Add it to `TURNSTILE_WIDGETS` in the host's `.env`, as `name=<site key>:<secret key>`, comma-separated for more:

   ```
   TURNSTILE_WIDGETS=w2=0x4AAA...:0x4AAA...,w3=0x4AAA...:0x4AAA...
   ```

   Names are lowercase letters, digits and `-`. `default` is taken by the `TURNSTILE_SITE_KEY` pair, if set. A malformed entry stops the platform at start, so a typo cannot quietly switch the bot check off. Then `docker compose --env-file .env up -d platform`; the start log lists the widget names.
3. Assign customers to it, and add their hostnames to that widget in Cloudflare:

   ```bash
   docker compose --env-file .env run --rm migrate node dist/set-human-check-widget.js --slug acme --widget w2
   docker compose --env-file .env run --rm migrate node dist/set-human-check-widget.js --list
   ```

   `--widget default` moves a customer back to the default widget. The command refuses a name that is not configured. A move applies to the customer's next chat, so add their hostnames to the new widget before you move them.

If a customer's assigned widget is later removed from `.env`, their chats use the default widget and the platform logs `turnstile widget assigned to this customer is not configured`. Their visitors can only pass the check if their hostnames are on the default widget, so assign them again.

How it behaves:
- No token, or a token Cloudflare rejects: the chat does not start (`human_check_required` / `human_check_failed`). The visitor's message is kept in the widget and they are asked to reload.
- Cloudflare unreachable: the chat still starts, but with people only and no AI, so an outage neither locks customers out nor opens the AI budget. The platform logs `turnstile unavailable`.
- An open chat is not checked again; a new chat is.

## WhatsApp (Meta WhatsApp Cloud API, direct)

AKILI talks to Meta directly, with no BSP in between, so there is no per-message markup:

- Replies inside the 24-hour customer service window are free.
- Meta charges only for template messages, at its published per-country rates. Pass these through to the customer.

### One-time platform setup

1. **Create a Meta app** of type *Business* at developers.facebook.com, and add the *WhatsApp* product. Switch the app to **Live** mode (it needs a privacy policy URL): Meta does not send some webhooks to apps in Development mode.
2. **Set the webhook:**
   - Go to *WhatsApp → Configuration → Webhook*.
   - Callback URL: `https://<your host>/v1/channels/whatsapp/webhook`
   - Verify token: any long random string. Put the same value in `WHATSAPP_VERIFY_TOKEN` on the server.
   - Subscribe to the `messages` field.
3. **Set `WHATSAPP_APP_SECRET`** on the server to the app's secret, from *App settings → Basic*. Every delivery is checked against it, and an unsigned or wrongly signed delivery gets 403.

### Per customer (one WhatsApp number)

1. **Register the number in Meta.** The customer's business does this inside the Meta app, under *WhatsApp → API Setup*. It needs business verification and display-name approval, which can take days.
2. **Create a token.** Create a *System User* in the customer's Business Manager, give it the WhatsApp asset, and generate a permanent access token with both `whatsapp_business_messaging` and `whatsapp_business_management`. The second lets AKILI check the number and subscribe to its account.
   Note the **WhatsApp Business Account ID** shown in *API Setup* next to the phone number ID.
3. **Create the connection in AKILI**, as an admin:

   ```http
   POST /v1/channels
   { "organizationId": "<end-client org id>", "kind": "whatsapp", "name": "Baobab WhatsApp",
     "address": "<phone_number_id from API Setup>", "wabaId": "<WhatsApp Business Account ID from API Setup>",
     "defaultQueueId": "<queue id>", "accessToken": "<system user token>",
     "config": { "aiAgentId": "<optional AI agent id>",
                 "templates": [{ "name": "order_update", "language": "en", "body": "Hi {{1}}, your order {{2}} is on its way.", "status": "approved" }] } }
   ```

   The token is encrypted with `AKILI_SECRET_KEY` and never returned. To replace it, send `PATCH /v1/channels/:id` with a new `accessToken`.

   Checks that stop one customer acting on another's number:
   - The `address` is the numeric phone_number_id. Anything else is refused.
   - Every number needs its own `accessToken`. There is no shared platform token.
   - AKILI asks Meta whether that token lists that number under that WhatsApp Business Account, and refuses the connection (`whatsapp_unverified`) if it does not. A replacement token is checked the same way.
   - AKILI then subscribes its Meta app to the customer's WhatsApp Business Account (`POST /<WABA_ID>/subscribed_apps`). Without this Meta sends the customer's incoming messages nowhere. If Meta refuses (`whatsapp_subscribe_failed`), the token is missing `whatsapp_business_management`.
   - `wabaId` is set once, at creation. A number connected without it must be connected again.
   - The address of an existing connection cannot be changed. Connect a different number as a new connection.
4. **Add the templates.** List each template Meta approved under `config.templates`. The Agent Desktop offers only approved templates once the 24-hour window has closed, and the server refuses to send any other template.

### What agents see

- **Delivery status:** messages show *queued → sent → delivered → read*.
- **Failures:**
  - If Meta rejects a message, it shows *Not delivered* with Meta's reason, and the agent gets an alert.
  - Meta outages (5xx or rate limits) are retried with backoff, up to 8 attempts.
- **Media:** images, documents and voice notes arrive as labelled messages that carry Meta's media id. The lean footprint does not download or store media yet.

## Email

### Inbound: Cloudflare Email Routing (free)

1. **Route the address.** The customer's support address, or an address on a domain you control, must be routed through Cloudflare Email Routing. That means the domain's MX records point to Cloudflare.
2. **Deploy the Worker** from `infra/cloudflare/email-worker`:

   ```bash
   cd infra/cloudflare/email-worker
   npm install
   npx wrangler secret put EMAIL_INBOUND_SECRET
   npx wrangler deploy
   ```

   The secret must equal `EMAIL_INBOUND_SECRET` on the server. Set `AKILI_INBOUND_URL` in `wrangler.toml`. Set `FALLBACK_ADDRESS` too, so a message the platform cannot take is forwarded, not lost.
3. **Point the address at the Worker.** In Email Routing, add a rule that sends the address to the `akili-inbound-email` Worker.
4. **Verify the domain for the tenant** (operator step, once per domain): see "Onboarding a paying customer" in [deploy.md](deploy.md). Without it the connection is refused (`email_domain_unverified`), so one customer cannot take, or send as, another's address. A tenant may still use `<slug>@` or `<slug>-anything@` on your own inbound domain (`EMAIL_INBOUND_DOMAIN`) without verification.
5. **Create the connection:**

   ```http
   POST /v1/channels
   { "kind": "email", "name": "Nyota support", "address": "support@nyota.example",
     "config": { "fromName": "Nyota Pay Support", "aiAgentId": "<optional>" } }
   ```

**What happens to inbound mail:**

- **Threading.** Replies join their conversation through `In-Reply-To` and `References`. A reply to a closed conversation opens a new conversation in the same thread.
  - A reply joins only if it comes from that conversation's customer, so someone who quotes the thread cannot write into another customer's history.
  - The Worker passes on Cloudflare's SPF, DKIM and DMARC verdict. Mail that fails it never joins an existing thread, and agents see a note telling them to verify the sender before sharing account details.
- **Quoted text.** The quoted history under "On … wrote:" is removed.
- **Ignored mail.** Auto-replies, bounces and mailing-list mail are ignored, so the AI never answers an out-of-office message.
- **Card numbers.** Card numbers are replaced by their last four digits before anything is stored.

### Outbound: any SMTP relay

Set `SMTP_URL`, for example:

- **Amazon SES**, about $0.10 per 1,000 emails: `smtp://<SMTP user>:<SMTP password>@email-smtp.af-south-1.amazonaws.com:587`
- **Brevo**, free up to 300 emails a day: `smtp://<login>:<key>@smtp-relay.brevo.com:587`

Use port 587. Hetzner blocks outgoing ports 25 and 465 on new cloud servers, as do many other hosts.

**Sender address:**

- The From address is `config.fromAddress`, or the connection address if that isn't set.
- Both must be on a domain verified for the tenant, or on your own inbound domain under its slug.
- Your SMTP provider must also have that domain verified: SPF and DKIM records, and with SES a verified identity. That includes your own inbound domain (`EMAIL_INBOUND_DOMAIN`) if tenants send from it. A domain has only one SPF record: when it also uses Cloudflare Email Routing, merge both `include:`s into that one record.
- If the customer cannot change their DNS, use an address on your own inbound domain under the tenant's slug (for example `nyota-support@in.example.com`). Replies still arrive, because the Worker routes them.

**What goes out:**

- **One email per reply.** Messages written close together are sent as one email; the AI disclosure, for example, waits up to a minute for the answer it introduces.
- **Threading.** Each email carries `In-Reply-To`, so it lands in the customer's existing thread.
- **No SMTP outside production.** With no `SMTP_URL`, outside production nothing is sent: the message is captured in memory for tests. In production, the message is marked *Not delivered* with the reason "Email sending is not configured".
