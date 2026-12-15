const JAPANESE = /[\p{Script=Hiragana}\p{Script=Katakana}\p{Script=Han}]/u;

export const isJapanese = (text) => JAPANESE.test(text);

const simplify = (text) => text
  .normalize('NFD').replace(/\p{Mn}/gu, '') // accents
  .toLowerCase()
  .replace(/œ/g, 'oe').replace(/æ/g, 'ae')
  .replace(/[’ʼ]/g, "'")
  .replace(/\s+/g, ' ')
  .trim();

// Forme utilisée pour comparer une recherche et un sens du dictionnaire.
// Les précisions entre parenthèses et le « to » des verbes anglais sont ignorés.
export function normalize(text, lang) {
  let result = simplify(text.replace(/\([^)]*\)/g, ' ')) || simplify(text);
  if (lang === 'en') result = result.replace(/^to (?=\S)/, '');
  return result;
}
