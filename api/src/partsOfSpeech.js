// Codes grammaticaux de JMdict. Les codes absents, rares ou archaïques ne sont pas affichés.
const LABELS = {
  n: 'nom', 'n-suf': 'suffixe nominal', 'n-pref': 'préfixe nominal', pn: 'pronom', num: 'nombre', ctr: 'compteur',
  vs: 'verbe en する', 'vs-i': 'verbe en する', 'vs-s': 'verbe en する', vk: 'verbe 来る', vz: 'verbe en ずる',
  v1: 'verbe ichidan', 'v1-s': 'verbe ichidan',
  vt: 'transitif', vi: 'intransitif',
  'adj-i': 'adjectif en い', 'adj-ix': 'adjectif en い', 'adj-na': 'adjectif en な', 'adj-no': 'adjectif avec の',
  'adj-f': 'adjectif devant un nom', 'adj-pn': 'adjectif devant un nom', 'adj-t': 'adjectif en たる',
  adv: 'adverbe', 'adv-to': 'adverbe avec と', exp: 'expression', int: 'interjection', conj: 'conjonction',
  prt: 'particule', pref: 'préfixe', suf: 'suffixe', aux: 'auxiliaire', 'aux-v': 'verbe auxiliaire',
  'aux-adj': 'adjectif auxiliaire',
};

const label = (code) => (code.startsWith('v5') ? 'verbe godan' : LABELS[code]);

export const labelPartsOfSpeech = (codes) => [...new Set(codes.map(label).filter(Boolean))];
