// Copie de la lecture du classeur telle qu'elle était jusqu'à la version 1.3.1.
// Elle sert uniquement de point de comparaison à bench.js : ne pas la corriger.

import { MAX_EXAMPLES } from '../src/examples.js';
import { romajiToKana, toRomaji } from '../src/romaji.js';

export async function findWords(db, userId, { id = null, q = '', tag = '' } = {}) {
  const { rows } = await db.query(
    `SELECT w.id, w.entry_id AS "entryId",
       (SELECT text FROM entry_forms WHERE entry_id = w.entry_id AND position = 0) AS written,
       (SELECT text FROM entry_forms WHERE entry_id = w.entry_id AND kind = 'kana' AND NOT is_search_only
        ORDER BY position LIMIT 1) AS reading,
       w.translation, w.translation_origin AS "translationOrigin", w.note,
       ARRAY(SELECT t.name FROM saved_word_tags wt JOIN tags t ON t.id = wt.tag_id
             WHERE wt.saved_word_id = w.id ORDER BY t.name) AS tags,
       (SELECT coalesce(json_agg(json_build_object(
                 'tatoebaId', tatoeba_id, 'japanese', japanese, 'japaneseAuthor', japanese_author,
                 'french', french, 'frenchAuthor', french_author) ORDER BY position), '[]')
        FROM saved_examples WHERE saved_word_id = w.id AND position < $6) AS examples,
       w.created_at AS "createdAt"
     FROM saved_words w
     WHERE w.user_id = $1
       AND ($2::int IS NULL OR w.id = $2)
       AND ($3 = '' OR strpos(lower(w.translation), lower($3)) > 0 OR strpos(lower(w.note), lower($3)) > 0
            OR EXISTS (SELECT 1 FROM entry_forms WHERE entry_id = w.entry_id AND (strpos(text, $3) > 0 OR text ^@ ANY($5::text[]))))
       AND ($4 = '' OR EXISTS (SELECT 1 FROM saved_word_tags wt JOIN tags t ON t.id = wt.tag_id
                               WHERE wt.saved_word_id = w.id AND t.name = $4))
     ORDER BY w.created_at DESC, w.id DESC`,
    [userId, id, q, tag, romajiToKana(q), MAX_EXAMPLES],
  );
  return rows.map((word) => ({ ...word, romaji: toRomaji(word.reading) }));
}
