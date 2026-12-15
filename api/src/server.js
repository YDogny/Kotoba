import pg from 'pg';
import { createApp } from './app.js';
import { createExampleFinder } from './examples.js';
import { createTranslator } from './translate.js';

// La connexion est lue dans les variables PGHOST, PGDATABASE, PGUSER et PGPASSWORD.
const pool = new pg.Pool();
// Sans cet écouteur, une coupure de PostgreSQL arrêterait l'API.
pool.on('error', (error) => console.error('Connexion PostgreSQL perdue :', error.message));

const app = createApp({
  pool,
  translate: createTranslator(process.env.TRANSLATE_URL),
  findExamples: createExampleFinder(),
});
const server = app.listen(3210, () => console.log('API Kotoba sur le port 3210'));

process.on('SIGTERM', () => server.close(() => pool.end()));
