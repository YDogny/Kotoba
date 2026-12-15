import { after, before, test } from 'node:test';
import assert from 'node:assert/strict';
import { admin, api, closeDatabase, count, resetDatabase, startApi } from './helpers.js';

let alice;
let bob;

before(async () => {
  await resetDatabase();
  const { rows } = await admin.query(
    "INSERT INTO users (email, password_hash) VALUES ('alice@example.org', 'x'), ('bob@example.org', 'x') RETURNING id",
  );
  [alice, bob] = rows.map((row) => row.id);
});
after(closeDatabase);

const saveWord = (userId, entryId) => admin.query(
  "INSERT INTO saved_words (user_id, entry_id, translation, translation_origin) VALUES ($1, $2, 'chat', 'direct') RETURNING id",
  [userId, entryId],
);

test('GET /health confirme que la base répond', async () => {
  const server = await startApi();
  const response = await server.request('GET', '/health');
  await server.close();
  assert.equal(response.status, 200);
  assert.deepEqual(response.body, { status: 'ok' });
});

test('SEC-01 : le compte de l’API peut lire le dictionnaire', async () => {
  const { rows } = await api.query('SELECT count(*)::int AS total FROM entries');
  assert.ok(rows[0].total > 0);
});

for (const [action, sql] of [
  ['supprimer une table', 'DROP TABLE saved_words'],
  ['modifier une table', 'ALTER TABLE users ADD COLUMN pirate text'],
  ['créer une table', 'CREATE TABLE pirate (id int)'],
  ['vider une table', 'TRUNCATE users CASCADE'],
  ['modifier le dictionnaire', 'UPDATE entries SET is_common = true'],
  ['vider le dictionnaire', 'DELETE FROM entries'],
  ['changer le propriétaire d’un mot', 'UPDATE saved_words SET user_id = 1'],
]) {
  test(`SEC-01 : le compte de l’API ne peut pas ${action}`, async () => {
    // 42501 : insufficient_privilege
    await assert.rejects(api.query(sql), { code: '42501' });
  });
}

test('SEC-04 : un mot ne figure qu’une fois dans un classeur', async () => {
  await saveWord(alice, 1);
  await assert.rejects(saveWord(alice, 1), { constraint: 'saved_words_user_entry_unique' });
  await saveWord(bob, 1);
});

test('SEC-04 : un mot appartient à un utilisateur existant', async () => {
  await assert.rejects(saveWord(999999, 1), { constraint: 'saved_words_user_fk' });
});

test('SEC-04 : un mot vient du dictionnaire', async () => {
  await assert.rejects(saveWord(alice, 999999), { constraint: 'saved_words_entry_fk' });
});

test('SEC-04 : un mot ne peut pas porter l’étiquette d’un autre utilisateur', async () => {
  const word = (await saveWord(alice, 2)).rows[0].id;
  const tag = (await admin.query("INSERT INTO tags (user_id, name) VALUES ($1, 'animaux') RETURNING id", [bob])).rows[0].id;
  const link = (userId) => admin.query(
    'INSERT INTO saved_word_tags (saved_word_id, tag_id, user_id) VALUES ($1, $2, $3)', [word, tag, userId],
  );
  await assert.rejects(link(alice), { constraint: 'saved_word_tags_tag_fk' });
  await assert.rejects(link(bob), { constraint: 'saved_word_tags_word_fk' });
  assert.equal(await count('saved_word_tags'), 0);
});

test('SEC-04 : l’origine d’une traduction est contrôlée', async () => {
  await assert.rejects(
    admin.query("INSERT INTO saved_words (user_id, entry_id, translation, translation_origin) VALUES ($1, 3, 'x', 'magie')", [alice]),
    { constraint: 'saved_words_origin_check' },
  );
});
