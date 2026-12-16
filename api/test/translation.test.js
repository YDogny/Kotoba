import { after, before, test } from 'node:test';
import assert from 'node:assert/strict';
import { createTranslator } from '../src/translate.js';
import { closeDatabase, resetDatabase, startApi } from './helpers.js';

const DICTIONARY = { 'en>fr': { Internet: 'Internet (fr)' }, 'fr>en': { minou: 'cat', toile: 'Internet', zzz: 'zzz' } };
const calls = [];
const translate = async (texts, from, to) => {
  calls.push([from, to, ...texts]);
  return texts.map((text) => DICTIONARY[`${from}>${to}`][text]);
};
let server;
let brokenServer;
const search = (api, q) => api.request('GET', `/search?q=${encodeURIComponent(q)}`);

before(async () => {
  await resetDatabase();
  server = await startApi({ translate });
  brokenServer = await startApi(); // service de traduction en panne
});
after(async () => {
  await Promise.all([server.close(), brokenServer.close()]);
  await closeDatabase();
});

test('IND-01 : une traduction française existante est utilisée sans intermédiaire', async () => {
  calls.length = 0;
  for (const query of ['猫', 'chat']) {
    const { body } = await search(server, query);
    assert.equal(body.results[0].origin, 'direct');
    assert.equal(body.translationAvailable, true);
  }
  assert.deepEqual(calls, []);
});

test('IND-02 : japonais sans français, les sens anglais sont traduits et conservés', async () => {
  const { body } = await search(server, 'インターネット');
  assert.equal(body.results[0].origin, 'indirect');
  assert.deepEqual(body.results[0].senses, [{ partsOfSpeech: ['nom'], glosses: ['Internet (fr)'], english: ['Internet'] }]);
});

test('IND-03 : français introuvable, la recherche passe par l’anglais', async () => {
  const { body } = await search(server, 'toile');
  assert.equal(body.pivot, 'Internet');
  assert.deepEqual(body.results.map((result) => [result.written, result.origin]), [['インターネット', 'indirect']]);
  assert.deepEqual(body.results[0].senses[0].glosses, ['Internet (fr)']);
});

test('IND-03 : le sens français du dictionnaire reste affiché, avec l’origine indirecte', async () => {
  const { body: { results: [cat] } } = await search(server, 'minou');
  assert.equal(cat.written, '猫');
  assert.equal(cat.origin, 'indirect');
  assert.deepEqual(cat.senses, [{ partsOfSpeech: ['nom'], glosses: ['chat'] }]);
});

test('TRAD-08 : une recherche sans résultat renvoie une liste vide', async () => {
  for (const query of ['zzz', '龘']) {
    const { status, body } = await search(server, query);
    assert.equal(status, 200);
    assert.deepEqual(body.results, []);
    assert.equal(body.translationAvailable, true);
  }
});

test('IND-05 : service en panne, les sens anglais restent affichés', async () => {
  const { status, body } = await search(brokenServer, 'インターネット');
  assert.equal(status, 200);
  assert.equal(body.translationAvailable, false);
  assert.equal(body.results[0].origin, 'english');
  assert.deepEqual(body.results[0].senses, [{ partsOfSpeech: ['nom'], glosses: ['Internet'] }]);
});

test('IND-05 : service en panne, une recherche française inconnue renvoie une liste vide', async () => {
  const { status, body } = await search(brokenServer, 'toile');
  assert.equal(status, 200);
  assert.deepEqual(body.results, []);
  assert.equal(body.translationAvailable, false);
});

test('IND-02 : le service reçoit les textes et les langues attendus', async () => {
  let request;
  const translator = createTranslator('http://translate:5000', async (url, options) => {
    request = { url: String(url), body: JSON.parse(options.body) };
    return Response.json({ translatedText: ['chat'] });
  });
  assert.deepEqual(await translator(['cat'], 'en', 'fr'), ['chat']);
  assert.deepEqual(request, {
    url: 'http://translate:5000/translate', body: { q: ['cat'], source: 'en', target: 'fr', format: 'text' },
  });
});

test('IND-05 : une réponse en erreur ou incomplète est traitée comme une panne', async () => {
  for (const response of [() => new Response('', { status: 500 }), () => Response.json({ translatedText: [] })]) {
    await assert.rejects(createTranslator('http://translate:5000', async () => response())(['cat'], 'en', 'fr'));
  }
});

test('IND-05 : un délai dépassé est traité comme une panne', async () => {
  const slowServer = await startApi({ translate: async () => { throw new DOMException('trop long', 'TimeoutError'); } });
  const { status, body } = await search(slowServer, 'インターネット');
  await slowServer.close();
  assert.equal(status, 200);
  assert.equal(body.translationAvailable, false);
});

test('PERF-03 : un texte déjà traduit n’est pas redemandé au service', async () => {
  const requests = [];
  const translator = createTranslator('http://translate:5000', async (url, { body }) => {
    const { q, target } = JSON.parse(body);
    requests.push(q);
    return Response.json({ translatedText: q.map((text) => `${text} (${target})`) });
  });
  assert.deepEqual(await translator(['cat', 'dog'], 'en', 'fr'), ['cat (fr)', 'dog (fr)']);
  // Seul le nouveau texte est envoyé, et l'ordre demandé est conservé.
  assert.deepEqual(await translator(['dog', 'bird', 'cat'], 'en', 'fr'), ['dog (fr)', 'bird (fr)', 'cat (fr)']);
  // Le même texte dans l'autre sens est une autre traduction.
  assert.deepEqual(await translator(['cat'], 'fr', 'en'), ['cat (en)']);
  assert.deepEqual(requests, [['cat', 'dog'], ['bird'], ['cat']]);
});
