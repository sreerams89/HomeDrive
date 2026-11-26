// Minimal service worker: makes HomeDrive installable. It never caches or
// intercepts requests, so uploads, downloads and file views always hit the server.
self.addEventListener("install", () => self.skipWaiting());
self.addEventListener("activate", (event) => event.waitUntil(self.clients.claim()));
self.addEventListener("fetch", () => {});
