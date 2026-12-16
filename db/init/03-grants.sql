-- L'API reçoit uniquement les droits dont ses routes ont besoin.
-- Les suppressions en cascade sont exécutées par PostgreSQL et ne demandent aucun droit de plus.

REVOKE ALL ON SCHEMA public FROM PUBLIC;
GRANT USAGE ON SCHEMA public TO kotoba_api;

GRANT SELECT ON entries, entry_forms, senses, glosses TO kotoba_api;

GRANT SELECT, INSERT, DELETE ON users TO kotoba_api;
GRANT SELECT, INSERT, DELETE ON sessions TO kotoba_api;

GRANT SELECT, INSERT, DELETE ON saved_words TO kotoba_api;
GRANT UPDATE (translation, note, updated_at, known_count, missed_count, needs_review) ON saved_words TO kotoba_api;
GRANT SELECT, INSERT ON saved_examples, tags TO kotoba_api;
GRANT SELECT, INSERT, DELETE ON saved_word_tags TO kotoba_api;
