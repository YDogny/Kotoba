import { renderAccount } from './account.js';
import { getExamples, getSession, saveWord, search } from './api.js';
import { el, exampleList, japanese, onSubmit, originNotice, readWordFields, wordFields } from './ui.js';

const account = document.querySelector('#account');
const accountButton = document.querySelector('#toggle-account');
const results = document.querySelector('#results');

function showAccount(isVisible) {
  account.hidden = !isVisible;
  accountButton.setAttribute('aria-expanded', String(isVisible));
}

async function refreshAccount() {
  const isSignedIn = await renderAccount(account, refreshAccount);
  if (isSignedIn) showAccount(false);
}

const senseItem = (sense) => el('li', {},
  el('p', { className: 'gloss', textContent: sense.glosses.join(', ') }),
  sense.english && el('p', { className: 'detail', textContent: `Anglais : ${sense.english.join(', ')}` }),
  sense.partsOfSpeech.length > 0 && el('p', { className: 'detail', textContent: sense.partsOfSpeech.join(', ') }));

function resultCard(result) {
  const { id, written, readings, otherForms, origin, senses } = result;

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

  const save = el('button', { type: 'button', textContent: 'Enregistrer' });
  const card = el('article', { className: 'card' },
    el('div', { className: 'word' },
      japanese('h2', written),
      readings.some((reading) => reading !== written) && japanese('p', readings.join('、'), 'reading'),
      save),
    otherForms.length > 0 && el('p', { className: 'detail' }, 'Autres écritures : ', japanese('span', otherForms.join('、'))),
    originNotice(origin),
    el('ol', { className: 'senses' }, senses.map(senseItem)),
    examples);

  save.addEventListener('click', async () => {
    if (!(await getSession())) {
      await refreshAccount();
      showAccount(true);
      account.querySelector('input')?.focus();
      account.scrollIntoView();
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
  results.replaceChildren(...response.results.map(resultCard));
});

accountButton.addEventListener('click', () => showAccount(account.hidden));
document.querySelector('#open-notebook').addEventListener('click', async () => {
  await chrome.tabs.create({ url: chrome.runtime.getURL('notebook.html') });
  window.close();
});

refreshAccount();
