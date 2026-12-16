import { createHash, randomBytes, scrypt, timingSafeEqual } from 'node:crypto';
import { promisify } from 'node:util';
import { Router } from 'express';
import { z } from 'zod';
import { createAttemptLimiter } from './attempts.js';
import { HttpError, parse } from './validation.js';

const SESSION_DAYS = 7;
const KEY_LENGTH = 64;
const deriveKey = promisify(scrypt);

const passwordSchema = z.string('Indiquez un mot de passe.')
  .min(8, 'Le mot de passe doit contenir au moins 8 caractères.')
  .max(128, 'Le mot de passe est limité à 128 caractères.');

const credentialsSchema = z.object({
  email: z.string('Indiquez une adresse e-mail.').trim().toLowerCase()
    .max(254, 'Adresse e-mail invalide.').pipe(z.email('Adresse e-mail invalide.')),
  password: passwordSchema,
});
// Seuls les nouveaux comptes doivent avoir 12 caractères : les anciens peuvent toujours se connecter.
const registrationSchema = credentialsSchema.extend({
  password: passwordSchema.min(12, 'Choisissez un mot de passe d’au moins 12 caractères.'),
});
const deletionSchema = z.object({ password: passwordSchema });

export async function hashPassword(password) {
  const salt = randomBytes(16);
  const key = await deriveKey(password, salt, KEY_LENGTH);
  return `${salt.toString('hex')}:${key.toString('hex')}`;
}

async function verifyPassword(password, storedHash) {
  const [salt, key] = storedHash.split(':').map((part) => Buffer.from(part, 'hex'));
  return timingSafeEqual(await deriveKey(password, salt, KEY_LENGTH), key);
}

// Comparée quand l'adresse est inconnue, pour que la réponse prenne le même temps.
const DUMMY_HASH = await hashPassword(randomBytes(16).toString('hex'));

const hashToken = (token) => createHash('sha256').update(token).digest();

async function openSession(pool, userId) {
  const token = randomBytes(32).toString('base64url');
  await pool.query(
    'INSERT INTO sessions (token_hash, user_id, expires_at) VALUES ($1, $2, now() + make_interval(days => $3))',
    [hashToken(token), userId, SESSION_DAYS],
  );
  return token;
}

const readToken = (req) => /^Bearer (\S+)$/.exec(req.get('Authorization') ?? '')?.[1];

// Refuse la requête sans session valide, sinon renseigne req.userId.
export const requireSession = (pool) => async (req, res, next) => {
  const token = readToken(req);
  const { rows } = token
    ? await pool.query('SELECT user_id FROM sessions WHERE token_hash = $1 AND expires_at > now()', [hashToken(token)])
    : { rows: [] };
  if (rows.length === 0) throw new HttpError(401, 'Connectez-vous pour accéder à votre classeur.');
  req.userId = rows[0].user_id;
  next();
};

export function authRouter(pool) {
  const router = Router();
  const limiter = createAttemptLimiter();

  // Vérifie un mot de passe en limitant le nombre d'essais. Un compte inconnu suit le même chemin.
  async function checkPassword(email, password, storedHash) {
    if (!limiter.tryAttempt(email)) throw new HttpError(429, 'Trop d’essais. Réessayez dans 15 minutes.');
    const isValid = await verifyPassword(password, storedHash ?? DUMMY_HASH);
    if (!storedHash || !isValid) return false;
    limiter.reset(email);
    return true;
  }

  router.post('/register', async (req, res) => {
    const { email, password } = parse(registrationSchema, req.body);
    const { rows } = await pool.query(
      'INSERT INTO users (email, password_hash) VALUES ($1, $2) ON CONFLICT (email) DO NOTHING RETURNING id',
      [email, await hashPassword(password)],
    );
    if (rows.length === 0) throw new HttpError(409, 'Un compte existe déjà avec cette adresse.');
    res.status(201).json({ email, token: await openSession(pool, rows[0].id) });
  });

  router.post('/login', async (req, res) => {
    const { email, password } = parse(credentialsSchema, req.body);
    const { rows: [user] } = await pool.query('SELECT id, password_hash FROM users WHERE email = $1', [email]);
    if (!(await checkPassword(email, password, user?.password_hash))) {
      throw new HttpError(401, 'Adresse e-mail ou mot de passe incorrect.');
    }
    // Les sessions expirées de cet utilisateur ne servent plus à rien.
    await pool.query('DELETE FROM sessions WHERE user_id = $1 AND expires_at <= now()', [user.id]);
    res.json({ email, token: await openSession(pool, user.id) });
  });

  router.post('/logout', requireSession(pool), async (req, res) => {
    await pool.query('DELETE FROM sessions WHERE token_hash = $1', [hashToken(readToken(req))]);
    res.status(204).end();
  });

  // Les sessions et le classeur sont supprimés en cascade par PostgreSQL.
  router.delete('/account', requireSession(pool), async (req, res) => {
    const { password } = parse(deletionSchema, req.body);
    const { rows: [user] } = await pool.query('SELECT email, password_hash FROM users WHERE id = $1', [req.userId]);
    // 403 et non 401 : la session reste valable.
    if (!(await checkPassword(user.email, password, user.password_hash))) throw new HttpError(403, 'Mot de passe incorrect.');
    await pool.query('DELETE FROM users WHERE id = $1', [req.userId]);
    res.status(204).end();
  });

  return router;
}
