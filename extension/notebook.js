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
const notebook = document.querySelector('#notebook');
const paging = document.querySelector('#paging');
const previousButton = document.querySelector('#previous');
const nextButton = document.querySelector('#next');
const pageSize = document.querySelector('#page-size');

const DEFAULT_SIZE = '20';
const SMALLEST_SIZE = Number(pageSize.options[0].value);
const EXPORT_SIZE = 1000; // maximum accepté par l'API
let page = 1;

let onSessionLost;

export async function refreshNotebook() {
  const isSignedIn = Boolean(await getSession());
  signedOut.hidden = isSignedIn;
  content.hidden = !isSignedIn;
  if (!isSignedIn) words.replaceChildren();
  // Inutile de charger le classeur de quelqu'un qui vient seulement traduire un mot.
  else if (!notebook.hidden) await refreshAll();
}

// Les étiquettes ne changent qu'avec les mots : elles ne sont pas rechargées à chaque frappe.
async function refreshAll() {
  await handleErrors(async () => {
    await refreshTags();
    await loadWords();
  });
}

async function handleErrors(action) {
  try {
    await action();
  } catch (error) {
    if (error.status === 401) await onSessionLost();
    else summary.textContent = error.message;
  }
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
async function loadWords() {
  lastRequest += 1;
  const request = lastRequest;
  const q = filters.elements.q.value;
  const tag = filters.elements.tag.value;
  const response = await listWords({ q, tag, page, size: pageSize.value });
  if (request !== lastRequest) return; // une recherche plus récente est en cours
  const { total } = response;
  page = response.page; // l'API revient à la dernière page si celle demandée n'existe plus
  words.replaceChildren(...response.words.map(wordCard));
  const isEmpty = total === 0 && !q && !tag;
  filters.hidden = isEmpty;
  exportButton.hidden = isEmpty;
  if (total > 0) summary.textContent = `${total.toLocaleString('fr-FR')} mot${total > 1 ? 's' : ''}`;
  else summary.textContent = q || tag ? 'Aucun mot ne correspond.' : 'Votre classeur est vide. Enregistrez un mot depuis l’onglet « Traduire ».';
  showPaging(total);
}

function showPaging(total) {
  const lastPage = Math.max(1, Math.ceil(total / pageSize.value));
  paging.hidden = total <= SMALLEST_SIZE;
  document.querySelector('#page').textContent = `Page ${page} sur ${lastPage}`;
  previousButton.disabled = page === 1;
  nextButton.disabled = page === lastPage;
}

async function showPage(number) {
  page = number;
  await handleErrors(loadWords);
  window.scrollTo(0, 0);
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
      await refreshAll();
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
  typingTimer = setTimeout(() => showPage(1), 250);
});
filters.elements.tag.addEventListener('change', () => showPage(1));
previousButton.addEventListener('click', () => showPage(page - 1));
nextButton.addEventListener('click', () => showPage(page + 1));

pageSize.value = (await chrome.storage.local.get('pageSize')).pageSize ?? DEFAULT_SIZE;
pageSize.addEventListener('change', async () => {
  await chrome.storage.local.set({ pageSize: pageSize.value });
  await showPage(1);
});

async function loadAllWords() {
  const all = [];
  for (let number = 1; ; number += 1) {
    const { words: list, total } = await listWords({ page: number, size: EXPORT_SIZE });
    all.push(...list);
    if (number * EXPORT_SIZE >= total) return all;
  }
}

// Exporte tout le classeur, même si un filtre est actif.
exportButton.addEventListener('click', () => handleErrors(async () => {
  exportButton.disabled = true;
  try {
    const url = URL.createObjectURL(new Blob([toCsv(await loadAllWords())], { type: 'text/csv' }));
    el('a', { href: url, download: 'classeur-kotoba.csv' }).click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  } finally {
    exportButton.disabled = false;
  }
}));
