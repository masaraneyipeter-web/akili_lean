# First deploy: testing every outside service for real

The automated tests cover every integration below, but against a stand-in, never the real service, because the build sandbox cannot reach them. This runbook is the first real test of each one. Do it once, on the production server, **before the first paying customer is onboarded**, and again after any change to `.env` or to a provider account.

Work top to bottom: each step depends on the ones before it. Tick each box only when the "Pass if" line is true. If a step fails, stop and fix it; do not onboard a customer with a box unticked.

## What was tested only against a stand-in

| Integration | What the tests used instead | Step |
|---|---|---|
| DNS, Caddy, Let's Encrypt certificate | Nothing: never run on a public host | 1 |
| WebSockets through Caddy | Direct connection to the platform, no proxy | 3 |
| Anthropic API (all three model routes) | A scripted provider, and a local fake that streams like the API | 4 |
| SMTP sending (Amazon SES or Brevo) | Nodemailer's in-memory transport: nothing left the machine | 5 |
| AI cap warning emails (80% and 100%) | The same in-memory transport | 6 |
| Cloudflare Turnstile | A stand-in for Cloudflare's siteverify endpoint; the widget script was never loaded from Cloudflare | 7 |
| Cloudflare Email Routing and the email Worker | Signed requests posted locally, as the Worker would send them; the Worker itself was never deployed | 8 |
| SPF, DKIM and DMARC verdicts from Cloudflare | Hand-written verdict headers. Cloudflare may not pass these to Workers at all ([workerd #6740](https://github.com/cloudflare/workerd/issues/6740)) | 8 |
| WhatsApp Cloud API (Meta Graph API) | A local fake Graph server: webhook signatures, token check, account subscription, sending and templates | 9 |
| Backups to Cloudflare R2, and the restore test | The scripts ran inside the database container against a local folder; the backup image was never built (the sandbox blocks Alpine's package server) | 10 |
| Uptime check | Nothing | 11 |

## Before you start

- The server is installed as in [deploy.md](deploy.md), steps 1 to 4, and `infra/.env` is filled in.
- You have a phone with WhatsApp, an email address you can read, and a second browser (or a private window).
- Create a test tenant for yourself. It is a real tenant, so delete nothing from it later; just keep it as your own:

  ```bash
  docker compose --env-file .env run --rm migrate node dist/provision.js --slug akili-test --name "AKILI test" --admin-email <your email> --admin-name "<your name>" --ai-cap 5
  ```

  Keep the `inviteUrl` and `embed` it prints.

All commands run in `/opt/akili/infra`.

## 1. DNS and TLS

```bash
dig +short <your domain>
```

```bash
curl -sSI https://<your domain>/healthz
```

- [ ] **Pass if** `dig` prints the server's IP, and `curl` shows `HTTP/2 200` with no certificate error.
- If the certificate fails: the DNS record must be *DNS only* (grey cloud) and ports 80 and 443 open. `docker compose logs caddy | grep -i acme` says why.

## 2. The app starts in production mode

```bash
docker compose ps
```

```bash
docker compose logs platform | head -30
```

- [ ] **Pass if** `postgres`, `platform`, `caddy` and `backup` are `running` (`migrate` has `exited (0)`), and the platform log has no `warn` or `error` lines except ones for services you have deliberately left off (each names what is missing).

## 3. Sign-in and live updates through Caddy

1. Open the `inviteUrl` from the test tenant, set a password, and turn on two-factor sign-in (account menu).
2. Open `https://<your domain>/agent/` in one window and `https://<your domain>/supervisor/` in another.
3. In the Agent Desktop, set yourself *Available*.

- [ ] **Pass if** the Supervisor shows you as available within a few seconds without reloading. That proves the WebSocket stream works through Caddy.
- If it doesn't: the browser console names the failing `wss://` address. Check that `AKILI_DOMAIN` in `.env` is exactly the host you are using.

## 4. The AI, on all three model routes

```bash
docker compose --env-file .env exec platform node dist/ai-smoke.js
```

It makes one tiny call per route (economy, balanced, premium), costing well under one US cent in total, and prints one line per route:

```
PASS  economy  claude-haiku-5-5          812 ms  31+2 tokens  stop=end_turn
PASS  balanced claude-sonnet-5-5        1034 ms  31+2 tokens  stop=end_turn
PASS  premium  claude-opus-5-5          1650 ms  31+2 tokens  stop=end_turn
```

- [ ] **Pass if** all three say `PASS` and the command exits 0.
- `FAIL ... HTTP 401`: the API key is wrong. `HTTP 404`: that model name is not available to your account; set `AKILI_LLM_MODEL_<ROUTE>` in `.env`. `HTTP 429`: your account's rate limit or credit; check the Anthropic Console. `FAIL ... stop=refusal`: the model declined the health check; run it again, and if it repeats, tell your developer.

## 5. Sending email

First check that the server can reach your SMTP provider. Use port 587: Hetzner blocks outgoing 465 and 25 on new servers.

```bash
docker compose exec platform node -e "require('net').connect(587, process.argv[1]).on('connect', () => { console.log('ok'); process.exit(0) }).on('error', (e) => { console.log(e.code); process.exit(1) })" email-smtp.af-south-1.amazonaws.com
```

- [ ] **Pass if** it prints `ok` (use your provider's host), and `SMTP_URL` in `.env` uses `:587`.

In the Admin Console of the test tenant (*Users*), invite a second address you can read.

- [ ] **Pass if** the invitation arrives within a minute, is not in spam, and its link opens the sign-up page.
- If it doesn't arrive: `docker compose logs platform | grep -i smtp`. With Amazon SES, a new account is in the *sandbox* and can send only to verified addresses until you request production access.
- Then check the headers of the received email (in Gmail: *Show original*): **SPF: PASS** and **DKIM: PASS** for your sending domain. If either fails, fix the DNS records your SMTP provider gave you before any customer email goes out.
- [ ] Your inbound domain (`EMAIL_INBOUND_DOMAIN`) is also verified at your SMTP provider, with its DKIM records. Step 8's reply is sent from it. If it also has Cloudflare Email Routing's SPF record, both providers' `include:`s are in that one record.

## 6. AI cap warning emails

Set `OPERATOR_EMAIL` in `.env` to your own address, then `docker compose --env-file .env up -d platform`.

1. Publish the test tenant's AI agent: in the Admin Console, add one knowledge article, set the agent live and publish.
2. Lower the test tenant's cap to almost nothing:

   ```bash
   docker compose --env-file .env run --rm migrate node dist/set-ai-cap.js --slug akili-test --usd 0.001
   ```

3. Start a chat on the test widget (step 7 shows where) and ask a question the article answers.

- [ ] **Pass if** you receive "AI cap reached" (to `OPERATOR_EMAIL`) and "Your AI allowance for this month is used up" (to the test tenant's admin), the 80% email too if the first answer came in under the cap, and the next new chat goes straight to the Agent Desktop with no AI answer.
- Put the cap back afterwards:

  ```bash
  docker compose --env-file .env run --rm migrate node dist/set-ai-cap.js --slug akili-test --usd 5
  ```

  The warnings are sent once per level per month, so this test uses up this month's warnings for the test tenant only.

## 7. Turnstile on the chat widget

The widget has to run on a real website for Turnstile to check it. If you have no site to hand, use a free Cloudflare Pages site: *Workers & Pages → Create → Pages → Upload assets*, upload one `index.html` containing only the `embed` snippet from the test tenant, and note its `*.pages.dev` hostname.

1. Follow [channels.md](channels.md) → *Web chat: bot check*, steps 1 and 2, adding that hostname to the Turnstile widget.
2. In the test tenant's Admin Console (*Channels → Web chat*), set the allowed domains to the same hostname.
3. Open the page and start a chat.

- [ ] **Pass if** the chat starts (most of the time with no visible check) and the platform log shows no `turnstile` warning.
- [ ] **Also pass if** the same page served from a hostname *not* on the Turnstile widget cannot start a chat: the check cannot be solved there, and the visitor is asked to reload.
- If the widget never loads the check: the page's browser console will show a Content-Security-Policy error naming `challenges.cloudflare.com`.

## 8. Inbound email through the Cloudflare Worker

1. Deploy the Worker and route a test address to it: [channels.md](channels.md) → *Email → Inbound*, steps 1 to 3. For the test, use `akili-test@<EMAIL_INBOUND_DOMAIN>`, which needs no domain verification.
2. In the test tenant, connect that address (*Channels → Email*).
3. In `infra/cloudflare/email-worker`, start `npx wrangler tail` and leave it running.
4. From your own mailbox (Gmail or similar), send it an email.

- [ ] **Pass if** the email appears in the Agent Desktop within a minute, without a "verify the sender" note.
- [ ] **Pass if** `wrangler tail` shows `"msg":"akili inbound"` with `"authResults":true` and `"senderAuthenticated":true`. This is the only proof that sender checks work: with `"authResults":false` Cloudflare passed no SPF, DKIM or DMARC verdict, the note can never appear, and a forged sender could join another customer's thread. **If it is `false`, do not onboard an email customer** until the Worker verifies DKIM itself; tell your developer.
- [ ] Reply from the Agent Desktop. **Pass if** the reply arrives in your mailbox in the same thread, and replying to it again lands in the same conversation.
- If nothing arrives: `npx wrangler tail` in `infra/cloudflare/email-worker` shows the Worker's view. A `403` ("Bad signature") from the platform means `EMAIL_INBOUND_SECRET` differs between the Worker and `.env`.

## 9. WhatsApp

This needs a Meta app with a WhatsApp number. Meta's free test number is enough for this step (*WhatsApp → API Setup*); a customer's real number needs business verification first.

1. Do the one-time setup in [channels.md](channels.md) → *WhatsApp*, including Live mode. In Meta's webhook screen, click *Verify and save*.
   - [ ] **Pass if** Meta accepts the callback URL.
2. In *API Setup*, add your own phone as a recipient of the test number (Meta's test number only messages numbers on that list).
3. Create a System User token as in *Per customer*, step 2, with both permissions. The temporary token on *API Setup* expires within about a day.
4. Connect the number to the test tenant, as in *Per customer*, step 3, with its phone number ID, WhatsApp Business Account ID and token.
   - [ ] **Pass if** the connection is created. `whatsapp_unverified` means the token cannot see that number in that account; `whatsapp_subscribe_failed` means the token lacks `whatsapp_business_management`.
5. From your phone, send the number a WhatsApp message.
   - [ ] **Pass if** it appears in the Agent Desktop, and your reply from the desk arrives on your phone.
6. Template messages: a test account has only the `hello_world` template. Add it to the connection's `config.templates` (`{ "name": "hello_world", "language": "en_US", "body": "Hello World", "status": "approved" }`), wait 24 hours after your last message, or use a conversation older than that, and send it from the desk.
   - [ ] **Pass if** it arrives. Meta charges per template message; see its pricing for your country.

A `403` on Meta's deliveries in the platform log means `WHATSAPP_APP_SECRET` is wrong.

Before the first WhatsApp customer, repeat steps 4 and 5 with their real number: that is the first time the subscription reaches a WhatsApp Business Account outside your own. The code calls Graph API `v23.0`, which Meta supports until 8 October 2027; move to a newer version before then.

## 10. Backups and a real restore

Build the backup image on the server. This is its first build anywhere:

```bash
docker compose --env-file .env build backup && docker compose --env-file .env up -d backup
```

Run a backup now, instead of waiting for 01:17:

```bash
docker compose exec backup /opt/akili/backup.sh
```

- [ ] **Pass if** it prints a JSON line with `"msg":"backup uploaded"`, and the file is listed in the R2 bucket in the Cloudflare dashboard.

Run the restore test now, instead of waiting for Sunday:

```bash
docker compose exec backup /opt/akili/restore-test.sh
```

- [ ] **Pass if** it prints `"msg":"restore test passed"` with non-zero `tenants` and `policies`. `restore test failed` says what was missing.
- [ ] Add the 35-day lifecycle rule on the bucket ([backups.md](backups.md)).
- [ ] Store `BACKUP_PASSPHRASE` and the rest of `.env` in a password manager, off this server. Without the passphrase no backup can be restored.

## 11. Watching it from outside

Add a free uptime check (UptimeRobot or Better Stack) on `https://<your domain>/healthz`, alerting your phone.

- [ ] **Pass if** stopping the platform (`docker compose stop platform`) sends you an alert within a few minutes, and starting it again (`docker compose start platform`) sends the recovery.

## Done

When every box is ticked, the platform is ready for its first customer: follow *Onboarding a paying customer* in [deploy.md](deploy.md). Keep this checklist with the date you ran it.
