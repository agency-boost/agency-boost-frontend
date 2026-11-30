/*
 * AgencyBoost's service worker (P19.41-T3; ADR-0300 §6; R12): it shows a push and opens its page on a tap. Nothing else
 * — no cache, no fetch handler, no offline copy — so it never serves a stale screen.
 *
 * A push carries a title, one line, an app path and a tag (`PushPayload`, the API's `web-push.sender.ts`), encrypted to
 * this browser's key (RFC 8291): the push service never reads it. The path is opened on this origin only; anything that
 * is not a path of this app opens Home.
 */
'use strict';

/** An app path, or Home: never another origin, never `//host`. */
function appPath(value) {
  return typeof value === 'string' && value.charAt(0) === '/' && value.charAt(1) !== '/' && value.charAt(1) !== '\\'
    ? value
    : '/home';
}

/** What a push says, read defensively: a push with no payload, or one that is not JSON, still shows the app's name. */
function readPush(data) {
  var body = {};
  try {
    body = data ? data.json() : {};
  } catch {
    body = {};
  }
  return {
    title: typeof body.title === 'string' && body.title ? body.title : 'AgencyBoost',
    body: typeof body.body === 'string' ? body.body : '',
    url: appPath(body.url),
    tag: typeof body.tag === 'string' ? body.tag : undefined,
  };
}

self.addEventListener('install', function () {
  self.skipWaiting();
});

self.addEventListener('activate', function (event) {
  event.waitUntil(self.clients.claim());
});

self.addEventListener('push', function (event) {
  var push = readPush(event.data);
  event.waitUntil(self.registration.showNotification(push.title, {
    body: push.body,
    tag: push.tag,
    icon: '/icons/icon-192.png',
    lang: 'id',
    data: { url: push.url },
  }));
});

/** A tap opens the page it is about: the app's own window when one is open, a new one when not. */
self.addEventListener('notificationclick', function (event) {
  event.notification.close();
  var url = new URL(appPath(event.notification.data && event.notification.data.url), self.location.origin).href;
  event.waitUntil(self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then(function (windows) {
    for (var i = 0; i < windows.length; i += 1) {
      var client = windows[i];
      if (new URL(client.url).origin === self.location.origin && 'focus' in client) {
        return client.focus().then(function (focused) {
          return focused && 'navigate' in focused ? focused.navigate(url) : focused;
        });
      }
    }
    return self.clients.openWindow(url);
  }));
});

if (typeof module !== 'undefined') module.exports = { appPath: appPath, readPush: readPush };
