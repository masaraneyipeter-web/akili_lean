#!/usr/bin/env bash
# Proves the latest backup restores: downloads it, decrypts it, restores into a scratch database on the same
# server, checks that the core tables have rows and the RLS policies came back, then drops the scratch database.
set -euo pipefail
: "${R2_ACCOUNT_ID:?}" "${R2_BUCKET:?}" "${BACKUP_PASSPHRASE:?}"
ep="https://${R2_ACCOUNT_ID}.r2.cloudflarestorage.com"
prefix="${BACKUP_PREFIX:-akili}/daily/"
key=$(aws s3 ls "s3://${R2_BUCKET}/${prefix}" --endpoint-url "$ep" | sort | tail -1 | awk '{print $4}')
[ -n "$key" ] || { echo '{"msg":"restore test failed","reason":"no backup found"}'; exit 1; }
aws s3 cp "s3://${R2_BUCKET}/${prefix}${key}" /tmp/latest.dump.gpg --endpoint-url "$ep" --only-show-errors
scratch="akili_restore_test"
psql -v ON_ERROR_STOP=1 -d postgres -c "drop database if exists ${scratch}" -c "create database ${scratch}" >/dev/null
gpg --batch --decrypt --passphrase-fd 3 /tmp/latest.dump.gpg 3<<<"$BACKUP_PASSPHRASE" 2>/dev/null \
  | pg_restore --no-owner --no-privileges --exit-on-error -d "$scratch"
check=$(psql -At -d "$scratch" -c "select (select count(*) from platform.tenant) || ',' || (select count(*) from app.conversation) || ',' ||
  (select count(*) from pg_policies where schemaname = 'app')")
psql -d postgres -c "drop database ${scratch}" >/dev/null
rm -f /tmp/latest.dump.gpg
IFS=, read -r tenants conversations policies <<<"$check"
if [ "$tenants" -lt 1 ] || [ "$policies" -lt 20 ]; then
  echo "{\"msg\":\"restore test failed\",\"backup\":\"${key}\",\"tenants\":${tenants},\"policies\":${policies}}"; exit 1
fi
echo "{\"msg\":\"restore test passed\",\"backup\":\"${key}\",\"tenants\":${tenants},\"conversations\":${conversations},\"policies\":${policies}}"
