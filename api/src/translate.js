const TIMEOUT_MS = 10_000;
const MAX_CACHED_TEXTS = 5_000;

// Retourne la fonction qui traduit une liste de textes avec LibreTranslate, avec mémorisation des résultats.
export function createTranslator(baseUrl, fetch = globalThis.fetch) {
  const cache = new Map();

  async function request(texts, from, to) {
    const response = await fetch(new URL('/translate', baseUrl), {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ q: texts, source: from, target: to, format: 'text' }),
      signal: AbortSignal.timeout(TIMEOUT_MS),
    });
    if (!response.ok) throw new Error(`LibreTranslate a répondu ${response.status}`);
    const { translatedText } = await response.json();
    if (translatedText?.length !== texts.length) throw new Error('Réponse incomplète de LibreTranslate');
    return translatedText;
  }

  return async function translate(texts, from, to) {
    const keyOf = (text) => `${from}>${to}:${text}`;
    const known = new Map(texts.map((text) => [text, cache.get(keyOf(text))]));
    const missing = [...known.keys()].filter((text) => known.get(text) === undefined);
    if (missing.length > 0) {
      const translated = await request(missing, from, to);
      missing.forEach((text, index) => {
        known.set(text, translated[index]);
        // Une Map conserve l'ordre d'ajout : le premier élément est le plus ancien.
        if (cache.size >= MAX_CACHED_TEXTS) cache.delete(cache.keys().next().value);
        cache.set(keyOf(text), translated[index]);
      });
    }
    return texts.map((text) => known.get(text));
  };
}
