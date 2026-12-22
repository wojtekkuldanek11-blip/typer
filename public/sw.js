// Prosty service worker: aplikację da się zainstalować, a bez internetu pokazuje komunikat.
// Danych meczów NIE zapisujemy w pamięci – zawsze są świeże z serwera.
const OFFLINE = "/offline.html";
self.addEventListener("install", (e) => {
  e.waitUntil(caches.open("kulbet-v3").then((c) => c.addAll([OFFLINE, "/icons/icon-192.png"])));
  self.skipWaiting();
});
self.addEventListener("activate", (e) => e.waitUntil(
  caches.keys().then((ks) => Promise.all(ks.filter((k) => k !== "kulbet-v3").map((k) => caches.delete(k)))).then(() => self.clients.claim()),
));
self.addEventListener("fetch", (e) => {
  if (e.request.mode === "navigate") {
    e.respondWith(fetch(e.request).catch(() => caches.match(OFFLINE)));
  }
});

// Powiadomienia
self.addEventListener("push", (e) => {
  let m = {};
  try { m = e.data ? e.data.json() : {}; } catch { /* pusta wiadomość */ }
  e.waitUntil(self.registration.showNotification(m.title || "KUL BET", {
    body: m.body || "", tag: m.tag, renotify: !!m.tag, icon: "/icons/icon-192.png", badge: "/icons/badge-96.png",
    vibrate: [120, 60, 120], data: { url: m.url || "/" },
  }));
});
self.addEventListener("notificationclick", (e) => {
  e.notification.close();
  const url = new URL(e.notification.data?.url || "/", self.location.origin);
  if (url.origin !== self.location.origin) return;
  e.waitUntil(self.clients.matchAll({ type: "window", includeUncontrolled: true }).then((list) => {
    const w = list.find((c) => "focus" in c);
    if (w) return w.focus().then((c) => (c && "navigate" in c ? c.navigate(url.href) : undefined)).catch(() => self.clients.openWindow(url.href));
    return self.clients.openWindow(url.href);
  }));
});
