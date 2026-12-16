// Donne un nouveau mot de passe au compte de démonstration de la base de charge, et l'affiche.

import { randomBytes } from 'node:crypto';
import { hashPassword } from '../src/auth.js';
import { admin, closeDatabase } from './database.js';

const password = randomBytes(9).toString('base64url');
const { rowCount } = await admin.query("UPDATE users SET password_hash = $1 WHERE email = 'demo@example.org'", [await hashPassword(password)]);
console.log(rowCount === 1 ? `demo@example.org / ${password}` : 'Compte absent : lancer d’abord perf/seed.js.');
await closeDatabase();
