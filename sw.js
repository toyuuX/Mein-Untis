const SHELL = ["./", "index.html", "manifest.json", "icon-192.png", "icon-512.png", "Outfit-Regular.ttf", "Outfit-Bold.ttf"];

// Offline
self.addEventListener("install", e => {
  self.skipWaiting();
  e.waitUntil(caches.open("app").then(c => Promise.allSettled(SHELL.map(f => c.add(f)))));
});
self.addEventListener("activate", e => e.waitUntil(self.clients.claim()));
self.addEventListener("fetch", e => {
  if (e.request.method !== "GET" || new URL(e.request.url).origin !== location.origin) return;
  e.respondWith(fetch(e.request).then(r => {
    if (r.ok) {
      const copy = r.clone();
      caches.open("app").then(c => c.put(e.request, copy));
    }
    return r;
  }).catch(async () => await caches.match(e.request) ||
    (e.request.mode === "navigate" ? await caches.match("index.html") : null) || Response.error()));
});

const show = (title, body) => self.registration.showNotification(title, { body, icon: "icon-192.png", tag: "aria-reminder" });

// Periodic sync: homework reminder while the app is closed
async function remind() {
  const box = await caches.open("data"), hit = await box.match("reminder");
  if (!hit) return;
  const data = await hit.json(), now = new Date();
  const day = d => d.toLocaleDateString("sv");
  const today = day(now), next = day(new Date(now.getFullYear(), now.getMonth(), now.getDate() + 1));
  if (!data.on || now.toTimeString().slice(0, 5) < data.at || data.reminded === today) return;
  const due = data.todos.filter(t => !t.done && t.due && t.due <= next);
  if (!due.length) return;
  await show("Psst, Hausaufgaben! 😈", due.map(t => t.sub + ": " + t.text).join("\n"));
  await box.put("reminder", new Response(JSON.stringify({ ...data, reminded: today })));
}
self.addEventListener("periodicsync", e => { if (e.tag === "reminder") e.waitUntil(remind()); });

// Background sync: reload the plan once the connection is back
self.addEventListener("sync", e => {
  if (e.tag === "plan") e.waitUntil(self.clients.matchAll({ type: "window" }).then(all => all.forEach(c => c.postMessage("reload"))));
});

// Push (only fires if a push server sends something)
self.addEventListener("push", e => {
  e.waitUntil(show("Mein Vertretungsplan", e.data ? e.data.text() : "Es gibt Neuigkeiten."));
});
self.addEventListener("notificationclick", e => {
  e.notification.close();
  e.waitUntil(self.clients.matchAll({ type: "window" }).then(all => all.length ? all[0].focus() : self.clients.openWindow("./")));
});
