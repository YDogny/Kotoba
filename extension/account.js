import { closeSession, getSession, openSession } from './api.js';
import { el, onSubmit } from './ui.js';

function signInForm(onChange) {
  const form = el('form', { className: 'panel' },
    el('p', { textContent: 'Connectez-vous pour garder des mots dans votre classeur.' }),
    el('label', {}, el('span', { textContent: 'Adresse e-mail' }),
      el('input', { name: 'email', type: 'email', required: true, autocomplete: 'username' })),
    el('label', {}, el('span', { textContent: 'Mot de passe (8 caractères minimum)' }),
      el('input', { name: 'password', type: 'password', required: true, minLength: 8, maxLength: 128, autocomplete: 'current-password' })),
    el('div', { className: 'actions' },
      el('button', { value: 'login', className: 'primary', textContent: 'Se connecter' }),
      el('button', { value: 'register', textContent: 'Créer un compte' })));
  onSubmit(form, async ({ data, submitter }) => {
    await openSession(submitter?.value || 'login', { email: data.get('email'), password: data.get('password') });
    await onChange();
  });
  return form;
}

function signedInPanel(email, onChange) {
  const form = el('form', { className: 'panel inline' },
    el('p', { textContent: `Connecté : ${email}` }),
    el('button', { textContent: 'Se déconnecter' }));
  onSubmit(form, async () => {
    try {
      await closeSession();
    } finally {
      await onChange();
    }
  });
  return form;
}

// Affiche le formulaire de connexion ou le compte ouvert. onChange est appelé à chaque changement de session.
export async function renderAccount(container, onChange) {
  const session = await getSession();
  container.replaceChildren(session ? signedInPanel(session.email, onChange) : signInForm(onChange));
  return Boolean(session);
}
