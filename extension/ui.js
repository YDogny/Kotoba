// Petits outils d'affichage partagés par la fenêtre de traduction et le classeur.

// Crée un élément. Les textes sont insérés comme du texte, jamais comme du HTML.
export function el(tag, properties = {}, ...children) {
  const element = Object.assign(document.createElement(tag), properties);
  element.append(...children.flat().filter((child) => child !== null && child !== undefined && child !== false));
  return element;
}

export const japanese = (tag, text, className = '') => el(tag, { lang: 'ja', className, textContent: text });

// Lecture en kana, omise si le mot s'écrit déjà ainsi, puis en rōmaji.
export function readingLine(written, readings, romaji, listen) {
  const kana = readings.filter((reading) => reading !== written);
  return el('p', { className: 'reading' },
    kana.length > 0 && japanese('span', kana.join('、')),
    kana.length > 0 && ' · ',
    el('span', { lang: 'ja-Latn', className: 'romaji', textContent: romaji.join(', ') }), ' ', listen);
}

// Exécute l'envoi d'un formulaire : bouton désactivé pendant l'attente, erreur affichée dans le formulaire.
export function onSubmit(form, action) {
  const message = form.appendChild(el('p', { className: 'message', role: 'status' }));
  const show = (text, isError = false) => {
    message.textContent = text;
    message.classList.toggle('error', isError);
  };
  form.addEventListener('submit', async (event) => {
    event.preventDefault();
    const buttons = form.querySelectorAll('button');
    buttons.forEach((button) => { button.disabled = true; });
    show('');
    try {
      await action({ data: new FormData(form), submitter: event.submitter, show });
    } catch (error) {
      show(error.message, true);
    } finally {
      buttons.forEach((button) => { button.disabled = false; });
    }
  });
}

const field = (label, input) => el('label', {}, el('span', { textContent: label }), input);

export const parseTags = (text) => text.split(',').map((tag) => tag.trim()).filter(Boolean);

// Champs communs à l'enregistrement et à la modification d'un mot.
export const wordFields = ({ translation, note = '', tags = [] }) => [
  field('Traduction', el('input', { name: 'translation', value: translation, required: true, maxLength: 500 })),
  field('Note', el('textarea', { name: 'note', value: note, rows: 2, maxLength: 2000 })),
  field('Étiquettes, séparées par des virgules', el('input', { name: 'tags', value: tags.join(', ') })),
];

export const readWordFields = (data) => ({
  translation: data.get('translation'), note: data.get('note'), tags: parseTags(data.get('tags')),
});

export const ORIGIN_LABELS = {
  indirect: 'Traduction indirecte (via l’anglais)',
  english: 'Sens en anglais : traduction française indisponible',
};

export const originNotice = (origin) => ORIGIN_LABELS[origin]
  && el('p', { className: 'origin', textContent: ORIGIN_LABELS[origin] });

// La licence des phrases de Tatoeba impose de citer leurs auteurs.
function exampleItem({ tatoebaId, japanese: sentence, japaneseAuthor, french, frenchAuthor }) {
  const authors = [...new Set([japaneseAuthor, frenchAuthor].filter(Boolean))];
  return el('li', {},
    japanese('p', sentence),
    el('p', { textContent: french }),
    el('p', { className: 'credit' }, authors.length > 0 && `Par ${authors.join(' et ')} · `, el('a', {
      href: `https://tatoeba.org/fr/sentences/show/${tatoebaId}`, target: '_blank', rel: 'noreferrer', textContent: 'Tatoeba',
    })));
}

export const exampleList = (examples) => el('ul', { className: 'examples' }, examples.map(exampleItem));
