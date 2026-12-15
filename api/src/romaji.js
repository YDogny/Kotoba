// Conversion entre kana et rōmaji, selon la méthode Hepburn.

const ROWS = {
  '': 'あいうえお', k: 'かきくけこ', g: 'がぎぐげご', s: 'さ すせそ', z: 'ざ ずぜぞ', t: 'た  てと', d: 'だ  でど',
  n: 'なにぬねの', h: 'はひ へほ', b: 'ばびぶべぼ', p: 'ぱぴぷぺぽ', m: 'まみむめも', y: 'や ゆ よ', r: 'らりるれろ', w: 'わ   を',
};
const VOWELS = 'aiueo';
const KANA_TO_ROMAJI = new Map(Object.entries({
  し: 'shi', じ: 'ji', ち: 'chi', ぢ: 'ji', つ: 'tsu', づ: 'zu', ふ: 'fu', ん: 'n', ゔ: 'vu', ゐ: 'i', ゑ: 'e',
  ぁ: 'a', ぃ: 'i', ぅ: 'u', ぇ: 'e', ぉ: 'o', ゃ: 'ya', ゅ: 'yu', ょ: 'yo', ゎ: 'wa', ゕ: 'ka', ゖ: 'ke',
  // Combinaisons utilisées surtout pour les mots étrangers.
  ふぁ: 'fa', ふぃ: 'fi', ふぇ: 'fe', ふぉ: 'fo', ふゅ: 'fyu', てぃ: 'ti', でぃ: 'di', とぅ: 'tu', どぅ: 'du', でゅ: 'dyu',
  うぃ: 'wi', うぇ: 'we', うぉ: 'wo', ゔぁ: 'va', ゔぃ: 'vi', ゔぇ: 've', ゔぉ: 'vo', つぁ: 'tsa', つぇ: 'tse', つぉ: 'tso',
  しぇ: 'she', じぇ: 'je', ちぇ: 'che',
  いぇ: 'ye', くぁ: 'kwa', くぃ: 'kwi', くぇ: 'kwe', くぉ: 'kwo', ぐぁ: 'gwa', '・': ' ',
}));
for (const [consonant, kana] of Object.entries(ROWS)) {
  [...kana].forEach((character, index) => {
    if (character !== ' ') KANA_TO_ROMAJI.set(character, consonant + VOWELS[index]);
  });
}
const SMALL_Y = { ゃ: 'a', ゅ: 'u', ょ: 'o' };
for (const [kana, start] of Object.entries({
  き: 'ky', ぎ: 'gy', し: 'sh', じ: 'j', ち: 'ch', ぢ: 'j', に: 'ny', ひ: 'hy', び: 'by', ぴ: 'py', み: 'my', り: 'ry',
})) {
  for (const [small, vowel] of Object.entries(SMALL_Y)) KANA_TO_ROMAJI.set(kana + small, start + vowel);
}

// Un même rōmaji peut correspondre à plusieurs kana : « ji » s'écrit じ ou ぢ.
const ROMAJI_TO_KANA = new Map();
for (const [kana, romaji] of KANA_TO_ROMAJI) {
  if (/^[ぁぃぅぇぉゃゅょゎゕゖゐゑ・]$/.test(kana)) continue;
  ROMAJI_TO_KANA.set(romaji, [...(ROMAJI_TO_KANA.get(romaji) ?? []), kana]);
}

const MACRONS = { a: 'ā', i: 'ī', u: 'ū', e: 'ē', o: 'ō' };
const LONG_VOWELS = { ā: ['a', 'あー'], ī: ['i', 'いー'], ū: ['u', 'うー'], ē: ['e', 'えいー'], ō: ['o', 'うおー'] };
const MAX_CANDIDATES = 64;

const shift = (text, pattern, offset) => text.replace(pattern, (character) => String.fromCharCode(character.charCodeAt(0) + offset));
const toHiragana = (text) => shift(text, /[ァ-ヶ]/g, -0x60);
const toKatakana = (text) => shift(text, /[ぁ-ゖ]/g, 0x60);

// Les voyelles longues suivent les kana (がっこう : gakkou) ; seul ー devient un accent (コーヒー : kōhī).
export function toRomaji(reading) {
  // Dans ces mots, le は final est une particule et se prononce « wa ».
  const kana = toHiragana(reading).replace(/^(こんにち|こんばん|それで|また|あるい|で)は$/, '$1わ');
  let romaji = '';
  let isDoubled = false; // un っ double la consonne suivante
  for (let index = 0; index < kana.length;) {
    const pair = kana.slice(index, index + 2);
    const token = KANA_TO_ROMAJI.has(pair) ? pair : kana[index];
    index += token.length;
    if (token === 'っ') {
      isDoubled = true;
      continue;
    }
    if (token === 'ー') {
      romaji = romaji.replace(/[aiueo]$/, (vowel) => MACRONS[vowel]);
      continue;
    }
    let syllable = KANA_TO_ROMAJI.get(token) ?? token;
    if (token === 'ん' && /^[あいうえおやゆよ]/.test(kana.slice(index))) syllable = "n'";
    if (isDoubled && /^[^aiueon]/.test(syllable)) syllable = (syllable.startsWith('ch') ? 't' : syllable[0]) + syllable;
    isDoubled = false;
    romaji += syllable;
  }
  return romaji;
}

// Lit une syllabe au début du texte : sa longueur et ses écritures possibles en hiragana.
function readSyllable(text, previous) {
  if (/^n(?![aiueoy])/.test(text)) return { length: /^n['’]/.test(text) ? 2 : 1, options: ['ん'] };
  if (/^(tch|([^aiueon])\2)/.test(text)) return { length: 1, options: ['っ'] };
  for (const length of [3, 2, 1]) {
    const kana = ROMAJI_TO_KANA.get(text.slice(0, length));
    if (!kana || text.length < length) continue;
    if (length === 1 && text[0] === previous) return { length, options: [...kana, 'ー'] };
    // Un « wa » final peut être la particule は.
    return { length, options: text === 'wa' ? [...kana, 'は'] : kana };
  }
  return undefined;
}

// Retourne les écritures possibles en kana, ou une liste vide si le texte n'est pas du rōmaji.
export function romajiToKana(text) {
  const romaji = text.normalize('NFC').toLowerCase().replace(/\s+/g, '')
    .replace(/[âîûêô]/g, (vowel) => MACRONS[vowel.normalize('NFD')[0]])
    // Une voyelle longue est lue comme la syllabe courte, suivie de sa marque.
    .replace(/[āīūēō]/g, (vowel) => LONG_VOWELS[vowel][0] + vowel);

  let candidates = [''];
  for (let index = 0; index < romaji.length;) {
    const syllable = romaji[index] in LONG_VOWELS
      ? { length: 1, options: [...LONG_VOWELS[romaji[index]][1]] }
      : readSyllable(romaji.slice(index), romaji[index - 1]);
    if (!syllable) return [];
    // La limite évite qu'un long texte ambigu ne produise un nombre démesuré d'écritures.
    candidates = candidates.flatMap((start) => syllable.options.map((kana) => start + kana)).slice(0, MAX_CANDIDATES);
    index += syllable.length;
  }
  return romaji ? candidates.flatMap((kana) => [kana, toKatakana(kana)]) : [];
}
