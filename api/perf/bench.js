// Mesure le classeur avant et après les optimisations de la version 1.4.0, sur la base de charge.
// Option : --explain affiche aussi les plans d'exécution de PostgreSQL.

import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { findTags, listWords } from '../src/words.js';
import { findWords as findWordsBefore } from './before.js';
import { admin, api, closeDatabase } from './database.js';

const ROUNDS = 20;
const PAGE_SIZE = 20;
const INDEX = 'saved_words_user_date_index';
const option = (name) => process.argv.includes(name);

const DEMO = { id: 1, label: '20 000 mots' };
const ORDINARY = { id: 25_000, label: 'compte courant' };
// 50 comptes ouvrent leur classeur en même temps : 5 gros et 45 courants.
const CROWD = [...Array.from({ length: 5 }, (_, i) => 2 + i), ...Array.from({ length: 45 }, (_, i) => 1_000 * (i + 1))];

const SCENARIOS = [
  { label: 'Ouvrir le classeur', filters: {} },
  { label: 'Dernière page', filters: {}, isLastPage: true },
  { label: 'Chercher « er » (fréquent)', filters: { q: 'er' } },
  { label: 'Chercher « 学校 » (rare)', filters: { q: '学校' } },
  { label: 'Chercher « zzz » (absent)', filters: { q: 'zzz' } },
  { label: 'Filtrer par étiquette', filters: 'tag' },
];

const quantile = (sorted, ratio) => sorted[Math.min(sorted.length - 1, Math.ceil(sorted.length * ratio) - 1)];
function summarize(times) {
  const sorted = times.toSorted((a, b) => a - b);
  return { median: quantile(sorted, 0.5), p95: quantile(sorted, 0.95) };
}

// Durée de la requête et de la préparation de la réponse JSON, comme dans l'API.
async function time(action) {
  const start = performance.now();
  const size = Buffer.byteLength(JSON.stringify(await action()));
  return { duration: performance.now() - start, size };
}

async function measure(action) {
  await action(); // tour de chauffe, non compté
  const times = [];
  let size;
  for (let round = 0; round < ROUNDS; round += 1) {
    const result = await time(action);
    times.push(result.duration);
    size = result.size;
  }
  return { ...summarize(times), size };
}

async function measureCrowd(open) {
  const times = [];
  for (let round = 0; round < 6; round += 1) {
    const results = await Promise.all(CROWD.map((userId) => time(() => open(userId))));
    if (round > 0) times.push(...results.map((result) => result.duration));
  }
  return summarize(times);
}

const filtersOf = async (user, { filters }) => (filters === 'tag' ? { tag: (await findTags(api, user.id))[0] } : filters);

// list(db, userId, filtres, scénario) lit le classeur avec l'ancien ou le nouveau code.
async function measureAll(list) {
  const results = {};
  for (const user of [DEMO, ORDINARY]) {
    for (const scenario of SCENARIOS) {
      const filters = await filtersOf(user, scenario);
      results[`${scenario.label}, ${user.label}`] = await measure(() => list(api, user.id, filters, scenario));
    }
  }
  results['50 ouvertures simultanées'] = await measureCrowd((userId) => list(api, userId, {}, {}));
  return results;
}

// Affiche le plan de chaque requête envoyée par list.
async function explain(title, list) {
  const db = {
    async query(text, values) {
      const { rows } = await admin.query(`EXPLAIN (ANALYZE, BUFFERS, COSTS OFF) ${text}`, values);
      console.log(rows.map((row) => row['QUERY PLAN']).join('\n'), '\n');
      return api.query(text, values);
    },
  };
  console.log(`\n=== ${title} : ouvrir le classeur de 20 000 mots ===\n`);
  await list(db, DEMO.id, {}, {});
}

const ms = (value) => `${value.toFixed(value < 10 ? 1 : 0)} ms`;
const kb = (value) => (value === undefined ? '' : `${(value / 1024).toFixed(value < 10_240 ? 1 : 0)} Ko`);

const listBefore = (db, userId, filters) => findWordsBefore(db, userId, filters);
const listAfter = (db, userId, filters, { isLastPage }) =>
  listWords(db, userId, { ...filters, page: isLastPage ? 2 ** 31 - 1 : 1, size: PAGE_SIZE });

// Les pages mises bout à bout doivent donner exactement la liste de l'ancienne version.
async function checkSameWords() {
  for (const user of [DEMO, ORDINARY]) {
    for (const scenario of SCENARIOS) {
      const filters = await filtersOf(user, scenario);
      const expected = await findWordsBefore(api, user.id, filters);
      const words = [];
      for (let page = 1; page === 1 || words.length < expected.length; page += 1) {
        const result = await listWords(api, user.id, { ...filters, page, size: 1000 });
        assert.equal(result.total, expected.length);
        assert.equal(result.page, page);
        words.push(...result.words);
      }
      assert.deepEqual(words, expected);
    }
  }
}

const { rows: [{ total }] } = await admin.query(
  "SELECT sum(n_live_tup)::int AS total FROM pg_stat_user_tables WHERE schemaname = 'public'",
);
console.log(`Base de charge : environ ${(total / 1e6).toFixed(1)} millions de lignes\n`);

await admin.query(`DROP INDEX IF EXISTS ${INDEX}`);
console.log('1. Mesure de l’ancienne version…');
const before = await measureAll(listBefore);
if (option('--explain')) await explain('Avant', listBefore);

console.log('2. Création de l’index…');
const start = performance.now();
await admin.query(await readFile('migrations/1.4.0.sql', 'utf8'));
console.log(`   ${((performance.now() - start) / 1000).toFixed(1)} s, sans bloquer les enregistrements`);

console.log('3. Mesure de la nouvelle version…');
const after = await measureAll(listAfter);
if (option('--explain')) await explain('Après', listAfter);

console.log('4. Comparaison des mots obtenus…');
await checkSameWords();
console.log('   Identiques dans les deux versions.\n');

console.table(Object.fromEntries(Object.entries(before).map(([label, old]) => {
  const current = after[label];
  return [label, {
    'médiane avant': ms(old.median), 'médiane après': ms(current.median), gain: `× ${(old.median / current.median).toFixed(1)}`,
    'p95 avant': ms(old.p95), 'p95 après': ms(current.p95),
    'réponse avant': kb(old.size), 'réponse après': kb(current.size),
  }];
})));
await closeDatabase();
