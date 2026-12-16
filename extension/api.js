// Accès à l'API Kotoba et à la session enregistrée dans le navigateur.

const API_URL = 'http://127.0.0.1:3210';

export class ApiError extends Error {
  constructor(status, message) {
    super(message);
    this.status = status;
  }
}

export async function getSession() {
  return (await chrome.storage.local.get('session')).session;
}

async function request(method, path, body) {
  const session = await getSession();
  let response;
  try {
    response = await fetch(API_URL + path, {
      method,
      headers: {
        ...(body && { 'Content-Type': 'application/json' }),
        ...(session && { Authorization: `Bearer ${session.token}` }),
      },
      body: body && JSON.stringify(body),
    });
  } catch {
    throw new ApiError(0, 'Le serveur Kotoba ne répond pas. Vérifiez que Docker Compose est lancé.');
  }
  if (response.status === 204) return null;
  const data = await response.json().catch(() => ({}));
  if (!response.ok) {
    // Session expirée : elle est oubliée pour que l'utilisateur puisse se reconnecter.
    if (response.status === 401 && session) await chrome.storage.local.remove('session');
    throw new ApiError(response.status, data.error ?? 'Le serveur a renvoyé une erreur.');
  }
  return data;
}

export const search = (q) => request('GET', `/search?${new URLSearchParams({ q })}`);
export const getExamples = (entryId) => request('GET', `/entries/${entryId}/examples`);

export const listWords = (filters) => request('GET', `/words?${new URLSearchParams(filters)}`);
export const listTags = () => request('GET', '/tags');
export const saveWord = (word) => request('POST', '/words', word);
export const updateWord = (id, changes) => request('PATCH', `/words/${id}`, changes);
export const deleteWord = (id) => request('DELETE', `/words/${id}`);

export const drawReviews = (filters) => request('GET', `/reviews?${new URLSearchParams(filters)}`);
export const sendReview = (wordId, known) => request('POST', '/reviews', { wordId, known });

// action : « login » ou « register »
export async function openSession(action, credentials) {
  const session = await request('POST', `/auth/${action}`, credentials);
  await chrome.storage.local.set({ session });
}

export async function deleteAccount(password) {
  await request('DELETE', '/auth/account', { password });
  await chrome.storage.local.remove('session');
}

export async function closeSession() {
  try {
    await request('POST', '/auth/logout');
  } finally {
    await chrome.storage.local.remove('session');
  }
}
