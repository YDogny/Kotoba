import { renderAccount } from './account.js';
import { toCsv } from './csv.js';
import { deleteWord, listTags, listWords, updateWord } from './api.js';
import { listenButton } from './speech.js';
import { el, exampleList, japanese, onSubmit, originNotice, readingLine, readWordFields, wordFields } from './ui.js';

const account = document.querySelector('#account');
const content = document.querySelector('#content');
const filters = document.querySelector('#filters');
const summary = document.querySelector('#summary');
const words = document.querySelector('#words');

async function refreshAccount() {
  const isSignedIn = await renderAccount(account, refreshAccount);
  content.hidden = !isSignedIn;
  words.replaceChildren();
  if (isSignedIn) await refreshWords();
}

async function refreshTags() {
  const { tags } = await listTags();
  const select = filters.elements.tag;
  const selected = tags.includes(select.value) ? select.value : '';
  select.replaceChildren(new Option('Toutes', ''), ...tags.map((tag) => new Option(tag, tag)));
  select.value = selected;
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
    if (list.length > 0) summary.textContent = `${list.length} mot${list.length > 1 ? 's' : ''}`;
    else summary.textContent = q || tag ? 'Aucun mot ne correspond.' : 'Votre classeur est vide. Enregistrez un mot depuis la fenêtre de traduction.';
  } catch (error) {
    if (error.status === 401) return refreshAccount();
    summary.textContent = error.message;
  }
}

function wordCard(word) {
  const edit = el('button', { type: 'button', textContent: 'Modifier' });
  const remove = el('button', { type: 'button', textContent: 'Supprimer' });
  const card = el('article', { className: 'card' },
    el('div', { className: 'word' },
      japanese('h2', word.written),
      edit, remove),
    readingLine(word.written, [word.reading], [word.romaji], listenButton(word.reading)),
    el('p', { className: 'gloss', textContent: word.translation }),
    originNotice(word.translationOrigin),
    word.note && el('p', { className: 'note', textContent: word.note }),
    word.tags.length > 0 && el('ul', { className: 'tags' }, word.tags.map((tag) => el('li', { textContent: tag }))),
    word.examples.length > 0 && el('details', {}, el('summary', { textContent: `Exemples (${word.examples.length})` }), exampleList(word.examples)));

  edit.addEventListener('click', () => {
    const form = el('form', { className: 'panel' }, wordFields(word),
      el('div', { className: 'actions' },
        el('button', { className: 'primary', textContent: 'Enregistrer' }),
        el('button', { type: 'button', textContent: 'Annuler', onclick: () => { form.remove(); edit.disabled = false; } })));
    onSubmit(form, async ({ data }) => {
      await updateWord(word.id, readWordFields(data));
      await refreshWords();
    });
    edit.disabled = true;
    card.append(form);
    form.querySelector('input').focus();
  });

  remove.addEventListener('click', async () => {
    if (!window.confirm(`Supprimer « ${word.written} » du classeur ?`)) return;
    try {
      await deleteWord(word.id);
    } catch (error) {
      if (error.status !== 404) { // 404 : déjà supprimé ailleurs
        summary.textContent = error.message;
        return;
      }
    }
    await refreshWords();
  });
  return card;
}

filters.addEventListener('submit', (event) => event.preventDefault());
let typingTimer;
filters.elements.q.addEventListener('input', () => {
  clearTimeout(typingTimer);
  typingTimer = setTimeout(refreshWords, 250);
});
filters.elements.tag.addEventListener('change', refreshWords);

// Exporte tout le classeur, même si un filtre est actif.
document.querySelector('#export').addEventListener('click', async () => {
  try {
    const { words: list } = await listWords({});
    const url = URL.createObjectURL(new Blob([toCsv(list)], { type: 'text/csv' }));
    el('a', { href: url, download: 'classeur-kotoba.csv' }).click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  } catch (error) {
    if (error.status === 401) return refreshAccount();
    summary.textContent = error.message;
  }
});

refreshAccount();
