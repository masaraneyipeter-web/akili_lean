# Deploying AKILI (lean footprint)

One small server runs everything: Postgres, the platform, and Caddy (TLS and the three staff apps). Backups go to Cloudflare R2 every night. This follows ADR-017.

## What it costs to run

These are list prices at the time of writing. Check them before you sign up.

| Item | Choice | Approximate cost |
|---|---|---|
| Server | Hetzner CX32 (4 vCPU, 8 GB) or a similar VPS. A CX22 (2 vCPU, 4 GB) also works for the first few small customers. | €5–8 a month |
| Domain | Any registrar | €10–15 a year |
| DNS, email receiving, email worker | Cloudflare free plan (Email Routing and Workers free tier) | Free |
| Backups | Cloudflare R2: 10 GB storage free, no egress fees | Free at this size |
| Sending email | Amazon SES ($0.10 per 1,000) or Brevo's free tier (300 a day) | A few dollars a month |
| AI | Anthropic API, billed per token. The admin sets a monthly budget per AI agent, and the AI hands over to people when it is used up. | Depends on volume |
| WhatsApp | Meta Cloud API direct. Replies within 24 hours of the customer's message are free; Meta charges per template message. | Pass-through |

The fixed cost is about **€8–12 a month** before AI and messaging usage.

## What you need first

- A domain, with its DNS on Cloudflare.
- A server running Ubuntu 24.04 with a public IPv4 address.
- An Anthropic API key. Without one, the AI stays off and every conversation goes to people.
- An SMTP account (SES or Brevo) for email replies and invitations.
- A Cloudflare R2 bucket and an API token that can write to it.
- For WhatsApp, a Meta app. See [channels.md](channels.md).

## First install

1. **Point DNS at the server.** Create an `A` record, for example `support.example.com`, pointing at the server's IP. Set it to *DNS only* (grey cloud), so Caddy can get its own certificate.

2. **Prepare the server.** As root:

   ```bash
   apt-get update && apt-get -y upgrade && apt-get -y install unattended-upgrades ufw git
   ```

   ```bash
   ufw allow OpenSSH && ufw allow 80/tcp && ufw allow 443/tcp && ufw allow 443/udp && ufw --force enable
   ```

   ```bash
   curl -fsSL https://get.docker.com | sh
   ```

   Use SSH keys only: set `PasswordAuthentication no` in `/etc/ssh/sshd_config`, then `systemctl reload ssh`.

3. **Get the code and the secret file.**

   ```bash
   git clone https://github.com/masaraneyipeter-web/akili_lean.git /opt/akili && cd /opt/akili/infra
   ```

   ```bash
   cp .env.example .env && chmod 600 .env
   ```

   Fill in `.env`. Each comment there says how to generate the value. Keep `BACKUP_PASSPHRASE` in a password manager as well: without it, no backup can be restored.

4. **Start it.**

   ```bash
   docker compose --env-file .env up -d --build
   ```

   The first build takes a few minutes. Compose starts Postgres, runs the migrations, and then starts the platform and Caddy. Check it:

   ```bash
   docker compose ps && curl -fsS https://support.example.com/healthz
   ```

5. **Set up inbound email.** Deploy the Cloudflare Email Worker in `infra/cloudflare/email-worker` and route each support address to it. See [channels.md](channels.md).

6. **Watch it from outside.** Add a free uptime check (for example UptimeRobot or Better Stack) on `https://<domain>/healthz`, alerting your phone.

7. **Test every outside service for real** before the first customer: work through [first-deploy.md](first-deploy.md). Turnstile, email, WhatsApp, the AI routes and backups were tested only against stand-ins during development.

## Onboarding a paying customer

Each customer is a tenant. One command creates a working tenant: a brand organisation, 24/7 hours, a default SLA policy, a "General" queue, a web chat widget, an AI agent in draft, dispositions, and an invitation for their first admin.

```bash
docker compose --env-file .env run --rm migrate node dist/provision.js --slug acme --name "Acme Ltd" --admin-email ops@acme.example --admin-name "Jane Doe" --brand "Acme" --timezone Africa/Nairobi --email-domain acme.example --ai-cap 50
```

It prints JSON with:

- `inviteUrl`: the admin's one-time link (valid 7 days). If SMTP is set up it is also emailed (`"emailed": true`). Treat it like a password: send it only to that person.
- `embed`: the `<script>` tag for the customer's website.

It runs in the one-off `migrate` container because only that container holds the database owner's password; the running platform never does.

`--ai-cap` is the customer's monthly AI spending cap in USD, across all its organisations (default 50). It sits above the per-organisation budgets their admin sets in the console, and their admin cannot raise it. When it is reached, new conversations go straight to people until the month turns (the platform logs `tenant ai cap reached`). At 80% and again at 100% the platform emails you (`OPERATOR_EMAIL`) and the customer's active admins, once each per month. Price the cap into the customer's plan. To change it:

```bash
docker compose --env-file .env run --rm migrate node dist/set-ai-cap.js --slug acme --usd 120
```

`--email-domain` (repeatable) marks a domain as verified for this tenant, so their admin can connect support addresses on it and send replies from it. Verify it first: the customer adds a TXT record you give them (for example `akili-verify=<slug>`), and you check it with `dig +short TXT acme.example`. Without a verified domain a tenant can still use `<slug>@` or `<slug>-anything@` on your own inbound domain (`EMAIL_INBOUND_DOMAIN`). To verify a domain later:

```bash
docker compose --env-file .env exec postgres psql -U akili_owner -d akili -c "update platform.tenant set email_domains = array_append(email_domains, 'acme.example') where slug = 'acme'"
```

Your SMTP provider must also be allowed to send for that domain (in Amazon SES, verify the domain identity and add its DKIM records), or replies will bounce or land in spam.

Then the customer's admin, in the Admin Console (`https://<domain>/admin/`):

1. Accepts the invitation and sets a password.
2. Invites their agents and supervisors (*Users*). Each gets an email with their own link.
3. Adds knowledge articles (*Knowledge*). The AI answers only from published articles.
4. Reviews the AI agent (*AI agents*): name, disclosure, budget, model route (balanced by default; premium costs about twice as much), confidence threshold. The console shows only settings the platform acts on; screens such as guardrails, workflows and roles are not built yet and are hidden. Then sets it live and publishes. Until then, every chat goes straight to people.
5. Sets the widget's allowed domains and colours (*Channels → Web chat*), then pastes the snippet on their site.

**Before they paste the snippet, you (the operator) add their website to Turnstile**, or no chat can start on it:

1. In Cloudflare, open *Turnstile*, then the AKILI widget, then *Settings*.
2. Under *Hostnames*, add each hostname that will carry the chat, exactly as visitors see it (for example both `acme.example` and `www.acme.example` if the chat is on both). Save. The free plan allows 10 hostnames per widget.
3. Check that the customer's allowed domains in the Admin Console list the same sites.
4. If their site sends a Content-Security-Policy, ask them to allow `https://challenges.cloudflare.com` in `script-src` and `frame-src`.
5. Open their site and start a test chat. If the chat panel asks the visitor to reload, the hostname is missing from Turnstile.

See [channels.md](channels.md) → *Web chat: bot check* for how the check behaves.

WhatsApp numbers and support email addresses are connected as described in [channels.md](channels.md).

## Updating

```bash
cd /opt/akili && git pull && cd infra && docker compose --env-file .env up -d --build
```

Migrations are forward-only and run before the new platform starts. If a migration fails, the old platform keeps running. Read the `migrate` service's log, fix the problem, and run the command again.

**Downtime:** the platform restarts in a few seconds. Open chats reconnect on their own, and messages typed in the widget during the restart are queued and sent when it is back.

## Staging

Run the same stack with its own `.env` on a second small server (a CX22 is enough), with its own domain, for example `staging.support.example.com`. Deploy there first, then to production. Do not run staging on the production server: both would need ports 80 and 443.

## Day-to-day operations

| Task | Command (in `/opt/akili/infra`) |
|---|---|
| Platform logs (JSON; never contains message text or secrets) | `docker compose logs -f --tail 200 platform` |
| Is everything up? | `docker compose ps` |
| Restart the platform | `docker compose restart platform` |
| A database shell, as the owner (bypasses tenant isolation, so use it with care) | `docker compose exec postgres psql -U akili_owner akili` |
| Run a backup now | `docker compose exec backup /opt/akili/backup.sh` |
| Test the latest backup now | `docker compose exec backup /opt/akili/restore-test.sh` |

Backups and restores: [backups.md](backups.md).

### Anthropic spend limit

Set a monthly spend limit on the Anthropic workspace the platform's API key belongs to (Claude Console, Spending > Spend limits), as a backstop above the per-customer AI caps. When that limit, the organisation's limit or the usage tier's monthly cap is reached, or Anthropic reports a billing problem, every model call fails until it is fixed. The platform then:

- hands each conversation to people, with the reason "The AI is paused because the AI provider account reached its monthly spend limit" (or "a billing problem") on the agent's handover card;
- does not retry the call, and stops calling Anthropic for 10 minutes (`AKILI_LLM_LIMIT_PAUSE_MS`) so every new message goes straight to people, then tries again;
- shows website visitors no error: they keep chatting and a person answers;
- logs `llm provider limit reached; ai paused` and emails you (`OPERATOR_EMAIL`) once a day while it lasts.

To fix it, raise the workspace and organisation limits (or fix billing) in the Claude Console. The AI comes back on its own within 10 minutes; restart the platform for it to come back at once. Conversations already handed to people stay with people.

## Security checklist

- [ ] SSH keys only. Automatic security updates on (`unattended-upgrades`).
- [ ] Only ports 22, 80 and 443 open. Postgres and the platform are reachable only inside Docker's network.
- [ ] `infra/.env` is `chmod 600`, never committed, and its values are also stored in a password manager.
- [ ] You know how customers are kept apart and where the owner password lives: [tenant-isolation.md](tenant-isolation.md).
- [ ] Admins turn on two-factor sign-in (TOTP): account menu → "Turn on two-factor sign-in". A person who loses their phone is reset by an admin (`POST /v1/users/:id/mfa/reset`, which also signs them out everywhere).
- [ ] Every customer's admin has their own account. Never share accounts.
- [ ] The weekly restore test has passed in the last 7 days (`docker compose logs backup | grep restore`).
- [ ] Rotating `AKILI_SECRET_KEY` needs every WhatsApp token entered again, because those tokens are encrypted with it. Plan for that before you rotate.
