const TIMEOUT_MS = 10_000;

// Retourne la fonction qui traduit une liste de textes avec LibreTranslate.
export function createTranslator(baseUrl, fetch = globalThis.fetch) {
  return async function translate(texts, from, to) {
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
  };
}
