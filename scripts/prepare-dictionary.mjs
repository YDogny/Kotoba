// Convertit les fichiers JSON de jmdict-simplified en fichiers importables par PostgreSQL.
// Usage : node scripts/prepare-dictionary.mjs <jmdict-eng.json> <jmdict-fre.json> <dossier de sortie>
// Procédure complète : docs/DICTIONNAIRE.md

import { readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { gzipSync } from 'node:zlib';
import { normalize } from '../api/src/text.js';

const [englishFile, frenchFile, outputDirectory] = process.argv.slice(2);
if (!outputDirectory) {
  console.error('Usage : node scripts/prepare-dictionary.mjs <jmdict-eng.json> <jmdict-fre.json> <dossier de sortie>');
  process.exit(1);
}

const readWords = (file) => JSON.parse(readFileSync(file, 'utf8')).words;
const english = new Map(readWords(englishFile).map((word) => [word.id, word]));
const french = new Map(readWords(frenchFile).map((word) => [word.id, word]));

const tables = { entries: [], entry_forms: [], senses: [], glosses: [] };

const escape = (value) => String(value)
  .replace(/\\/g, '\\\\').replace(/\t/g, '\\t').replace(/\n/g, '\\n').replace(/\r/g, '\\r');
const add = (table, ...values) => tables[table].push(values.map(escape).join('\t'));

// Écriture principale en premier : le kanji, sauf pour les mots habituellement écrits en kana.
function orderForms(word, usuallyKana) {
  const kanji = word.kanji.map((form) => ({ ...form, kind: 'kanji' }));
  const kana = word.kana.map((form) => ({ ...form, kind: 'kana' }));
  const forms = (usuallyKana ? [...kana, ...kanji] : [...kanji, ...kana])
    .map((form) => ({ ...form, searchOnly: form.tags.includes('sK') || form.tags.includes('sk') }));
  const main = forms.findIndex((form) => !form.searchOnly);
  return [forms[main], ...forms.filter((form, index) => index !== main)];
}

// Les traductions françaises contiennent des doublons et des espaces manquants : « (pop)manger ».
const cleanGloss = (text) => text.replace(/\)(?=[\p{L}\d])/gu, ') ').replace(/\s+/g, ' ').trim();

for (const id of [...new Set([...english.keys(), ...french.keys()])].sort((a, b) => a - b)) {
  const word = english.get(id) ?? french.get(id);
  const usuallyKana = word.sense[0]?.misc.includes('uk') ?? false;

  add('entries', id, [...word.kanji, ...word.kana].some((form) => form.common));
  orderForms(word, usuallyKana).forEach((form, position) => {
    add('entry_forms', id, position, form.kind, form.text, form.searchOnly);
  });

  let sensePosition = 0;
  for (const [lang, source] of [['fr', french.get(id)], ['en', english.get(id)]]) {
    const seen = new Set();
    for (const sense of source?.sense ?? []) {
      const glosses = sense.gloss.map((gloss) => cleanGloss(gloss.text))
        .filter((text) => text && !seen.has(text) && seen.add(text));
      if (glosses.length === 0) continue;
      add('senses', id, sensePosition, lang, `{${sense.partOfSpeech.join(',')}}`);
      glosses.forEach((text, position) => {
        add('glosses', id, sensePosition, position, text, normalize(text, lang));
      });
      sensePosition += 1;
    }
  }
}

for (const [table, rows] of Object.entries(tables)) {
  writeFileSync(join(outputDirectory, `${table}.tsv.gz`), gzipSync(`${rows.join('\n')}\n`, { level: 9 }));
  console.log(`${table} : ${rows.length} lignes`);
}
