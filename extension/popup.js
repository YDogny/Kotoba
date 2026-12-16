import { renderAccount } from './account.js';
import { getExamples, getSession, saveWord, search } from './api.js';
import { refreshNotebook, setupNotebook } from './notebook.js';
import { refreshReview, setupReview } from './review.js';
import { el, exampleList, japanese, onSubmit, originNotice, readingLine, readWordFields, wordFields } from './ui.js';

const VISIBLE_RESULTS = 5;

const account = document.querySelector('#account');
const accountButton = document.querySelector('#toggle-account');
const results = document.querySelector('#results');

// Le compte prend la place de l'onglet affiché, qui revient tel quel à la fermeture (voir style.css).
function showAccount(isVisible) {
  account.hidden = !isVisible;
  accountButton.setAttribute('aria-expanded', String(isVisible));
}

async function refreshAccount() {
  const isSignedIn = await renderAccount(account, refreshAccount);
  if (isSignedIn) showAccount(false);
  await Promise.all([refreshNotebook(), refreshReview()]);
}

// Affiche le formulaire de connexion, prêt à être rempli.
async function askSignIn() {
  await refreshAccount();
  showAccount(true);
  window.scrollTo(0, 0);
  account.querySelector('input')?.focus();
}

const tabs = document.querySelectorAll('[data-view]');

// Change d'onglet sans perdre les résultats affichés.
function showView(name) {
  showAccount(false);
  for (const tab of tabs) {
    const isCurrent = tab.dataset.view === name;
    document.getElementById(tab.dataset.view).hidden = !isCurrent;
    if (isCurrent) tab.setAttribute('aria-current', 'page');
    else tab.removeAttribute('aria-current');
  }
  window.scrollTo(0, 0);
  if (name === 'notebook') refreshNotebook();
  if (name === 'review') refreshReview();
}

const senseItem = (sense) => el('li', {},
  el('div', { className: 'sense' },
    el('p', { className: 'gloss', textContent: sense.glosses.join(', ') }),
    sense.partsOfSpeech.length > 0 && el('p', { className: 'detail', textContent: sense.partsOfSpeech.join(', ') })),
  sense.english && el('p', { className: 'detail', textContent: `Anglais : ${sense.english.join(', ')}` }));

function resultCard(result) {
  const { id, written, readings, romaji, otherForms, origin, senses } = result;

  // Les exemples ne sont demandés qu'une fois, à l'ouverture ou à l'enregistrement.
  let pendingExamples;
  const loadExamples = () => { pendingExamples ??= getExamples(id); return pendingExamples; };

  const examples = el('details', {}, el('summary', { textContent: 'Exemples' }));
  examples.addEventListener('toggle', async () => {
    const message = el('p', { className: 'message', role: 'status', textContent: 'Recherche d’exemples…' });
    examples.append(message);
    try {
      const { available, examples: list } = await loadExamples();
      if (!available) pendingExamples = undefined; // permet un nouvel essai
      if (list.length > 0) message.replaceWith(exampleList(list));
      else message.textContent = available ? 'Aucun exemple traduit en français.' : 'Exemples indisponibles pour le moment.';
    } catch (error) {
      pendingExamples = undefined;
      message.textContent = error.message;
    }
  }, { once: true });

  const save = el('button', { type: 'button', className: 'quiet', textContent: 'Enregistrer' });
  const card = el('article', { className: 'card' },
    el('div', { className: 'word' },
      japanese('h2', written),
      save),
    readingLine(written, readings, romaji),
    otherForms.length > 0 && el('p', { className: 'detail' }, 'Autres écritures : ', japanese('span', otherForms.join('、'))),
    originNotice(origin),
    el('ol', { className: 'senses' }, senses.map(senseItem)),
    examples);

  save.addEventListener('click', async () => {
    if (!(await getSession())) {
      await askSignIn();
      return;
    }
    loadExamples().catch(() => { pendingExamples = undefined; });
    const translation = senses.slice(0, 3).map((sense) => sense.glosses.join(', ')).join(' ; ').slice(0, 500);
    const form = el('form', { className: 'panel' }, wordFields({ translation }),
      el('div', { className: 'actions' }, el('button', { className: 'primary', textContent: 'Ajouter au classeur' })));
    onSubmit(form, async ({ data, show }) => {
      show('Enregistrement avec les exemples…');
      const found = await loadExamples().catch(() => ({ examples: [] }));
      await saveWord({ entryId: id, translationOrigin: origin, examples: found.examples, ...readWordFields(data) });
      save.textContent = 'Enregistré';
      form.replaceWith(el('p', { className: 'message', role: 'status', textContent: 'Mot ajouté au classeur.' }));
    });
    save.disabled = true;
    card.append(form);
    form.querySelector('input').focus();
  });
  return card;
}

// Affiche les premiers résultats, et les suivants à la demande.
function showResults(list) {
  const hidden = list.slice(VISIBLE_RESULTS);
  results.replaceChildren(...list.slice(0, VISIBLE_RESULTS).map(resultCard));
  if (hidden.length === 0) return;
  const more = el('button', { type: 'button', className: 'more', textContent: `Voir plus (${hidden.length})` });
  more.addEventListener('click', () => {
    const cards = hidden.map(resultCard);
    more.replaceWith(...cards);
    cards[0].querySelector('button').focus(); // le bouton « Voir plus » a disparu
  });
  results.append(more);
}

function emptyMessage({ translationAvailable }) {
  return translationAvailable
    ? 'Aucun résultat. Essayez la forme du dictionnaire : « manger », 食べる.'
    : 'Aucun résultat direct, et la traduction par l’anglais est indisponible pour le moment.';
}

onSubmit(document.querySelector('#search'), async ({ data, show }) => {
  results.replaceChildren();
  show('Recherche…');
  const response = await search(data.get('q'));
  show(response.pivot && response.results.length > 0 ? `Recherche passée par l’anglais : « ${response.pivot} ».` : '');
  if (response.results.length === 0) show(emptyMessage(response));
  showResults(response.results);
});

document.querySelector('#version').textContent = `v${chrome.runtime.getManifest().version}`;
accountButton.addEventListener('click', () => showAccount(account.hidden));
document.querySelectorAll('[data-sign-in]').forEach((button) => button.addEventListener('click', askSignIn));
tabs.forEach((tab) => tab.addEventListener('click', () => showView(tab.dataset.view)));

setupNotebook({ onSessionLost: refreshAccount });
setupReview({ onSessionLost: refreshAccount });

refreshAccount();

// Recherche demandée par un clic droit sur un texte, voir background.js.
const requested = new URLSearchParams(window.location.search).get('q');
if (requested) {
  const form = document.querySelector('#search');
  form.elements.q.value = requested;
  form.requestSubmit();
}
