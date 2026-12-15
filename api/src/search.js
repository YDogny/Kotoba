import { labelPartsOfSpeech } from './partsOfSpeech.js';
import { romajiToKana, toRomaji } from './romaji.js';
import { isJapanese, normalize } from './text.js';

const MAX_RESULTS = 20;
const MAX_TRANSLATED_SENSES = 3;

// Ordre commun : correspondance exacte, mot courant, texte le plus court, sens le plus important.
const RANKING = 'ORDER BY is_exact DESC, is_common DESC, length, position, entry_id LIMIT $2';

async function findByForm(pool, text) {
  const { rows } = await pool.query(
    `SELECT entry_id, is_common, bool_or(text = $1) AS is_exact, min(length(text)) AS length, min(position) AS position
     FROM entry_forms JOIN entries ON entries.id = entry_id
     WHERE text ^@ $1
     GROUP BY entry_id, is_common ${RANKING}`,
    [text, MAX_RESULTS],
  );
  return rows.map((row) => row.entry_id);
}

// Mots dont la lecture est exactement l'une des écritures en kana données.
async function findByReading(pool, kana) {
  if (kana.length === 0) return [];
  const { rows } = await pool.query(
    `SELECT entry_id, is_common, true AS is_exact, min(length(text)) AS length, min(position) AS position
     FROM entry_forms JOIN entries ON entries.id = entry_id
     WHERE text = ANY($1)
     GROUP BY entry_id, is_common ${RANKING}`,
    [kana, MAX_RESULTS],
  );
  return rows.map((row) => row.entry_id);
}

async function findByGloss(pool, text, lang) {
  const { rows } = await pool.query(
    `SELECT entries.id AS entry_id, is_common, bool_or(search_text = $1) AS is_exact, min(length(glosses.text)) AS length,
       min(sense_position * 100 + glosses.position) AS position
     FROM glosses
     JOIN senses ON senses.entry_id = glosses.entry_id AND senses.position = sense_position
     JOIN entries ON entries.id = glosses.entry_id
     WHERE search_text ^@ $1 AND lang = $3
     GROUP BY entries.id ${RANKING}`,
    [normalize(text, lang), MAX_RESULTS, lang],
  );
  return rows;
}

// Le texte peut être du français ou du rōmaji : « ame » correspond à « âme » et à 雨.
// Ordre : mot français exact, lecture japonaise exacte, puis débuts de texte français.
async function findByLatinText(pool, text) {
  const french = await findByGloss(pool, text, 'fr');
  const ids = (isExact) => french.filter((row) => row.is_exact === isExact).map((row) => row.entry_id);
  const japanese = await findByReading(pool, romajiToKana(text));
  return [...new Set([...ids(true), ...japanese, ...ids(false)])].slice(0, MAX_RESULTS);
}

async function loadEntries(pool, ids) {
  const { rows } = await pool.query(
    `SELECT id, is_common,
       (SELECT json_agg(json_build_object('kind', kind, 'text', text) ORDER BY position)
        FROM entry_forms WHERE entry_id = id AND NOT is_search_only) AS forms,
       (SELECT json_agg(json_build_object('lang', lang, 'partsOfSpeech', parts_of_speech, 'glosses',
          (SELECT json_agg(text ORDER BY glosses.position) FROM glosses
           WHERE glosses.entry_id = id AND sense_position = senses.position)) ORDER BY senses.position)
        FROM senses WHERE senses.entry_id = id) AS senses
     FROM entries WHERE id = ANY($1) ORDER BY array_position($1, id)`,
    [ids],
  );
  return rows;
}

function toResult({ id, is_common: isCommon, forms, senses }) {
  const [main, ...others] = forms;
  const readings = forms.filter((form) => form.kind === 'kana').map((form) => form.text);
  const french = senses.filter((sense) => sense.lang === 'fr');
  return {
    id,
    isCommon,
    written: main.text,
    otherForms: others.filter((form) => form.kind === 'kanji').map((form) => form.text),
    readings,
    romaji: [...new Set(readings.map(toRomaji))],
    origin: french.length > 0 ? 'direct' : 'english',
    senses: (french.length > 0 ? french : senses).map(({ partsOfSpeech, glosses }) => ({
      partsOfSpeech: labelPartsOfSpeech(partsOfSpeech), glosses,
    })),
  };
}

// Traduit en français les résultats qui n'ont que des sens anglais. Pour rester rapide,
// seule la première traduction de chacun des premiers sens est demandée au service.
async function translateEnglishResults(results, translate) {
  const pending = results.filter((result) => result.origin === 'english');
  if (pending.length === 0) return results;

  const firstGloss = (sense) => sense.glosses[0].replace(/\([^)]*\)/g, '').trim() || sense.glosses[0];
  const keptSenses = (result) => result.senses.slice(0, MAX_TRANSLATED_SENSES);
  const texts = [...new Set(pending.flatMap(keptSenses).map(firstGloss))];
  const translated = await translate(texts, 'en', 'fr');
  const french = new Map(texts.map((text, index) => [text, translated[index]]));

  return results.map((result) => (result.origin !== 'english' ? result : {
    ...result,
    origin: 'indirect',
    senses: keptSenses(result).map((sense) => ({
      ...sense, glosses: [french.get(firstGloss(sense))], english: sense.glosses,
    })),
  }));
}

class TranslationUnavailable extends Error {}

export async function search(pool, translateTexts, text) {
  const translate = (...args) => translateTexts(...args).catch((error) => { throw new TranslationUnavailable(error.message); });
  const query = text.normalize('NFKC').trim();
  const language = isJapanese(query) ? 'ja' : 'fr';
  const load = async (ids) => (await loadEntries(pool, ids)).map(toResult);

  let results = await load(language === 'ja' ? await findByForm(pool, query) : await findByLatinText(pool, query));
  let pivot; // mot anglais utilisé comme intermédiaire
  try {
    if (language === 'fr' && results.length === 0) {
      [pivot] = await translate([query], 'fr', 'en');
      results = await load((await findByGloss(pool, pivot, 'en')).map((row) => row.entry_id));
    }
    results = await translateEnglishResults(results, translate);
    if (pivot) results = results.map((result) => ({ ...result, origin: 'indirect' }));
    return { language, pivot, translationAvailable: true, results };
  } catch (error) {
    if (!(error instanceof TranslationUnavailable)) throw error;
    console.error('Traduction indirecte indisponible :', error.message);
    return { language, pivot, translationAvailable: false, results };
  }
}

// Écriture principale d'un mot, ou undefined s'il n'existe pas.
export async function findWrittenForm(pool, entryId) {
  const { rows } = await pool.query('SELECT text FROM entry_forms WHERE entry_id = $1 AND position = 0', [entryId]);
  return rows[0]?.text;
}
