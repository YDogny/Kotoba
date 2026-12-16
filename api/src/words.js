import { Router } from 'express';
import { z } from 'zod';
import { withTransaction } from './db.js';
import { MAX_EXAMPLES } from './examples.js';
import { romajiToKana, toRomaji } from './romaji.js';
import { HttpError, idParamSchema, idSchema, parse } from './validation.js';

// PostgreSQL ne peut pas stocker le caractère nul dans un texte.
const text = (max, message) => z.string(message).trim().max(max, message).refine((value) => !value.includes('\0'), message);
const requiredText = (max, message) => text(max, message).min(1, message);

const MAX_PAGE_SIZE = 1000;

const author = requiredText(100, 'Auteur d’exemple invalide.').nullable().default(null);

const fields = {
  translation: requiredText(500, 'La traduction doit contenir de 1 à 500 caractères.'),
  note: text(2000, 'La note est limitée à 2 000 caractères.'),
  tags: z.array(requiredText(30, 'Une étiquette doit contenir de 1 à 30 caractères.'), 'Liste d’étiquettes invalide.')
    .max(10, 'Un mot peut porter au plus 10 étiquettes.')
    .transform((tags) => [...new Set(tags)]),
};

const createSchema = z.object({
  ...fields,
  entryId: idSchema,
  translationOrigin: z.enum(['direct', 'indirect', 'english'], 'Origine de traduction invalide.'),
  note: fields.note.default(''),
  tags: fields.tags.default([]),
  examples: z.array(z.object({
    tatoebaId: idSchema,
    japanese: requiredText(1000, 'Exemple invalide.'),
    japaneseAuthor: author,
    french: requiredText(1000, 'Exemple invalide.'),
    frenchAuthor: author,
  }, 'Exemple invalide.'), 'Liste d’exemples invalide.').max(MAX_EXAMPLES, `Un mot peut avoir au plus ${MAX_EXAMPLES} exemples.`).default([]),
});

const updateSchema = z.strictObject(fields, 'Modification invalide.').partial()
  .refine((changes) => Object.keys(changes).length > 0, 'Aucune modification demandée.');

export const tagFilter = text(30, 'Étiquette invalide.').default('');

const listSchema = z.object({
  q: text(100, 'La recherche est limitée à 100 caractères.').default(''),
  tag: tagFilter,
  page: idParamSchema.default(1),
  size: idParamSchema.refine((size) => size <= MAX_PAGE_SIZE, `Une page contient au plus ${MAX_PAGE_SIZE} mots.`).default(20),
});

// Détails des mots demandés, dans l'ordre des identifiants reçus.
export async function loadWords(db, ids) {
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
        FROM saved_examples WHERE saved_word_id = w.id AND position < $2) AS examples,
       w.created_at AS "createdAt"
     FROM saved_words w WHERE w.id = ANY($1::int[]) ORDER BY array_position($1::int[], w.id)`,
    [ids, MAX_EXAMPLES],
  );
  return rows.map((word) => ({ ...word, romaji: toRomaji(word.reading) }));
}

// Condition SQL d'une recherche. Seuls les filtres utilisés y figurent : PostgreSQL ne fait aucun travail inutile.
export function wordFilter(userId, { q, tag }) {
  const values = [userId];
  const conditions = ['w.user_id = $1'];
  const add = (value) => `$${values.push(value)}`;
  if (q) {
    // bool_or plutôt que EXISTS : PostgreSQL lit les écritures de chaque mot du compte, et non tout le dictionnaire.
    const text = add(q);
    const kana = add(romajiToKana(q));
    conditions.push(`(strpos(lower(w.translation), lower(${text})) > 0 OR strpos(lower(w.note), lower(${text})) > 0
      OR (SELECT bool_or(strpos(text, ${text}) > 0 OR text ^@ ANY(${kana}::text[])) FROM entry_forms WHERE entry_id = w.entry_id))`);
  }
  if (tag) {
    conditions.push(`EXISTS (SELECT 1 FROM saved_word_tags wt JOIN tags t ON t.id = wt.tag_id
      WHERE wt.saved_word_id = w.id AND t.name = ${add(tag)})`);
  }
  return { where: conditions.join(' AND '), values };
}

// Une page du classeur. Les identifiants sont choisis d'abord : les détails, plus coûteux,
// ne sont lus que pour les mots affichés. Les mots sont numérotés et comptés en un seul passage.
export async function listWords(db, userId, { q = '', tag = '', page, size }) {
  const { where, values } = wordFilter(userId, { q, tag });
  const sizeParameter = `$${values.length + 1}::int`;
  const pageParameter = `$${values.length + 2}::int`;
  const { rows } = await db.query(
    `WITH matches AS (
       SELECT w.id, row_number() OVER (ORDER BY w.created_at DESC, w.id DESC) AS rank, count(*) OVER ()::int AS total
       FROM saved_words w WHERE ${where}
     ), numbered AS (
       SELECT id, rank, total, (rank - 1) / ${sizeParameter} + 1 AS page, (total - 1) / ${sizeParameter} + 1 AS last_page FROM matches
     )
     -- Une page qui n'existe plus, par exemple après une suppression, est ramenée à la dernière.
     SELECT id, total, page::int FROM numbered WHERE page = least(${pageParameter}, last_page) ORDER BY rank`,
    [...values, size, page],
  );
  if (rows.length === 0) return { words: [], total: 0, page: 1 };
  return { words: await loadWords(db, rows.map((row) => row.id)), total: rows[0].total, page: rows[0].page };
}

// Crée les étiquettes manquantes, puis les associe au mot.
async function attachTags(client, userId, wordId, tags) {
  await client.query(
    'INSERT INTO tags (user_id, name) SELECT $1, unnest($2::text[]) ON CONFLICT (user_id, name) DO NOTHING',
    [userId, tags],
  );
  await client.query(
    `INSERT INTO saved_word_tags (saved_word_id, tag_id, user_id)
     SELECT $1, id, user_id FROM tags WHERE user_id = $2 AND name = ANY($3)`,
    [wordId, userId, tags],
  );
}

// Un mot enregistré occupe quatre tables. Sans transaction, un échec en cours de route
// laisserait une fiche incomplète, et un nouvel essai serait refusé comme doublon.
export function createWord(pool, userId, word) {
  return withTransaction(pool, async (client) => {
    const { rows: [{ id }] } = await client.query(
      `INSERT INTO saved_words (user_id, entry_id, translation, translation_origin, note)
       VALUES ($1, $2, $3, $4, $5) RETURNING id`,
      [userId, word.entryId, word.translation, word.translationOrigin, word.note],
    );
    for (const [position, example] of word.examples.entries()) {
      await client.query(
        `INSERT INTO saved_examples (saved_word_id, position, japanese, japanese_author, french, french_author, tatoeba_id)
         VALUES ($1, $2, $3, $4, $5, $6, $7)`,
        [id, position, example.japanese, example.japaneseAuthor, example.french, example.frenchAuthor, example.tatoebaId],
      );
    }
    await attachTags(client, userId, id, word.tags);
    return (await loadWords(client, [id]))[0];
  });
}

// Retourne undefined si le mot n'existe pas ou appartient à un autre utilisateur.
function updateWord(pool, userId, id, { translation = null, note = null, tags }) {
  return withTransaction(pool, async (client) => {
    const { rowCount } = await client.query(
      `UPDATE saved_words SET translation = coalesce($3, translation), note = coalesce($4, note), updated_at = now()
       WHERE id = $1 AND user_id = $2`,
      [id, userId, translation, note],
    );
    if (rowCount === 0) return undefined;
    if (tags) {
      await client.query('DELETE FROM saved_word_tags WHERE saved_word_id = $1', [id]);
      await attachTags(client, userId, id, tags);
    }
    return (await loadWords(client, [id]))[0];
  });
}

// Traduit les refus attendus de PostgreSQL en réponses compréhensibles.
function explainConstraint(error) {
  if (error.constraint === 'saved_words_user_entry_unique') return new HttpError(409, 'Ce mot est déjà dans votre classeur.');
  if (error.constraint === 'saved_words_entry_fk') return new HttpError(404, 'Mot introuvable dans le dictionnaire.');
  return error;
}

export function wordsRouter(pool) {
  const router = Router();

  router.get('/', async (req, res) => {
    res.json(await listWords(pool, req.userId, parse(listSchema, req.query)));
  });

  router.post('/', async (req, res) => {
    const word = parse(createSchema, req.body);
    try {
      res.status(201).json(await createWord(pool, req.userId, word));
    } catch (error) {
      throw explainConstraint(error);
    }
  });

  router.patch('/:id', async (req, res) => {
    const word = await updateWord(pool, req.userId, parse(idParamSchema, req.params.id), parse(updateSchema, req.body));
    if (!word) throw new HttpError(404, 'Mot introuvable dans votre classeur.');
    res.json(word);
  });

  router.delete('/:id', async (req, res) => {
    const { rowCount } = await pool.query(
      'DELETE FROM saved_words WHERE id = $1 AND user_id = $2', [parse(idParamSchema, req.params.id), req.userId],
    );
    if (rowCount === 0) throw new HttpError(404, 'Mot introuvable dans votre classeur.');
    res.status(204).end();
  });

  return router;
}

// Étiquettes portées par au moins un mot de l'utilisateur.
export async function findTags(pool, userId) {
  const { rows } = await pool.query(
    `SELECT name FROM tags WHERE user_id = $1
       AND EXISTS (SELECT 1 FROM saved_word_tags WHERE tag_id = tags.id) ORDER BY name`,
    [userId],
  );
  return rows.map((row) => row.name);
}
