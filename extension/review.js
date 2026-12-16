// Onglet « Réviser » de la fenêtre : des cartes à retourner, tirées du classeur.

import { drawReviews, getSession, listTags, sendReview } from './api.js';
import { el, exampleList, japanese, onSubmit, originNotice, readingLine } from './ui.js';

const signedOut = document.querySelector('#review-signed-out');
const setup = document.querySelector('#review-setup');
const session = document.querySelector('#review-session');
const review = document.querySelector('#review');

let onSessionLost;

// Une session en cours est conservée quand on change d'onglet, mais pas à la déconnexion.
export async function refreshReview() {
  const isSignedIn = Boolean(await getSession());
  signedOut.hidden = isSignedIn;
  if (!isSignedIn) {
    session.replaceChildren();
    setup.hidden = true;
  } else if (!session.hasChildNodes()) {
    setup.hidden = false;
    if (!review.hidden) await refreshTags();
  }
}

async function refreshTags() {
  const select = setup.elements.tag;
  try {
    const { tags } = await listTags();
    const selected = tags.includes(select.value) ? select.value : '';
    select.replaceChildren(new Option('Tout le classeur', ''), ...tags.map((tag) => new Option(tag, tag)));
    select.value = selected;
  } catch (error) {
    if (error.status === 401) await onSessionLost();
    // Sinon, l'erreur sera affichée au moment de commencer.
  }
}

async function showSetup() {
  session.replaceChildren();
  await refreshReview();
  setup.querySelector('button').focus();
}

// words : cartes à passer en revue. direction : « ja-fr » ou « fr-ja ».
function startSession(words, direction) {
  const missed = [];
  let knownCount = 0;
  let index = 0;
  setup.hidden = true;

  const showNext = () => {
    if (index === words.length) showScore();
    else showCard(words[index]);
  };

  function showCard(word) {
    const question = direction === 'ja-fr'
      ? japanese('h2', word.written)
      : el('h2', { className: 'translation', textContent: word.translation });
    const flip = el('button', { type: 'button', className: 'primary', textContent: 'Retourner la carte' });
    const card = el('article', { className: 'card flashcard' }, question, flip);
    flip.addEventListener('click', () => {
      const answer = answerSide(word);
      card.replaceChildren(answer, answerForm(word));
      answer.focus(); // la réponse est lue, et un double appui ne valide rien
    });
    session.replaceChildren(
      el('div', { className: 'toolbar' },
        el('p', { className: 'message', role: 'status', textContent: `Carte ${index + 1} sur ${words.length}` }),
        el('button', { type: 'button', className: 'quiet', textContent: 'Arrêter', onclick: showSetup })),
      card);
    window.scrollTo(0, 0);
    if (!review.hidden) flip.focus();
  }

  function answerForm(word) {
    const form = el('form', { className: 'answers' },
      el('button', { value: 'missed', textContent: 'À revoir' }),
      el('button', { value: 'known', className: 'primary', textContent: 'Je savais' }));
    onSubmit(form, async ({ submitter }) => {
      const known = submitter.value === 'known';
      try {
        await sendReview(word.id, known);
        if (known) {
          knownCount += 1;
          word.knownCount += 1;
        } else {
          missed.push(word);
          word.missedCount += 1;
        }
      } catch (error) {
        if (error.status === 401) {
          await onSessionLost();
          return;
        }
        if (error.status !== 404) throw error; // 404 : mot supprimé entre-temps, il n'est pas compté
      }
      // La session a pu être arrêtée pendant l'envoi.
      if (!form.isConnected) return;
      index += 1;
      showNext();
    });
    return form;
  }

  function showScore() {
    const total = knownCount + missed.length;
    const retry = missed.length > 0 && el('button', {
      type: 'button', className: 'primary', textContent: `Revoir les mots ratés (${missed.length})`, onclick: () => startSession(missed, direction),
    });
    const restart = el('button', { type: 'button', className: retry ? '' : 'primary', textContent: 'Nouvelle session', onclick: showSetup });
    const score = el('h2', { tabIndex: -1, textContent: total > 0 ? `${knownCount} sur ${total}` : 'Session terminée' });
    session.replaceChildren(el('div', { className: 'empty' },
      score,
      el('p', { textContent: missed.length > 0 ? 'Les mots ratés restent dans « Mots à revoir ».' : 'Aucun mot raté.' }),
      retry, restart));
    window.scrollTo(0, 0);
    if (!review.hidden) score.focus();
  }

  showNext();
}

const answerSide = (word) => el('div', { className: 'answer', tabIndex: -1 },
  japanese('h2', word.written),
  readingLine(word.written, [word.reading], [word.romaji]),
  el('p', { className: 'gloss', textContent: word.translation }),
  originNotice(word.translationOrigin),
  word.note && el('p', { className: 'note', textContent: word.note }),
  word.examples.length > 0 && el('details', {}, el('summary', { textContent: `Exemples (${word.examples.length})` }), exampleList(word.examples)),
  el('p', { className: 'detail', textContent: history(word) }));

function history({ knownCount, missedCount }) {
  const total = knownCount + missedCount;
  return total > 0 ? `Su ${knownCount} fois sur ${total}.` : 'Première révision de ce mot.';
}

onSubmit(setup, async ({ data, show }) => {
  const tag = data.get('tag');
  const needsReview = data.has('needsReview');
  try {
    const { words } = await drawReviews({ tag, needsReview });
    if (words.length > 0) startSession(words, data.get('direction'));
    else if (needsReview) show('Aucun mot à revoir dans cette sélection.');
    else show(tag ? 'Aucun mot ne porte cette étiquette.' : 'Votre classeur est vide. Enregistrez un mot depuis l’onglet « Traduire ».');
  } catch (error) {
    if (error.status !== 401) throw error;
    await onSessionLost();
  }
});

// onSessionLost est appelé quand le serveur refuse la session.
export function setupReview(options) {
  onSessionLost = options.onSessionLost;
}
