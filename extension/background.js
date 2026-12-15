// Ajoute « Traduire avec Kotoba » au clic droit sur un texte sélectionné.
// L'extension ne lit pas les pages : le navigateur transmet seulement la sélection.

chrome.runtime.onInstalled.addListener(() => {
  chrome.contextMenus.create({ id: 'translate', title: 'Traduire « %s » avec Kotoba', contexts: ['selection'] });
});

chrome.contextMenus.onClicked.addListener(({ selectionText }) => {
  const query = new URLSearchParams({ q: selectionText.trim().slice(0, 100) });
  chrome.windows.create({ url: chrome.runtime.getURL(`popup.html?${query}`), type: 'popup', width: 440, height: 640 });
});
