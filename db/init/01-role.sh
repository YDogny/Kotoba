#!/bin/sh
# Crée le compte limité utilisé par l'API. Ses droits sont accordés dans 03-grants.sql.
set -eu

: "${API_DB_PASSWORD:?API_DB_PASSWORD doit être défini}"

psql -v ON_ERROR_STOP=1 -v password="$API_DB_PASSWORD" \
  --username "$POSTGRES_USER" --dbname "$POSTGRES_DB" <<'SQL'
CREATE ROLE kotoba_api LOGIN PASSWORD :'password';
SQL
