// Remplit la base de charge : environ 20 millions de lignes fictives, mais cohérentes.
// À l'exception des sessions, deux exécutions donnent les mêmes données.

import { randomBytes } from 'node:crypto';
import { hashPassword } from '../src/auth.js';
import { admin, closeDatabase } from './database.js';

const USERS = 50_000;

async function step(label, sql, values) {
  const start = performance.now();
  const { rowCount } = await admin.query(sql, values);
  const seconds = ((performance.now() - start) / 1000).toFixed(1);
  console.log(`${label.padEnd(28)} ${(rowCount ?? 0).toLocaleString('fr-FR').padStart(12)} lignes  ${seconds} s`);
}

await admin.query('TRUNCATE users RESTART IDENTITY CASCADE');
// Contrôler 30 millions de références une par une serait très long.
// Le contrôle est suspendu pendant l'import, puis refait en une fois à la fin.
await admin.query("SET session_replication_role = replica; SET work_mem = '256MB'; SET synchronous_commit = off");
await admin.query('SELECT setseed(0.42)');

// Mots courants ou traduits en français, numérotés, avec leur vraie traduction.
await step('Mots du dictionnaire', `
  CREATE TEMP TABLE vocabulary AS
  SELECT row_number() OVER (ORDER BY e.id) - 1 AS n, e.id AS entry_id, f.text AS written,
    CASE s.lang WHEN 'fr' THEN 'direct' ELSE 'english' END AS origin,
    left((SELECT string_agg(g.text, ', ' ORDER BY g.position) FROM glosses g
          WHERE g.entry_id = e.id AND g.sense_position = s.position), 500) AS translation
  FROM entries e
  JOIN entry_forms f ON f.entry_id = e.id AND f.position = 0
  JOIN LATERAL (SELECT lang, position FROM senses WHERE entry_id = e.id ORDER BY lang <> 'fr', position LIMIT 1) s ON true
  WHERE e.is_common OR s.lang = 'fr'`);
await admin.query('CREATE UNIQUE INDEX ON vocabulary (entry_id); ANALYZE vocabulary');

// Le compte 1 sert à la démonstration : demo.js lui donne un mot de passe. Personne ne connaît celui des autres.
await step('Comptes', `
  INSERT INTO users (email, password_hash, created_at)
  SELECT CASE n WHEN 1 THEN 'demo@example.org' ELSE 'utilisateur' || n || '@example.org' END,
    $2, timestamptz '2026-11-01'
  FROM generate_series(1, $1::int) n`,
[USERS, await hashPassword(randomBytes(16).toString('hex'))]);

// 20 000 mots pour le compte de démonstration, 1 000 à 5 000 pour 1 % des comptes, 20 à 120 pour les autres.
// Les mots sont rangés par date, comme ils arriveraient en réalité : ceux d'un même compte sont donc dispersés.
// 7919 est premier avec la taille du vocabulaire : un compte n'a jamais deux fois le même mot.
await step('Mots enregistrés', `
  INSERT INTO saved_words (user_id, entry_id, translation, translation_origin, note, created_at, updated_at)
  SELECT user_id, entry_id, translation, origin, note, created_at, created_at
  FROM (
    SELECT u.id AS user_id, (u.id::bigint * 104729 + k * 7919) % (SELECT count(*) FROM vocabulary) AS n,
      CASE WHEN random() < 0.3
        THEN (ARRAY['Vu dans un manga', 'À revoir avant le contrôle', 'Entendu dans une chanson', 'Vu en cours', 'Utile en voyage'])[1 + floor(random() * 5)::int]
        ELSE '' END AS note,
      timestamptz '2026-11-01' + random() * interval '44 days' AS created_at
    FROM (SELECT id, CASE WHEN id = 1 THEN 20000 WHEN id <= 1 + $1::int / 100 THEN 1000 + floor(random() * 4001)::int
                 ELSE 20 + floor(random() * 101)::int END AS words FROM users) u
    CROSS JOIN LATERAL generate_series(1, u.words) k
  ) w JOIN vocabulary USING (n)
  ORDER BY created_at`, [USERS]);

// 70 % des mots ont deux exemples. L'auteur indique clairement qu'ils ne viennent pas de Tatoeba.
await step('Exemples', `
  INSERT INTO saved_examples (saved_word_id, position, japanese, japanese_author, french, french_author, tatoeba_id)
  SELECT w.id, position,
    CASE position WHEN 0 THEN '「' || written || '」という言葉を覚えました。' ELSE '「' || written || '」の意味を教えてください。' END, 'Donnée fictive',
    CASE position WHEN 0 THEN 'J’ai appris le mot « ' || written || ' ».' ELSE 'Expliquez-moi le sens de « ' || written || ' ».' END, 'Donnée fictive', 0
  FROM saved_words w JOIN vocabulary USING (entry_id) CROSS JOIN generate_series(0, 1) position
  WHERE w.id % 10 < 7`);

// Six étiquettes par compte. Leur identifiant est calculable, ce qui évite une jointure ensuite.
await step('Étiquettes', `
  INSERT INTO tags (id, user_id, name) OVERRIDING SYSTEM VALUE
  SELECT (u.id - 1) * 6 + k + 1, u.id,
    (ARRAY['JLPT N5', 'JLPT N4', 'JLPT N3', 'voyage', 'cuisine', 'animaux', 'famille', 'travail', 'école', 'manga',
           'musique', 'nature', 'à revoir', 'facile', 'difficile', 'verbes', 'adjectifs', 'transports'])[1 + (u.id + k * 3) % 18]
  FROM users u CROSS JOIN generate_series(0, 5) k`);
await admin.query("SELECT setval(pg_get_serial_sequence('tags', 'id'), (SELECT max(id) FROM tags))");

// 90 % des mots ont une étiquette, la moitié en a une autre.
await step('Étiquettes des mots', `
  INSERT INTO saved_word_tags (saved_word_id, tag_id, user_id)
  SELECT id, (user_id - 1) * 6 + 1 + id % 6, user_id FROM saved_words WHERE id % 10 <> 0
  UNION ALL
  SELECT id, (user_id - 1) * 6 + 1 + (id + 1) % 6, user_id FROM saved_words WHERE id % 2 = 0`);

await step('Sessions', `
  INSERT INTO sessions (token_hash, user_id, expires_at)
  SELECT sha256(gen_random_uuid()::text::bytea), id, now() + (id % 14 - 7) * interval '1 day' FROM users`);

// Le contrôle final et VACUUM se contentent de la mémoire habituelle : à 256 Mo par tâche, Docker en manquerait.
await admin.query('SET session_replication_role = DEFAULT; RESET work_mem');

// Les contraintes suspendues pendant l'import sont vérifiées ici : chaque compte doit valoir 0.
const { rows: [errors] } = await admin.query(`SELECT
  (SELECT count(*) FROM saved_words w WHERE NOT EXISTS (SELECT 1 FROM users WHERE id = w.user_id))
  + (SELECT count(*) FROM saved_words w WHERE NOT EXISTS (SELECT 1 FROM entries WHERE id = w.entry_id)) AS words,
  (SELECT count(*) FROM saved_examples x WHERE NOT EXISTS (SELECT 1 FROM saved_words WHERE id = x.saved_word_id)) AS examples,
  (SELECT count(*) FROM saved_word_tags x WHERE NOT EXISTS (SELECT 1 FROM saved_words w WHERE w.id = x.saved_word_id AND w.user_id = x.user_id))
  + (SELECT count(*) FROM saved_word_tags x WHERE NOT EXISTS (SELECT 1 FROM tags t WHERE t.id = x.tag_id AND t.user_id = x.user_id)) AS tags`);
if (Object.values(errors).some((count) => count !== '0')) throw new Error(`Données incohérentes : ${JSON.stringify(errors)}`);
console.log('Références vérifiées : aucune ligne orpheline, aucune étiquette d’un autre compte.');

await admin.query('VACUUM ANALYZE');
const { rows } = await admin.query(`
  SELECT relname, n_live_tup::int AS total, pg_size_pretty(pg_total_relation_size(relid)) AS size
  FROM pg_stat_user_tables WHERE schemaname = 'public' ORDER BY n_live_tup DESC`);
console.table(rows);
console.log(`Total : ${rows.reduce((sum, row) => sum + row.total, 0).toLocaleString('fr-FR')} lignes`);
console.log('\nMot de passe du compte de démonstration : node perf/demo.js');
await closeDatabase();
