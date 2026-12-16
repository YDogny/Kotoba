import express from 'express';
import { z } from 'zod';
import { authRouter, requireSession } from './auth.js';
import { reviewsRouter } from './reviews.js';
import { findWrittenForm, search } from './search.js';
import { HttpError, idParamSchema, parse } from './validation.js';
import { findTags, wordsRouter } from './words.js';

const searchSchema = z.object({
  q: z.string('Indiquez un mot à chercher.').trim()
    .min(1, 'Indiquez un mot à chercher.').max(100, 'La recherche est limitée à 100 caractères.'),
});

// Les services externes sont passés en paramètre pour pouvoir être simulés dans les tests.
export function createApp({ pool, translate, findExamples }) {
  const app = express();
  app.disable('x-powered-by');
  app.use(express.json({ limit: '50kb' }));

  app.get('/health', async (req, res) => {
    await pool.query('SELECT 1');
    res.json({ status: 'ok' });
  });

  app.get('/search', async (req, res) => {
    const { q } = parse(searchSchema, req.query);
    res.json(await search(pool, translate, q));
  });

  app.get('/entries/:id/examples', async (req, res) => {
    const word = await findWrittenForm(pool, parse(idParamSchema, req.params.id));
    if (!word) throw new HttpError(404, 'Mot introuvable.');
    try {
      res.json({ available: true, examples: await findExamples(word) });
    } catch (error) {
      console.error('Exemples indisponibles :', error.message);
      res.json({ available: false, examples: [] });
    }
  });

  app.use('/auth', authRouter(pool));
  app.use('/words', requireSession(pool), wordsRouter(pool));
  app.use('/reviews', requireSession(pool), reviewsRouter(pool));
  app.get('/tags', requireSession(pool), async (req, res) => {
    res.json({ tags: await findTags(pool, req.userId) });
  });

  app.use((req, res) => res.status(404).json({ error: 'Adresse inconnue.' }));

  app.use((error, req, res, next) => {
    if (res.headersSent) return next(error);
    if (error instanceof HttpError) return res.status(error.status).json({ error: error.message });
    // Erreurs signalées par Express lui-même, par exemple un JSON mal formé.
    if (error.status >= 400 && error.status < 500) {
      return res.status(error.status).json({ error: 'Requête invalide.' });
    }
    console.error(error);
    res.status(500).json({ error: 'Erreur interne.' });
  });

  return app;
}
