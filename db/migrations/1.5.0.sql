-- Ajoute le résultat des révisions à une base créée avant la version 1.5.0. Rien n'est effacé, et le script peut être relancé.
-- Les valeurs par défaut sont constantes : PostgreSQL ne réécrit pas les lignes existantes, même s'il y en a des millions.

ALTER TABLE saved_words
  ADD COLUMN IF NOT EXISTS known_count integer NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS missed_count integer NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS needs_review boolean NOT NULL DEFAULT false;

GRANT UPDATE (known_count, missed_count, needs_review) ON saved_words TO kotoba_api;
