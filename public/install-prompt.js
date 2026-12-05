/*
 * The browser's install offer, kept for *Instal* (P19.41-T1; ADR-0300 §1; R11). Chrome, Edge and Samsung Internet fire
 * `beforeinstallprompt` once a page can be installed — often before the app has drawn anything — so it is caught here,
 * from <head>, and kept on `window.__abInstallPrompt` until the *Instal aplikasi di HP* sheet's button asks for it
 * (`lib/push.ts`, `installPrompt`). Its default — the browser's own mini-bar — is held back: the card is the offer.
 * Once the app is installed the offer is dropped. A same-origin file, no inline script; it decides nothing else.
 */
(function () {
  window.addEventListener('beforeinstallprompt', function (event) {
    event.preventDefault();
    window.__abInstallPrompt = event;
    window.dispatchEvent(new Event('ab-install-ready'));
  });
  window.addEventListener('appinstalled', function () {
    window.__abInstallPrompt = null;
    window.dispatchEvent(new Event('ab-installed'));
  });
})();
