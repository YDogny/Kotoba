import { closeSession, deleteAccount, getSession, openSession } from './api.js';
import { el, onSubmit } from './ui.js';

function signInForm(onChange) {
  const form = el('form', { className: 'panel' },
    el('p', { textContent: 'Connectez-vous pour garder des mots dans votre classeur.' }),
    el('label', {}, el('span', { textContent: 'Adresse e-mail' }),
      el('input', { name: 'email', type: 'email', required: true, autocomplete: 'username' })),
    el('label', {}, el('span', { textContent: 'Mot de passe (12 caractères minimum pour un nouveau compte)' }),
      el('input', { name: 'password', type: 'password', required: true, minLength: 8, maxLength: 128, autocomplete: 'current-password' })),
    el('p', { className: 'detail' }, 'Votre adresse et votre classeur sont enregistrés sur le serveur Kotoba. ',
      el('a', { href: 'sources.html#confidentialite', target: '_blank', textContent: 'En savoir plus' })),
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
  return [form, deletionPanel(onChange)];
}

function deletionPanel(onChange) {
  const form = el('form', { className: 'panel' },
    el('p', { textContent: 'Votre compte et tout votre classeur seront supprimés définitivement.' }),
    el('label', {}, el('span', { textContent: 'Mot de passe' }),
      el('input', { name: 'password', type: 'password', required: true, minLength: 8, maxLength: 128, autocomplete: 'current-password' })),
    el('div', { className: 'actions' }, el('button', { className: 'danger', textContent: 'Supprimer définitivement' })));
  onSubmit(form, async ({ data }) => {
    await deleteAccount(data.get('password'));
    await onChange();
  });
  return el('details', {}, el('summary', { textContent: 'Supprimer mon compte' }), form);
}

// Affiche le formulaire de connexion ou le compte ouvert. onChange est appelé à chaque changement de session.
export async function renderAccount(container, onChange) {
  const session = await getSession();
  container.replaceChildren(...(session ? signedInPanel(session.email, onChange) : [signInForm(onChange)]));
  return Boolean(session);
}
