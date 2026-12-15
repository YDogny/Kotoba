import { z } from 'zod';

export class HttpError extends Error {
  constructor(status, message) {
    super(message);
    this.status = status;
  }
}

// Valide une donnée reçue. En cas d'échec, l'API répond 400 avec le premier problème rencontré.
export function parse(schema, data) {
  const result = schema.safeParse(data);
  if (!result.success) throw new HttpError(400, result.error.issues[0].message);
  return result.data;
}

const MAX_INTEGER = 2 ** 31 - 1; // type integer de PostgreSQL
export const idSchema = z.int('Identifiant invalide.').min(1, 'Identifiant invalide.').max(MAX_INTEGER, 'Identifiant invalide.');
export const idParamSchema = z.string().regex(/^\d{1,10}$/, 'Identifiant invalide.').transform(Number).pipe(idSchema);
