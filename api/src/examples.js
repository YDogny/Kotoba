export const MAX_EXAMPLES = 2;
const MAX_CACHED_WORDS = 500;
const TIMEOUT_MS = 15_000; // Tatoeba met souvent plusieurs secondes à répondre.

async function fetchExamples(fetch, word) {
  const url = new URL('https://api.tatoeba.org/v1/sentences');
  url.search = new URLSearchParams({
    lang: 'jpn', q: `"${word}"`, 'trans:lang': 'fra', sort: 'relevance', limit: '30',
  });
  const response = await fetch(url, { signal: AbortSignal.timeout(TIMEOUT_MS) });
  if (!response.ok) throw new Error(`Tatoeba a répondu ${response.status}`);

  const { data } = await response.json();
  const candidates = data.filter((sentence) => !sentence.is_unapproved).flatMap((sentence) => {
    const translations = sentence.translations.filter(({ lang, is_unapproved }) => lang === 'fra' && !is_unapproved);
    const translation = translations.find(({ is_direct }) => is_direct) ?? translations[0];
    return translation ? [{ sentence, translation }] : [];
  });
  // Le tri est stable : l'ordre de pertinence de Tatoeba est conservé dans chaque groupe.
  return candidates
    .sort((a, b) => Number(b.translation.is_direct) - Number(a.translation.is_direct))
    .slice(0, MAX_EXAMPLES)
    .map(({ sentence, translation }) => ({
      tatoebaId: sentence.id, japanese: sentence.text, french: translation.text,
    }));
}

// Retourne la fonction qui cherche des phrases d'exemple sur Tatoeba, avec mémorisation des résultats.
export function createExampleFinder(fetch = globalThis.fetch) {
  const cache = new Map();

  return async function findExamples(word) {
    if (cache.has(word)) return cache.get(word);
    const examples = await fetchExamples(fetch, word);
    // Une Map conserve l'ordre d'ajout : le premier élément est le plus ancien.
    if (cache.size >= MAX_CACHED_WORDS) cache.delete(cache.keys().next().value);
    cache.set(word, examples);
    return examples;
  };
}
