-- Accélère l'affichage du classeur. CONCURRENTLY laisse les enregistrements continuer pendant la création.
-- Le script peut être relancé.

CREATE INDEX CONCURRENTLY IF NOT EXISTS saved_words_user_date_index ON saved_words (user_id, created_at DESC, id DESC);
