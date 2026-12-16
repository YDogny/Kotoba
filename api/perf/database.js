import pg from 'pg';

// Ces scripts effacent des données : ils ne doivent jamais viser la base normale.
if (process.env.PGHOST !== 'db-perf') throw new Error('À lancer uniquement sur la base de charge (db-perf).');

const connection = { host: process.env.PGHOST, database: process.env.PGDATABASE };

export const admin = new pg.Pool({ ...connection, user: 'postgres', password: process.env.POSTGRES_PASSWORD, max: 1, idleTimeoutMillis: 0 });
// Même compte et même nombre de connexions (10) que l'API.
export const api = new pg.Pool({ ...connection, user: 'kotoba_api', password: process.env.API_DB_PASSWORD });

export const closeDatabase = () => Promise.all([admin.end(), api.end()]);
