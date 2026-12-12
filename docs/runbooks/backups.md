# Backups and restores

## What runs

The `backup` container runs two jobs. Times are UTC.

| When | What |
|---|---|
| Every night at 01:17 | `pg_dump` of the whole database. It is encrypted with `BACKUP_PASSPHRASE` (AES-256) and uploaded to `s3://$R2_BUCKET/<project>/daily/<timestamp>.dump.gpg` on Cloudflare R2. |
| Every Sunday at 03:41 | A restore test. It downloads the newest backup, decrypts it, and restores it into a scratch database (`akili_restore_test`) on the same Postgres. It checks that tenants and the row-level security policies came back, then drops the scratch database. |

Each job writes one JSON line to the container log. If a backup or restore test fails, `msg` says so:

```bash
docker compose logs backup | tail -20
```

## Keeping backups for a limited time

Retention is a lifecycle rule on the R2 bucket, not a script. In the Cloudflare dashboard, open *R2 → your bucket → Settings → Object lifecycle rules* and add a rule for the `akili/daily/` prefix: delete objects after 35 days.

## Restoring after a disaster

You need a server with this repository, the same `infra/.env` (in particular `POSTGRES_PASSWORD`, `AKILI_APP_PASSWORD`, `AKILI_SECRET_KEY` and `BACKUP_PASSPHRASE`), and the R2 credentials.

1. Start only Postgres and the backup container:

   ```bash
   docker compose --env-file .env up -d postgres backup
   ```

2. Find the backup to restore:

   ```bash
   docker compose exec backup sh -c 'aws s3 ls s3://$R2_BUCKET/$BACKUP_PREFIX/daily/ --endpoint-url https://$R2_ACCOUNT_ID.r2.cloudflarestorage.com | tail'
   ```

3. Create the runtime role, so the restore can give it back its grants:

   ```bash
   docker compose exec postgres psql -U akili_owner -d akili -c "create role akili_app login nosuperuser nobypassrls"
   ```

4. Restore into the empty `akili` database. Replace `<file>` with the name from step 2:

   ```bash
   docker compose exec backup sh -c 'aws s3 cp s3://$R2_BUCKET/$BACKUP_PREFIX/daily/<file> /tmp/r.gpg --endpoint-url https://$R2_ACCOUNT_ID.r2.cloudflarestorage.com && gpg --batch --decrypt --passphrase "$BACKUP_PASSPHRASE" /tmp/r.gpg | pg_restore --no-owner --exit-on-error -d akili && rm /tmp/r.gpg'
   ```

5. Start everything. The migration step sets the `akili_app` role's password from `.env`; it finds the schema already up to date:

   ```bash
   docker compose --env-file .env up -d
   ```

6. Sign in and check that recent conversations are there. Anything after the backup's timestamp is lost. With nightly backups that is up to one day.

**If `AKILI_SECRET_KEY` is lost**, the database still restores, but WhatsApp tokens cannot be decrypted. Enter each number's token again in the channel settings.

## When to back up more often

Nightly backups mean up to 24 hours of data can be lost. When a customer's contract needs less, switch to continuous WAL archiving (for example with `pgBackRest` to R2). That is a contract-triggered change under ADR-017.
