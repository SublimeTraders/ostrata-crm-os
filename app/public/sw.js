/* Ostrata PWA — installability only (no Cache Storage, no intercept).
   Do not call event.respondWith(): cloning streamed Next.js RSC bodies
   throws "ArrayBuffer is not detachable and could not be cloned". */
self.addEventListener("install", (event) => {
  event.waitUntil(self.skipWaiting());
});

self.addEventListener("activate", (event) => {
  event.waitUntil(self.clients.claim());
});

// Fetch listener required for Chrome install criteria. Do not intercept.
self.addEventListener("fetch", () => {});
