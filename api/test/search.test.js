import { after, before, test } from 'node:test';
import assert from 'node:assert/strict';
import { admin, closeDatabase, count, resetDatabase, startApi } from './helpers.js';

let server;
const search = (q) => server.request('GET', `/search?q=${encodeURIComponent(q)}`);
const ids = (response) => response.body.results.map((result) => result.id);

before(async () => {
  await resetDatabase();
  server = await startApi();
});
after(async () => {
  await server.close();
  await closeDatabase();
});

test('TRAD-01 : la langue est détectée à partir des caractères', async () => {
  for (const [query, language] of [['猫', 'ja'], ['ねこ', 'ja'], ['ネコ', 'ja'], ['chat', 'fr'], ['t-shirt シャツ', 'ja']]) {
    assert.equal((await search(query)).body.language, language, query);
  }
});

test('TRAD-02 : un résultat contient écritures, lectures, nature et significations', async () => {
  const { status, body } = await search('子猫');
  assert.equal(status, 200);
  assert.deepEqual(body.results, [{
    id: 5,
    isCommon: false,
    written: '小猫',
    otherForms: ['子猫'],
    readings: ['こねこ'],
    romaji: ['koneko'],
    origin: 'direct',
    senses: [{ partsOfSpeech: ['nom'], glosses: ['chaton'] }],
  }]);
});

test('TRAD-02 : un mot sans kanji est écrit en kana', async () => {
  const [result] = (await search('にゃんこ')).body.results;
  assert.equal(result.written, 'にゃんこ');
  assert.deepEqual(result.readings, ['にゃんこ']);
});

test('TRAD-03 : un mot se trouve par son kanji ou par sa lecture', async () => {
  assert.deepEqual(ids(await search('学校')), [3]);
  assert.deepEqual(ids(await search('がっこう')), [3]);
});

test('TRAD-09 : un mot japonais se trouve par sa lecture exacte en rōmaji', async () => {
  assert.deepEqual(ids(await search('neko')), [1]);
  assert.deepEqual(ids(await search('Gakkou')), [3]);
  assert.deepEqual(ids(await search('mausu')), [7]);
});

test('TRAD-09 : le mot français exact passe avant le rōmaji, qui passe avant les débuts de texte', async () => {
  await admin.query("INSERT INTO entries VALUES (90, true), (91, true), (92, true)");
  await admin.query(`INSERT INTO entry_forms VALUES
    (90, 0, 'kana', 'あめ', false), (91, 0, 'kana', 'たましい', false), (92, 0, 'kana', 'もたらす', false)`);
  await admin.query("INSERT INTO senses SELECT id, 0, 'fr', '{n}' FROM entries WHERE id >= 90");
  await admin.query(`INSERT INTO glosses VALUES
    (90, 0, 0, 'pluie', 'pluie'), (91, 0, 0, 'âme', 'ame'), (92, 0, 0, 'amener', 'amener')`);
  const found = ids(await search('ame'));
  await admin.query('DELETE FROM entries WHERE id >= 90');
  assert.deepEqual(found, [91, 90, 92]);
});

test('TRAD-04 : casse, accents et espaces sont ignorés', async () => {
  for (const query of ['école', 'ECOLE', 'École', '  ecole  ']) {
    assert.deepEqual(ids(await search(query)), [3], query);
  }
});

test('TRAD-05 : exact, puis courant, puis début de texte', async () => {
  // 1 : exact et courant ; 6 : exact et rare ; 5 et 2 : « chaton » et « chat sauvage ».
  const found = ids(await search('chat'));
  assert.deepEqual(found.slice(0, 2), [1, 6]);
  assert.deepEqual(found.slice(2).sort(), [2, 5]);
});

test('TRAD-05 : un sens sans précision passe en premier', async () => {
  assert.deepEqual(ids(await search('souris')), [8, 7]);
});

test('TRAD-07 : une recherche vide ou trop longue est refusée', async () => {
  for (const path of ['/search', '/search?q=', '/search?q=%20%20', `/search?q=${'a'.repeat(101)}`, '/search?q=a&q=b']) {
    assert.equal((await server.request('GET', path)).status, 400, path);
  }
});

test('SEC-03 : une injection SQL est traitée comme du texte', async () => {
  const entriesBefore = await count('entries');
  for (const query of ["'; DROP TABLE entries; --", "chat' OR '1'='1", '%', '_hat', 'ch\\at']) {
    const response = await search(query);
    assert.equal(response.status, 200, query);
    assert.deepEqual(response.body.results, [], query);
  }
  assert.equal(await count('entries'), entriesBefore);
});
