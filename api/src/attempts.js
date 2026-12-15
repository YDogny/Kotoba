const MAX_FAILURES = 10;
const WINDOW_MS = 15 * 60 * 1000;
const MAX_TRACKED = 10_000;

// Limite les essais de mot de passe par adresse. Le compteur est en mémoire : il repart à zéro avec l'API.
export function createAttemptLimiter(now = Date.now) {
  const attempts = new Map(); // adresse → { count, startedAt }

  return {
    // À appeler avant la vérification : des essais simultanés sont ainsi tous comptés.
    tryAttempt(email) {
      let current = attempts.get(email);
      if (!current || now() - current.startedAt >= WINDOW_MS) {
        attempts.delete(email);
        // Une Map conserve l'ordre d'ajout : le premier élément est le plus ancien.
        if (attempts.size >= MAX_TRACKED) attempts.delete(attempts.keys().next().value);
        current = { count: 0, startedAt: now() };
        attempts.set(email, current);
      }
      if (current.count >= MAX_FAILURES) return false;
      current.count += 1;
      return true;
    },
    reset: (email) => { attempts.delete(email); },
  };
}
