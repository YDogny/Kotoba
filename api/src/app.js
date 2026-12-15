import express from 'express';

export function createApp({ pool }) {
  const app = express();
  app.disable('x-powered-by');
  app.use(express.json({ limit: '50kb' }));

  app.get('/health', async (req, res) => {
    await pool.query('SELECT 1');
    res.json({ status: 'ok' });
  });

  app.use((req, res) => res.status(404).json({ error: 'Adresse inconnue.' }));

  app.use((error, req, res, next) => {
    if (res.headersSent) return next(error);
    // Erreurs signalées par Express lui-même, par exemple un JSON mal formé.
    if (error.status >= 400 && error.status < 500) {
      return res.status(error.status).json({ error: 'Requête invalide.' });
    }
    console.error(error);
    res.status(500).json({ error: 'Erreur interne.' });
  });

  return app;
}
