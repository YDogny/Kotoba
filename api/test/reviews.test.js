import { after, before, beforeEach, test } from 'node:test';
import assert from 'node:assert/strict';
import { admin, closeDatabase, resetDatabase, signUp, startApi } from './helpers.js';

const wordOf = (entryId, tags = []) => ({ entryId, translation: `mot ${entryId}`, translationOrigin: 'direct', tags });

let server;
let alice;
let bob;

const draw = (client, params = {}) => client('GET', `/reviews?${new URLSearchParams(params)}`);
const answer = (client, wordId, known) => client('POST', '/reviews', { wordId, known });
const save = async (client, ...args) => (await client('POST', '/words', wordOf(...args))).body;
const ids = (response) => response.body.words.map((word) => word.id).sort((a, b) => a - b);

before(async () => { server = await startApi(); });
beforeEach(async () => {
  await resetDatabase();
  alice = await signUp(server, 'alice@example.org');
  bob = await signUp(server, 'bob@example.org');
});
after(async () => {
  await server.close();
  await closeDatabase();
});

test('REV-01 : un petit classeur est tiré en entier, avec le détail des mots', async () => {
  assert.deepEqual((await draw(alice)).body, { words: [], total: 0 });
  const saved = [await save(alice, 1), await save(alice, 2, ['facile']), await save(alice, 3)];
  const { status, body } = await draw(alice);
  assert.equal(status, 200);
  assert.equal(body.total, 3);
  assert.deepEqual(
    body.words.toSorted((a, b) => a.id - b.id),
    saved.map((word) => ({ ...word, knownCount: 0, missedCount: 0 })),
  );
});

test('REV-01 : une session contient au plus 20 mots différents, tirés au hasard', async () => {
  await admin.query('INSERT INTO entries (id, is_common) SELECT id, false FROM generate_series(100, 149) id');
  await admin.query("INSERT INTO entry_forms SELECT id, 0, 'kana', 'かな', false FROM generate_series(100, 149) id");
  await admin.query(`INSERT INTO saved_words (user_id, entry_id, translation, translation_origin)
    SELECT u.id, e, 'mot', 'direct' FROM users u, generate_series(100, 149) e WHERE email = 'alice@example.org'`);
  const first = await draw(alice);
  assert.equal(first.body.total, 50);
  assert.equal(new Set(ids(first)).size, 20);
  // Deux tirages identiques de 20 mots parmi 50 : moins d'une chance sur 10 000 milliards.
  assert.notDeepEqual(ids(first), ids(await draw(alice)));
});

test('REV-01 : le tirage peut être limité à une étiquette', async () => {
  await save(alice, 1, ['animaux']);
  const school = await save(alice, 3, ['lieux']);
  const { body } = await draw(alice, { tag: 'lieux' });
  assert.deepEqual([body.total, ids({ body })], [1, [school.id]]);
  assert.equal((await draw(alice, { tag: 'absente' })).body.total, 0);
});

test('REV-02 : un mot est à revoir tant que la dernière réponse est « À revoir »', async () => {
  const cat = await save(alice, 1, ['animaux']);
  const school = await save(alice, 3, ['lieux']);
  const toReview = async (params) => ids(await draw(alice, { needsReview: true, ...params }));
  assert.deepEqual(await toReview(), []);
  await answer(alice, cat.id, false);
  await answer(alice, school.id, false);
  assert.deepEqual(await toReview(), [cat.id, school.id]);
  assert.deepEqual(await toReview({ tag: 'animaux' }), [cat.id]);
  await answer(alice, cat.id, true);
  assert.deepEqual(await toReview(), [school.id]);
  assert.equal((await draw(alice, { needsReview: false })).body.total, 2);
});

test('REV-04 : toutes les réponses sont comptées, même simultanées', async () => {
  const { id } = await save(alice, 1);
  const responses = await Promise.all([true, true, false, true, false].map((known) => answer(alice, id, known)));
  assert.deepEqual(responses.map(({ status }) => status), Array(5).fill(204));
  const counts = async () => {
    const { knownCount, missedCount } = (await draw(alice)).body.words[0];
    return [knownCount, missedCount];
  };
  assert.deepEqual(await counts(), [3, 2]);
  // Modifier la fiche ne remet pas les compteurs à zéro.
  await alice('PATCH', `/words/${id}`, { note: 'nouvelle', tags: ['facile'] });
  assert.deepEqual(await counts(), [3, 2]);
});

test('REV-06 : les mots d’un autre utilisateur ne sont ni tirés ni notés', async () => {
  const { id } = await save(alice, 1);
  assert.equal((await draw(bob)).body.total, 0);
  assert.equal((await answer(bob, id, false)).status, 404);
  assert.equal((await draw(alice)).body.words[0].missedCount, 0);
  assert.equal((await draw(alice, { needsReview: true })).body.total, 0);
});

test('AUTH-06 : la révision exige une session', async () => {
  assert.equal((await server.request('GET', '/reviews')).status, 401);
  assert.equal((await server.request('POST', '/reviews', { body: { wordId: 1, known: true } })).status, 401);
});

test('SEC-02 : une réponse ou un filtre invalide est refusé', async () => {
  const { id } = await save(alice, 1);
  for (const body of [{}, { wordId: id }, { known: true }, { wordId: id, known: 'true' }, { wordId: 'a', known: true }, { wordId: id, known: true, knownCount: 9 }]) {
    assert.equal((await alice('POST', '/reviews', body)).status, 400, JSON.stringify(body));
  }
  for (const params of [{ needsReview: 'oui' }, { tag: 'a'.repeat(31) }]) {
    assert.equal((await draw(alice, params)).status, 400, JSON.stringify(params));
  }
  assert.equal((await draw(alice)).body.words[0].knownCount, 0);
});
