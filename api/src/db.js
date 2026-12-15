// Exécute plusieurs écritures comme un tout : elles réussissent ensemble ou sont toutes annulées.
export async function withTransaction(pool, work) {
  const client = await pool.connect();
  let failure;
  try {
    await client.query('BEGIN');
    const result = await work(client);
    await client.query('COMMIT');
    return result;
  } catch (error) {
    await client.query('ROLLBACK').catch((rollbackError) => { failure = rollbackError; });
    throw error;
  } finally {
    // Si l'annulation a échoué, la connexion est dans un état inconnu : elle est fermée.
    client.release(failure);
  }
}
