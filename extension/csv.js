// Export du classeur, lisible dans Excel : points-virgules, et BOM pour reconnaître les caractères japonais.

const COLUMNS = {
  Écriture: (word) => word.written,
  Lecture: (word) => word.reading,
  Rōmaji: (word) => word.romaji,
  Traduction: (word) => word.translation,
  Note: (word) => word.note,
  Étiquettes: (word) => word.tags.join(', '),
  'Ajouté le': (word) => word.createdAt.slice(0, 10),
};

function cell(value) {
  // Excel exécuterait comme une formule un texte commençant par l'un de ces caractères.
  const safe = /^[=+\-@\t\r]/.test(value) ? `'${value}` : value;
  return `"${safe.replaceAll('"', '""')}"`;
}

export function toCsv(words) {
  const rows = [Object.keys(COLUMNS), ...words.map((word) => Object.values(COLUMNS).map((read) => read(word)))];
  return `\uFEFF${rows.map((row) => row.map(cell).join(';')).join('\r\n')}\r\n`;
}
