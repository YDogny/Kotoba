import { after, before, beforeEach, test } from 'node:test';
import assert from 'node:assert/strict';
import { createWord } from '../src/words.js';
import { admin, api, closeDatabase, count, resetDatabase, startApi } from './helpers.js';

const CAT = {
  entryId: 1,
  translation: 'chat',
  translationOrigin: 'direct',
  note: 'Vu dans un manga',
  tags: ['animaux', 'facile'],
  examples: [
    { tatoebaId: 10, japanese: '猫だ', japaneseAuthor: 'moxy', french: 'Un chat.', frenchAuthor: 'Rovo' },
    { tatoebaId: 11, japanese: '猫が好き', japaneseAuthor: null, french: 'J’aime les chats.', frenchAuthor: null },
  ],
};
const SCHOOL = { entryId: 3, translation: 'école', translationOrigin: 'direct', tags: ['facile'] };
const INTERNET = { entryId: 4, translation: 'Internet', translationOrigin: 'indirect' };

let server;
let alice;
let bob;

// Client lié au compte d'un utilisateur.
async function signUp(email) {
  const { body: { token } } = await server.request('POST', '/auth/register', { body: { email, password: 'mot de passe' } });
  return (method, path, body) => server.request(method, path, { token, body });
}

const written = (response) => response.body.words.map((word) => word.written);
const list = (client, params = {}) => client('GET', `/words?${new URLSearchParams(params)}`);

before(async () => { server = await startApi(); });
beforeEach(async () => {
  await resetDatabase();
  alice = await signUp('alice@example.org');
  bob = await signUp('bob@example.org');
});
after(async () => {
  await server.close();
  await closeDatabase();
});

test('CLAS-01 : un mot est enregistré avec toutes ses informations', async () => {
  const created = await alice('POST', '/words', CAT);
  assert.equal(created.status, 201);
  const { id, createdAt, ...word } = created.body;
  assert.ok(Number.isInteger(id));
  assert.ok(!Number.isNaN(Date.parse(createdAt)));
  assert.deepEqual(word, { ...CAT, written: '猫', reading: 'ねこ', romaji: 'neko' });
  assert.deepEqual((await list(alice)).body.words, [created.body]);
});

test('CLAS-01 : note, étiquettes et exemples sont facultatifs', async () => {
  const { status, body } = await alice('POST', '/words', INTERNET);
  assert.equal(status, 201);
  assert.equal(body.note, '');
  assert.deepEqual(body.tags, []);
  assert.deepEqual(body.examples, []);
  assert.equal(body.translationOrigin, 'indirect');
});

test('CLAS-02 : si une écriture échoue, aucune n’est conservée', async () => {
  const { rows: [user] } = await admin.query("SELECT id FROM users WHERE email = 'alice@example.org'");
  // Appel direct, sans la validation de l'API : PostgreSQL refuse le second exemple,
  // alors que le mot et le premier exemple ont déjà été écrits.
  const broken = { ...CAT, examples: [CAT.examples[0], { ...CAT.examples[1], french: '' }] };
  await assert.rejects(createWord(api, user.id, broken), { constraint: 'saved_examples_french_check' });

  for (const table of ['saved_words', 'saved_examples', 'tags', 'saved_word_tags']) {
    assert.equal(await count(table), 0, table);
  }
  // L'utilisateur peut recommencer sans être bloqué par un doublon.
  assert.equal((await alice('POST', '/words', CAT)).status, 201);
});

test('CLAS-03 : un mot déjà enregistré est refusé', async () => {
  await alice('POST', '/words', CAT);
  assert.equal((await alice('POST', '/words', { ...CAT, translation: 'matou', tags: ['nouveau'] })).status, 409);
  assert.equal((await bob('POST', '/words', CAT)).status, 201);
  assert.deepEqual((await alice('GET', '/tags')).body.tags, ['animaux', 'facile']);
});

test('CLAS-01 : un mot absent du dictionnaire est refusé', async () => {
  assert.equal((await alice('POST', '/words', { ...CAT, entryId: 999 })).status, 404);
  assert.equal(await count('saved_words'), 0);
});

test('CLAS-04 : les mots les plus récents viennent en premier', async () => {
  for (const word of [CAT, SCHOOL, INTERNET]) await alice('POST', '/words', word);
  assert.deepEqual(written(await list(alice)), ['インターネット', '学校', '猫']);
});

test('CLAS-05 : la recherche porte sur écriture, lecture, traduction et note', async () => {
  for (const word of [CAT, SCHOOL]) await alice('POST', '/words', word);
  for (const q of ['猫', 'ねこ', 'neko', 'ne', 'CHAT', 'manga']) {
    assert.deepEqual(written(await list(alice, { q })), ['猫'], q);
  }
  for (const q of ['%', '_', 'absent']) {
    assert.deepEqual(written(await list(alice, { q })), [], q);
  }
});

test('CLAS-06 : le filtre par étiquette se combine avec la recherche', async () => {
  for (const word of [CAT, SCHOOL, INTERNET]) await alice('POST', '/words', word);
  assert.deepEqual(written(await list(alice, { tag: 'facile' })), ['学校', '猫']);
  assert.deepEqual(written(await list(alice, { tag: 'facile', q: 'école' })), ['学校']);
  // Le filtre ne masque pas les autres étiquettes du mot.
  assert.deepEqual((await list(alice, { tag: 'animaux' })).body.words[0].tags, ['animaux', 'facile']);
});

test('CLAS-14 : le classeur est découpé en pages, sans oubli ni doublon', async () => {
  for (const entryId of [1, 2, 3, 4, 5]) await alice('POST', '/words', { ...SCHOOL, entryId });
  await bob('POST', '/words', CAT);
  // Des dates identiques ne doivent pas rendre l'ordre incertain.
  await admin.query('UPDATE saved_words SET created_at = now()');
  const { body: all } = await list(alice);
  assert.deepEqual([all.total, all.page, all.words.length], [5, 1, 5]);

  const pages = [];
  for (const page of [1, 2, 3]) pages.push((await list(alice, { page, size: 2 })).body);
  assert.deepEqual(pages.map(({ total, page, words }) => [total, page, words.length]), [[5, 1, 2], [5, 2, 2], [5, 3, 1]]);
  assert.deepEqual(pages.flatMap(({ words }) => words), all.words);
});

test('CLAS-14 : une page trop grande est ramenée à la dernière', async () => {
  assert.deepEqual((await list(alice, { page: 9 })).body, { words: [], total: 0, page: 1 });
  for (const word of [CAT, SCHOOL, INTERNET]) await alice('POST', '/words', word);
  const { body } = await list(alice, { page: 9, size: 2 });
  assert.deepEqual([body.total, body.page, written({ body })], [3, 2, ['猫']]);
});

test('CLAS-14 : le total et les pages tiennent compte des filtres', async () => {
  for (const word of [CAT, SCHOOL, INTERNET]) await alice('POST', '/words', word);
  const { body } = await list(alice, { tag: 'facile', size: 1, page: 2 });
  assert.deepEqual([body.total, body.page, written({ body })], [2, 2, ['猫']]);
});

test('CLAS-14 : une page ou une taille invalide est refusée', async () => {
  for (const params of [{ page: 0 }, { page: -1 }, { page: 1.5 }, { page: 'a' }, { page: 2 ** 40 }, { size: 0 }, { size: 1001 }, { size: '' }]) {
    assert.equal((await list(alice, params)).status, 400, JSON.stringify(params));
  }
});

test('CLAS-07 : une modification partielle laisse le reste intact', async () => {
  const { body: word } = await alice('POST', '/words', CAT);
  const note = await alice('PATCH', `/words/${word.id}`, { note: 'Nouvelle note' });
  assert.equal(note.status, 200);
  assert.deepEqual(note.body, { ...word, note: 'Nouvelle note' });

  const tags = await alice('PATCH', `/words/${word.id}`, { tags: ['animaux', 'révisé'], translation: 'matou' });
  assert.deepEqual(tags.body, { ...word, note: 'Nouvelle note', translation: 'matou', tags: ['animaux', 'révisé'] });
  assert.deepEqual((await list(alice)).body.words, [tags.body]);
});

test('CLAS-08 : supprimer un mot supprime ses exemples et ses liens', async () => {
  const { body: { id } } = await alice('POST', '/words', CAT);
  assert.equal((await alice('DELETE', `/words/${id}`)).status, 204);
  assert.equal((await alice('DELETE', `/words/${id}`)).status, 404);
  for (const table of ['saved_words', 'saved_examples', 'saved_word_tags']) assert.equal(await count(table), 0, table);
});

test('CLAS-09 : le classeur d’un autre utilisateur est inaccessible', async () => {
  const { body: word } = await alice('POST', '/words', CAT);
  assert.deepEqual((await list(bob)).body.words, []);
  assert.deepEqual((await bob('GET', '/tags')).body.tags, []);
  assert.equal((await bob('PATCH', `/words/${word.id}`, { note: 'piraté', tags: ['piraté'] })).status, 404);
  assert.equal((await bob('DELETE', `/words/${word.id}`)).status, 404);
  assert.deepEqual((await list(alice)).body.words, [word]);
});

test('CLAS-10 : une étiquette inutilisée n’est plus proposée', async () => {
  const { body: { id } } = await alice('POST', '/words', CAT);
  await alice('PATCH', `/words/${id}`, { tags: ['facile'] });
  assert.deepEqual((await alice('GET', '/tags')).body.tags, ['facile']);
});

test('SEC-02 : les données invalides sont refusées et la base reste inchangée', async () => {
  const { body: word } = await alice('POST', '/words', SCHOOL);
  for (const change of [
    { entryId: '1' }, { entryId: 1.5 }, { entryId: 2 ** 40 }, { translation: '' }, { translation: '   ' },
    { translation: 'a'.repeat(501) }, { translationOrigin: 'magie' }, { note: 'a'.repeat(2001) }, { note: null },
    { tags: 'animaux' }, { tags: [''] }, { tags: ['a'.repeat(31)] }, { tags: Array.from({ length: 11 }, (_, i) => `t${i}`) },
    { examples: [{ japanese: '猫' }] }, { examples: Array(3).fill(CAT.examples[0]) }, { note: 'a\u0000b' },
  ]) {
    assert.equal((await alice('POST', '/words', { ...CAT, ...change })).status, 400, JSON.stringify(change).slice(0, 80));
  }
  for (const body of [{}, { translation: '' }, { tags: [1] }, { entryId: 2 }]) {
    assert.equal((await alice('PATCH', `/words/${word.id}`, body)).status, 400, JSON.stringify(body));
  }
  assert.equal((await alice('DELETE', '/words/abc')).status, 400);
  assert.deepEqual((await list(alice)).body.words, [word]);
});

test('SEC-03 : une injection SQL est enregistrée comme du texte', async () => {
  const note = "'); DELETE FROM saved_words; --";
  const created = await alice('POST', '/words', { ...CAT, note, tags: ["'; DROP TABLE tags; --"] });
  assert.equal(created.status, 201);
  await list(alice, { q: "' OR 1=1 --", tag: "' OR 1=1 --" });
  const { words } = (await list(alice)).body;
  assert.equal(words.length, 1);
  assert.equal(words[0].note, note);
});
