-- Dictionnaire (JMdict), en lecture seule pour l'API.

CREATE TABLE entries (
  id        integer PRIMARY KEY, -- identifiant JMdict, stable d'une version à l'autre
  is_common boolean NOT NULL
);

CREATE TABLE entry_forms (
  entry_id       integer  NOT NULL REFERENCES entries ON DELETE CASCADE,
  position       smallint NOT NULL, -- 0 : écriture principale
  kind           text     NOT NULL CHECK (kind IN ('kanji', 'kana')),
  text           text     NOT NULL,
  is_search_only boolean  NOT NULL, -- variante à reconnaître mais à ne pas afficher
  PRIMARY KEY (entry_id, position)
);
CREATE INDEX entry_forms_text_index ON entry_forms (text text_pattern_ops);

CREATE TABLE senses (
  entry_id        integer  NOT NULL REFERENCES entries ON DELETE CASCADE,
  position        smallint NOT NULL,
  lang            text     NOT NULL CHECK (lang IN ('fr', 'en')),
  parts_of_speech text[]   NOT NULL,
  PRIMARY KEY (entry_id, position)
);

CREATE TABLE glosses (
  entry_id       integer  NOT NULL,
  sense_position smallint NOT NULL,
  position       smallint NOT NULL,
  text           text     NOT NULL,
  search_text    text     NOT NULL, -- sans accents ni majuscules, voir api/src/text.js
  PRIMARY KEY (entry_id, sense_position, position),
  FOREIGN KEY (entry_id, sense_position) REFERENCES senses ON DELETE CASCADE
);
CREATE INDEX glosses_search_index ON glosses (search_text text_pattern_ops);

-- Comptes

CREATE TABLE users (
  id            integer     GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  email         text        NOT NULL,
  password_hash text        NOT NULL,
  created_at    timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT users_email_unique UNIQUE (email),
  CONSTRAINT users_email_lowercase_check CHECK (email = lower(email))
);

CREATE TABLE sessions (
  token_hash bytea       PRIMARY KEY, -- SHA-256 du jeton, jamais le jeton lui-même
  user_id    integer     NOT NULL REFERENCES users ON DELETE CASCADE,
  expires_at timestamptz NOT NULL
);
CREATE INDEX sessions_user_index ON sessions (user_id);

-- Classeur

CREATE TABLE saved_words (
  id                 integer     GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  user_id            integer     NOT NULL,
  entry_id           integer     NOT NULL,
  translation        text        NOT NULL,
  translation_origin text        NOT NULL,
  note               text        NOT NULL DEFAULT '',
  -- Révision : réponses « Je savais » et « À revoir », et vrai si la dernière est « À revoir ».
  known_count        integer     NOT NULL DEFAULT 0,
  missed_count       integer     NOT NULL DEFAULT 0,
  needs_review       boolean     NOT NULL DEFAULT false,
  created_at         timestamptz NOT NULL DEFAULT now(),
  updated_at         timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT saved_words_user_fk FOREIGN KEY (user_id) REFERENCES users ON DELETE CASCADE,
  CONSTRAINT saved_words_entry_fk FOREIGN KEY (entry_id) REFERENCES entries ON DELETE RESTRICT,
  CONSTRAINT saved_words_user_entry_unique UNIQUE (user_id, entry_id),
  -- Cible de la clé étrangère composée de saved_word_tags.
  CONSTRAINT saved_words_id_user_unique UNIQUE (id, user_id),
  CONSTRAINT saved_words_translation_check CHECK (length(translation) BETWEEN 1 AND 500),
  CONSTRAINT saved_words_origin_check CHECK (translation_origin IN ('direct', 'indirect', 'english')),
  CONSTRAINT saved_words_note_check CHECK (length(note) <= 2000)
);
-- Ordre d'affichage du classeur : une page se lit sans trier tous les mots du compte.
CREATE INDEX saved_words_user_date_index ON saved_words (user_id, created_at DESC, id DESC);

CREATE TABLE saved_examples (
  saved_word_id integer  NOT NULL REFERENCES saved_words ON DELETE CASCADE,
  position      smallint NOT NULL,
  japanese      text     NOT NULL,
  japanese_author text,             -- NULL : auteur inconnu
  french        text     NOT NULL,
  french_author text,
  tatoeba_id    integer  NOT NULL,
  PRIMARY KEY (saved_word_id, position),
  CONSTRAINT saved_examples_japanese_check CHECK (japanese <> ''),
  CONSTRAINT saved_examples_french_check CHECK (french <> '')
);

CREATE TABLE tags (
  id      integer GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  user_id integer NOT NULL REFERENCES users ON DELETE CASCADE,
  name    text    NOT NULL,
  CONSTRAINT tags_user_name_unique UNIQUE (user_id, name),
  CONSTRAINT tags_id_user_unique UNIQUE (id, user_id),
  CONSTRAINT tags_name_check CHECK (length(name) BETWEEN 1 AND 30)
);

-- user_id figure dans les deux clés étrangères : le mot et l'étiquette
-- appartiennent donc forcément au même utilisateur.
CREATE TABLE saved_word_tags (
  saved_word_id integer NOT NULL,
  tag_id        integer NOT NULL,
  user_id       integer NOT NULL,
  PRIMARY KEY (saved_word_id, tag_id),
  CONSTRAINT saved_word_tags_word_fk FOREIGN KEY (saved_word_id, user_id)
    REFERENCES saved_words (id, user_id) ON DELETE CASCADE,
  CONSTRAINT saved_word_tags_tag_fk FOREIGN KEY (tag_id, user_id)
    REFERENCES tags (id, user_id) ON DELETE CASCADE
);
CREATE INDEX saved_word_tags_tag_index ON saved_word_tags (tag_id);
