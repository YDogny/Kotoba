import { el } from './ui.js';

// Les voix en ligne enverraient le texte à Google ou Microsoft : seules les voix installées sont utilisées.
const findVoice = () => globalThis.speechSynthesis?.getVoices()
  .find((voice) => voice.localService && /^ja\b/i.test(voice.lang.replace('_', '-')));

// Bouton masqué tant qu'aucune voix japonaise n'est disponible.
export function listenButton(reading) {
  const button = el('button', { type: 'button', className: 'listen', textContent: 'Écouter', hidden: !findVoice() });
  button.addEventListener('click', () => {
    const speech = new SpeechSynthesisUtterance(reading);
    speech.voice = findVoice();
    speech.lang = 'ja-JP';
    speechSynthesis.cancel(); // un nouveau clic remplace la lecture en cours
    speechSynthesis.speak(speech);
  });
  return button;
}

// Le navigateur charge la liste des voix après l'ouverture de la page.
globalThis.speechSynthesis?.addEventListener('voiceschanged', () => {
  document.querySelectorAll('.listen').forEach((button) => { button.hidden = !findVoice(); });
});
