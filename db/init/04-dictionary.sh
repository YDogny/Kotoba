#!/bin/sh
# Importe le dictionnaire préparé par scripts/prepare-dictionary.mjs.
set -eu

for table in entries entry_forms senses glosses; do
  file="/dictionary/$table.tsv.gz"
  [ -f "$file" ] || { echo "Fichier manquant : $file" >&2; exit 1; }
  echo "Import de $table"
  gunzip -c "$file" | psql -v ON_ERROR_STOP=1 --username "$POSTGRES_USER" --dbname "$POSTGRES_DB" \
    -c "COPY $table FROM STDIN"
done

psql -v ON_ERROR_STOP=1 --username "$POSTGRES_USER" --dbname "$POSTGRES_DB" -c 'ANALYZE'
