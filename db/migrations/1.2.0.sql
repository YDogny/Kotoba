-- Met à jour une base créée avant la version 1.2.0. Rien n'est effacé, et le script peut être relancé.

ALTER TABLE saved_examples ADD COLUMN IF NOT EXISTS japanese_author text;
ALTER TABLE saved_examples ADD COLUMN IF NOT EXISTS french_author text;

-- Suppression de compte.
GRANT DELETE ON users TO kotoba_api;
