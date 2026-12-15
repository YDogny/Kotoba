// Onglet « Classeur » de la fenêtre.

import { deleteWord, getSession, listTags, listWords, updateWord } from './api.js';
import { toCsv } from './csv.js';
import { el, exampleList, japanese, onSubmit, originNotice, readingLine, readWordFields, wordFields } from './ui.js';

const signedOut = document.querySelector('#signed-out');
const content = document.querySelector('#content');
const filters = document.querySelector('#filters');
const exportButton = document.querySelector('#export');
const summary = document.querySelector('#summary');
const words = document.querySelector('#words');

let onSessionLost;

export async function refreshNotebook() {
  const isSignedIn = Boolean(await getSession());
  signedOut.hidden = isSignedIn;
  content.hidden = !isSignedIn;
  if (isSignedIn) await refreshWords();
  else words.replaceChildren();
}

async function refreshTags() {
  const { tags } = await listTags();
  const select = filters.elements.tag;
  const selected = tags.includes(select.value) ? select.value : '';
  select.replaceChildren(new Option('Toutes les étiquettes', ''), ...tags.map((tag) => new Option(tag, tag)));
  select.value = selected;
  select.hidden = tags.length === 0;
}

let lastRequest = 0;
async function refreshWords() {
  lastRequest += 1;
  const request = lastRequest;
  try {
    await refreshTags();
    const q = filters.elements.q.value;
    const tag = filters.elements.tag.value;
    const { words: list } = await listWords({ q, tag });
    if (request !== lastRequest) return; // une recherche plus récente est en cours
    words.replaceChildren(...list.map(wordCard));
    const isEmpty = list.length === 0 && !q && !tag;
    filters.hidden = isEmpty;
    exportButton.hidden = isEmpty;
    if (list.length > 0) summary.textContent = `${list.length} mot${list.length > 1 ? 's' : ''}`;
    else summary.textContent = q || tag ? 'Aucun mot ne correspond.' : 'Votre classeur est vide. Enregistrez un mot depuis l’onglet « Traduire ».';
  } catch (error) {
    if (error.status === 401) return onSessionLost();
    summary.textContent = error.message;
  }
}

function wordCard(word) {
  const edit = el('button', { type: 'button', className: 'quiet', textContent: 'Modifier' });
  const remove = el('button', { type: 'button', className: 'quiet', textContent: 'Supprimer' });
  const card = el('article', { className: 'card' },
    el('div', { className: 'word' },
      japanese('h2', word.written),
      edit, remove),
    readingLine(word.written, [word.reading], [word.romaji]),
    el('p', { className: 'gloss', textContent: word.translation }),
    originNotice(word.translationOrigin),
    word.note && el('p', { className: 'note', textContent: word.note }),
    word.tags.length > 0 && el('ul', { className: 'tags' }, word.tags.map((tag) => el('li', { textContent: tag }))),
    word.examples.length > 0 && el('details', {}, el('summary', { textContent: `Exemples (${word.examples.length})` }), exampleList(word.examples)));

  // Ouvre un formulaire sous le mot. Les deux boutons sont bloqués jusqu'à sa fermeture.
  const openPanel = (fields, submitButton, action) => {
    const setOpen = (isOpen) => { edit.disabled = isOpen; remove.disabled = isOpen; };
    const form = el('form', { className: 'panel' }, fields,
      el('div', { className: 'actions' },
        submitButton,
        el('button', { type: 'button', textContent: 'Annuler', onclick: () => { form.remove(); setOpen(false); } })));
    onSubmit(form, async ({ data }) => {
      await action(data);
      await refreshWords();
    });
    setOpen(true);
    card.append(form);
    form.querySelector('input, button').focus();
  };

  edit.addEventListener('click', () => openPanel(
    wordFields(word),
    el('button', { className: 'primary', textContent: 'Enregistrer' }),
    (data) => updateWord(word.id, readWordFields(data)),
  ));

  remove.addEventListener('click', () => openPanel(
    el('p', { textContent: `Supprimer « ${word.written} » du classeur ?` }),
    el('button', { className: 'danger', textContent: 'Supprimer' }),
    () => deleteWord(word.id).catch((error) => {
      if (error.status !== 404) throw error; // 404 : déjà supprimé ailleurs
    }),
  ));
  return card;
}

// onSessionLost est appelé quand le serveur refuse la session.
export function setupNotebook(options) {
  onSessionLost = options.onSessionLost;
}

filters.addEventListener('submit', (event) => event.preventDefault());
let typingTimer;
filters.elements.q.addEventListener('input', () => {
  clearTimeout(typingTimer);
  typingTimer = setTimeout(refreshWords, 250);
});
filters.elements.tag.addEventListener('change', refreshWords);

// Exporte tout le classeur, même si un filtre est actif.
exportButton.addEventListener('click', async () => {
  try {
    const { words: list } = await listWords({});
    const url = URL.createObjectURL(new Blob([toCsv(list)], { type: 'text/csv' }));
    el('a', { href: url, download: 'classeur-kotoba.csv' }).click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  } catch (error) {
    if (error.status === 401) return onSessionLost();
    summary.textContent = error.message;
  }
});
