import pg from 'pg';
import { createApp } from '../src/app.js';
import { normalize } from '../src/text.js';

const connection = { host: process.env.PGHOST, database: process.env.PGDATABASE };

// Compte administrateur : prépare les données et vérifie l'état réel de la base.
export const admin = new pg.Pool({ ...connection, user: 'postgres', password: process.env.POSTGRES_PASSWORD });
// Compte limité : le même que celui de l'API en fonctionnement normal.
export const api = new pg.Pool({ ...connection, user: 'kotoba_api', password: process.env.API_DB_PASSWORD });

const ENTRIES = [
  {
    id: 1, common: true, forms: [['kanji', '猫'], ['kana', 'ねこ']],
    senses: [{ lang: 'fr', pos: ['n'], glosses: ['chat'] }, { lang: 'en', pos: ['n'], glosses: ['cat'] }],
  },
  {
    id: 2, common: false, forms: [['kanji', '山猫'], ['kana', 'やまねこ']],
    senses: [{ lang: 'fr', pos: ['n'], glosses: ['chat sauvage', 'lynx'] }],
  },
  {
    id: 3, common: true, forms: [['kanji', '学校'], ['kana', 'がっこう']],
    senses: [{ lang: 'fr', pos: ['n'], glosses: ['école'] }, { lang: 'en', pos: ['n'], glosses: ['school'] }],
  },
  {
    id: 4, common: true, forms: [['kana', 'インターネット']],
    senses: [{ lang: 'en', pos: ['n'], glosses: ['Internet'] }],
  },
  {
    id: 5, common: false, forms: [['kanji', '小猫'], ['kana', 'こねこ'], ['kanji', '子猫']],
    senses: [{ lang: 'fr', pos: ['n'], glosses: ['chaton'] }],
  },
  {
    id: 6, common: false, forms: [['kana', 'にゃんこ']],
    senses: [{ lang: 'fr', pos: ['n'], glosses: ['chat'] }],
  },
  {
    id: 7, common: true, forms: [['kana', 'マウス']],
    senses: [{ lang: 'fr', pos: ['n'], glosses: ['souris (d’ordinateur)'] }],
  },
  {
    id: 8, common: true, forms: [['kanji', '鼠'], ['kana', 'ねずみ']],
    senses: [{ lang: 'fr', pos: ['n'], glosses: ['souris'] }],
  },
];

export async function resetDatabase() {
  await admin.query('TRUNCATE users, entries RESTART IDENTITY CASCADE');
  for (const entry of ENTRIES) {
    await admin.query('INSERT INTO entries (id, is_common) VALUES ($1, $2)', [entry.id, entry.common]);
    for (const [position, [kind, text]] of entry.forms.entries()) {
      await admin.query(
        'INSERT INTO entry_forms (entry_id, position, kind, text, is_search_only) VALUES ($1, $2, $3, $4, false)',
        [entry.id, position, kind, text],
      );
    }
    for (const [sensePosition, sense] of entry.senses.entries()) {
      await admin.query(
        'INSERT INTO senses (entry_id, position, lang, parts_of_speech) VALUES ($1, $2, $3, $4)',
        [entry.id, sensePosition, sense.lang, sense.pos],
      );
      for (const [position, text] of sense.glosses.entries()) {
        await admin.query(
          'INSERT INTO glosses (entry_id, sense_position, position, text, search_text) VALUES ($1, $2, $3, $4, $5)',
          [entry.id, sensePosition, position, text, normalize(text, sense.lang)],
        );
      }
    }
  }
}

export async function closeDatabase() {
  await Promise.all([admin.end(), api.end()]);
}

export async function count(table) {
  const { rows } = await admin.query(`SELECT count(*)::int AS total FROM ${pg.escapeIdentifier(table)}`);
  return rows[0].total;
}

// Démarre l'API sur un port libre, avec des services externes simulés.
export async function startApi({ translate, findExamples } = {}) {
  const app = createApp({
    pool: api,
    translate: translate ?? (async () => { throw new Error('service de traduction simulé en panne'); }),
    findExamples: findExamples ?? (async () => []),
  });
  const server = await new Promise((resolve) => {
    const started = app.listen(0, '127.0.0.1', () => resolve(started));
  });
  const base = `http://127.0.0.1:${server.address().port}`;

  return {
    async request(method, path, { token, body } = {}) {
      const response = await fetch(base + path, {
        method,
        headers: {
          ...(body !== undefined && { 'Content-Type': 'application/json' }),
          ...(token && { Authorization: `Bearer ${token}` }),
        },
        body: body === undefined ? undefined : JSON.stringify(body),
      });
      const text = await response.text();
      return { status: response.status, body: text ? JSON.parse(text) : null };
    },
    close: () => new Promise((resolve) => server.close(resolve)),
  };
}

// Crée un compte et renvoie un client lié à sa session.
export async function signUp(server, email) {
  const { body: { token } } = await server.request('POST', '/auth/register', { body: { email, password: 'mot de passe' } });
  return (method, path, body) => server.request(method, path, { token, body });
}
