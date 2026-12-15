import { after, before, test } from 'node:test';
import assert from 'node:assert/strict';
import { createExampleFinder } from '../src/examples.js';
import { closeDatabase, resetDatabase, startApi } from './helpers.js';

before(resetDatabase);
after(closeDatabase);

const translation = (text, isDirect, extra) => ({ text, is_direct: isDirect, is_unapproved: false, lang: 'fra', license: 'CC BY 2.0 FR', owner: 'Rovo', ...extra });
const sentence = (id, text, translations, extra) => ({ id, text, is_unapproved: false, license: 'CC BY 2.0 FR', owner: 'moxy', translations, ...extra });
const fakeFetch = (data, calls = []) => async (url) => {
  calls.push(new URL(url));
  return Response.json({ data });
};

test('EX-01 : au plus 2 exemples, phrase japonaise et traduction française', async () => {
  const calls = [];
  const data = Array.from({ length: 8 }, (_, i) => sentence(i + 1, `猫${i}`, [translation(`Chat ${i}`, true)]));
  const examples = await createExampleFinder(fakeFetch(data, calls))('猫');
  assert.equal(examples.length, 2);
  assert.deepEqual(examples[0], {
    tatoebaId: 1, japanese: '猫0', japaneseAuthor: 'moxy', french: 'Chat 0', frenchAuthor: 'Rovo',
  });
  assert.equal(calls[0].searchParams.get('lang'), 'jpn');
  assert.equal(calls[0].searchParams.get('trans:lang'), 'fra');
  assert.match(calls[0].searchParams.get('q'), /猫/);
});

test('EX-02 : les traductions directes passent en premier', async () => {
  const examples = await createExampleFinder(fakeFetch([
    sentence(1, '猫だ', [translation('Indirecte', false)]),
    sentence(2, '猫です', [translation('Indirecte', false), translation('Directe', true)]),
  ]))('猫');
  assert.deepEqual(examples.map((example) => example.french), ['Directe', 'Indirecte']);
});

test('EX-01 : les phrases non approuvées ou sans traduction sont écartées', async () => {
  const examples = await createExampleFinder(fakeFetch([
    sentence(1, 'A猫', [translation('x', true)], { is_unapproved: true }),
    sentence(2, 'B猫', []),
    sentence(3, 'C猫', [translation('x', true, { is_unapproved: true })]),
    sentence(4, 'D猫', [translation('ok', true)]),
  ]))('猫');
  assert.deepEqual(examples.map((example) => example.tatoebaId), [4]);
});

test('EX-05 : une licence non réutilisable est écartée, un auteur inconnu est accepté', async () => {
  const examples = await createExampleFinder(fakeFetch([
    sentence(1, 'A猫', [translation('x', true)], { license: 'PROBLEM' }),
    sentence(2, 'B猫', [translation('x', true, { license: 'PROBLEM' })]),
    sentence(3, 'C猫', [translation('ok', true, { license: 'CC0 1.0' })], { owner: null }),
  ]))('猫');
  assert.deepEqual(examples, [{ tatoebaId: 3, japanese: 'C猫', japaneseAuthor: null, french: 'ok', frenchAuthor: 'Rovo' }]);
});

test('EX-01 : la route cherche les exemples de l’écriture principale', async () => {
  const words = [];
  const example = { tatoebaId: 1, japanese: '猫だ', french: 'Un chat.' };
  const server = await startApi({ findExamples: async (word) => { words.push(word); return [example]; } });
  const response = await server.request('GET', '/entries/1/examples');
  assert.equal(response.status, 200);
  assert.deepEqual(response.body, { available: true, examples: [example] });
  assert.deepEqual(words, ['猫']);
  assert.equal((await server.request('GET', '/entries/999/examples')).status, 404);
  assert.equal((await server.request('GET', '/entries/abc/examples')).status, 400);
  await server.close();
});

test('EX-03 : une panne de Tatoeba est signalée sans erreur', async () => {
  const findExamples = createExampleFinder(async () => new Response('', { status: 503 }));
  const server = await startApi({ findExamples });
  const response = await server.request('GET', '/entries/1/examples');
  await server.close();
  assert.equal(response.status, 200);
  assert.deepEqual(response.body, { available: false, examples: [] });
});

test('EX-04 : un succès est mémorisé, pas un échec', async () => {
  let calls = 0;
  const findExamples = createExampleFinder(async () => {
    calls += 1;
    return calls === 1 ? new Response('', { status: 503 }) : Response.json({ data: [sentence(1, '猫だ', [translation('Un chat.', true)])] });
  });
  await assert.rejects(findExamples('猫'));
  assert.deepEqual(await findExamples('猫'), await findExamples('猫'));
  assert.equal(calls, 2);
});
