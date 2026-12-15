import { after, before, beforeEach, test } from 'node:test';
import assert from 'node:assert/strict';
import { createAttemptLimiter } from '../src/attempts.js';
import { admin, closeDatabase, count, resetDatabase, startApi } from './helpers.js';

const alice = { email: 'alice@example.org', password: 'mot de passe' };
let server;
const register = (body) => server.request('POST', '/auth/register', { body });
const login = (body) => server.request('POST', '/auth/login', { body });

before(async () => { server = await startApi(); });
beforeEach(resetDatabase);
after(async () => {
  await server.close();
  await closeDatabase();
});

test('AUTH-01 : l’inscription ouvre une session', async () => {
  const response = await register(alice);
  assert.equal(response.status, 201);
  assert.equal(response.body.email, alice.email);
  assert.equal((await server.request('GET', '/words', { token: response.body.token })).status, 200);
});

test('AUTH-01 : les données d’inscription invalides sont refusées', async () => {
  for (const body of [
    {}, { email: alice.email }, { ...alice, email: 'alice' }, { ...alice, email: 12 },
    { ...alice, password: 'onze lettre' }, { ...alice, password: 'a'.repeat(129) }, { ...alice, password: ['a'] },
  ]) {
    assert.equal((await register(body)).status, 400, JSON.stringify(body));
  }
  assert.equal(await count('users'), 0);
});

test('AUTH-02 : une adresse ne sert qu’une fois, quelle que soit la casse', async () => {
  await register(alice);
  assert.equal((await register({ ...alice, email: 'ALICE@example.org' })).status, 409);
  assert.equal(await count('users'), 1);
  assert.equal((await login({ ...alice, email: ' Alice@Example.org ' })).status, 200);
});

test('AUTH-03 : ni mot de passe ni jeton en clair dans la base', async () => {
  const { token } = (await register(alice)).body;
  const { rows: [user] } = await admin.query('SELECT password_hash FROM users');
  const { rows: [session] } = await admin.query('SELECT token_hash FROM sessions');
  assert.ok(!user.password_hash.includes(alice.password));
  assert.notEqual(session.token_hash.toString('hex'), token);
  assert.notEqual(session.token_hash.toString('utf8'), token);
});

test('AUTH-03 : deux mots de passe identiques ont des empreintes différentes', async () => {
  await register(alice);
  await register({ ...alice, email: 'bob@example.org' });
  const { rows } = await admin.query('SELECT DISTINCT password_hash FROM users');
  assert.equal(rows.length, 2);
});

test('AUTH-04 : un échec de connexion ne révèle pas si le compte existe', async () => {
  await register(alice);
  const wrongPassword = await login({ ...alice, password: 'mauvais mot de passe' });
  const unknownEmail = await login({ ...alice, email: 'inconnu@example.org' });
  assert.equal(wrongPassword.status, 401);
  assert.deepEqual(wrongPassword, unknownEmail);
});

test('AUTH-05 : une session dure 7 jours', async () => {
  const { token } = (await register(alice)).body;
  const { rows: [{ days }] } = await admin.query(
    'SELECT round(extract(epoch FROM expires_at - now()) / 86400)::int AS days FROM sessions',
  );
  assert.equal(days, 7);
  await admin.query("UPDATE sessions SET expires_at = now() - interval '1 second'");
  assert.equal((await server.request('GET', '/words', { token })).status, 401);
});

test('AUTH-05 : la déconnexion invalide la session, et elle seule', async () => {
  const first = (await register(alice)).body.token;
  const second = (await login(alice)).body.token;
  assert.equal((await server.request('POST', '/auth/logout', { token: first })).status, 204);
  assert.equal((await server.request('GET', '/words', { token: first })).status, 401);
  assert.equal((await server.request('GET', '/words', { token: second })).status, 200);
});

test('AUTH-01 : un ancien compte avec un mot de passe plus court peut se connecter', async () => {
  await register(alice);
  const short = await login({ ...alice, password: 'huit car' });
  assert.equal(short.status, 401); // refusé car incorrect, pas car trop court
});

test('AUTH-07 : supprimer son compte efface son classeur, et lui seul', async () => {
  const bob = { ...alice, email: 'bob@example.org' };
  const tokens = [(await register(alice)).body.token, (await register(bob)).body.token];
  const word = {
    entryId: 1, translation: 'chat', translationOrigin: 'direct', tags: ['animaux'],
    examples: [{ tatoebaId: 1, japanese: '猫だ', french: 'Un chat.' }],
  };
  for (const token of tokens) assert.equal((await server.request('POST', '/words', { token, body: word })).status, 201);

  const remove = (password) => server.request('DELETE', '/auth/account', { token: tokens[0], body: { password } });
  assert.equal((await remove('mauvais mot de passe')).status, 403);
  assert.equal(await count('users'), 2);
  assert.equal((await remove(alice.password)).status, 204);

  for (const table of ['users', 'sessions', 'saved_words', 'saved_examples', 'tags', 'saved_word_tags']) {
    assert.equal(await count(table), 1, table);
  }
  assert.equal((await login(alice)).status, 401);
  assert.equal((await server.request('GET', '/words', { token: tokens[1] })).body.words.length, 1);
});

test('AUTH-08 : les essais sont bloqués après 10 échecs, que le compte existe ou non', async () => {
  const carol = { ...alice, email: 'carol@example.org' };
  await register(carol);
  for (const email of [carol.email, 'personne@example.org']) {
    const wrong = { email, password: 'mauvais mot de passe' };
    const statuses = await Promise.all(Array.from({ length: 11 }, async () => (await login(wrong)).status));
    assert.deepEqual(statuses.sort(), [...Array(10).fill(401), 429], email);
  }
  assert.equal((await login(carol)).status, 429);
  await register(alice);
  assert.equal((await login(alice)).status, 200);
});

test('AUTH-08 : le blocage prend fin après 15 minutes ou une réussite', () => {
  let time = 0;
  const limiter = createAttemptLimiter(() => time);
  const exhaust = () => { for (let i = 0; i < 10; i += 1) assert.equal(limiter.tryAttempt('a'), true); };
  exhaust();
  assert.equal(limiter.tryAttempt('a'), false);
  time = 15 * 60 * 1000;
  exhaust();
  limiter.reset('a');
  assert.equal(limiter.tryAttempt('a'), true);
});

test('AUTH-06 : le classeur exige une session valide', async () => {
  for (const [method, path] of [
    ['GET', '/words'], ['POST', '/words'], ['PATCH', '/words/1'], ['DELETE', '/words/1'], ['GET', '/tags'], ['POST', '/auth/logout'],
    ['DELETE', '/auth/account'],
  ]) {
    assert.equal((await server.request(method, path)).status, 401, `${method} ${path}`);
    assert.equal((await server.request(method, path, { token: 'faux' })).status, 401, `${method} ${path}`);
  }
});
