import { Router } from 'express';
import { z } from 'zod';
import { HttpError, idSchema, parse } from './validation.js';
import { loadWords, tagFilter, wordFilter } from './words.js';

const SESSION_SIZE = 20;

const drawSchema = z.object({
  tag: tagFilter,
  needsReview: z.enum(['true', 'false'], 'Filtre de révision invalide.').default('false').transform((value) => value === 'true'),
});

const answerSchema = z.strictObject({
  wordId: idSchema,
  known: z.boolean('Réponse invalide.'),
}, 'Réponse invalide.');

// Tire des mots au hasard. Comme pour le classeur, les détails ne sont lus que pour les mots tirés.
export async function drawWords(db, userId, { tag, needsReview }) {
  const { where, values } = wordFilter(userId, { tag });
  const { rows } = await db.query(
    `WITH drawn AS (
       SELECT w.id, count(*) OVER ()::int AS total
       FROM saved_words w WHERE ${where} ${needsReview ? 'AND w.needs_review' : ''}
       ORDER BY random() LIMIT ${SESSION_SIZE}
     )
     SELECT id, total, known_count AS "knownCount", missed_count AS "missedCount" FROM drawn JOIN saved_words USING (id)
     ORDER BY random()`,
    values,
  );
  if (rows.length === 0) return { words: [], total: 0 };
  const counts = new Map(rows.map(({ id, knownCount, missedCount }) => [id, { knownCount, missedCount }]));
  const words = await loadWords(db, [...counts.keys()]);
  return { words: words.map((word) => ({ ...word, ...counts.get(word.id) })), total: rows[0].total };
}

export function reviewsRouter(pool) {
  const router = Router();

  router.get('/', async (req, res) => {
    res.json(await drawWords(pool, req.userId, parse(drawSchema, req.query)));
  });

  // L'addition est faite par PostgreSQL : deux réponses simultanées sont toutes les deux comptées.
  router.post('/', async (req, res) => {
    const { wordId, known } = parse(answerSchema, req.body);
    const { rowCount } = await pool.query(
      `UPDATE saved_words SET known_count = known_count + $3::boolean::int, missed_count = missed_count + (NOT $3)::int, needs_review = NOT $3
       WHERE id = $1 AND user_id = $2`,
      [wordId, req.userId, known],
    );
    if (rowCount === 0) throw new HttpError(404, 'Mot introuvable dans votre classeur.');
    res.status(204).end();
  });

  return router;
}
