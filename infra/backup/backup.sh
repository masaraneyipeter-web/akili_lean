#!/usr/bin/env bash
# Dumps the database, encrypts it with a passphrase (AES-256, gpg symmetric) and uploads it to Cloudflare R2.
# Retention is an R2 lifecycle rule on the bucket (see docs/runbooks/backups.md), not this script.
set -euo pipefail
: "${R2_ACCOUNT_ID:?}" "${R2_BUCKET:?}" "${BACKUP_PASSPHRASE:?}"
stamp=$(date -u +%Y%m%dT%H%M%SZ)
file="/tmp/akili-${stamp}.dump.gpg"
pg_dump --format=custom --no-owner | gpg --batch --yes --symmetric --cipher-algo AES256 --passphrase-fd 3 -o "$file" 3<<<"$BACKUP_PASSPHRASE"
aws s3 cp "$file" "s3://${R2_BUCKET}/${BACKUP_PREFIX:-akili}/daily/${stamp}.dump.gpg" \
  --endpoint-url "https://${R2_ACCOUNT_ID}.r2.cloudflarestorage.com" --only-show-errors
echo "{\"msg\":\"backup uploaded\",\"key\":\"${BACKUP_PREFIX:-akili}/daily/${stamp}.dump.gpg\",\"bytes\":$(stat -c %s "$file")}"
rm -f "$file"
