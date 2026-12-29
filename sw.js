self.addEventListener("install", () => self.skipWaiting());
self.addEventListener("activate", e => e.waitUntil(self.clients.claim()));
self.addEventListener("push", e => {
  let d = {}; try { d = e.data.json(); } catch {}
  e.waitUntil(self.registration.showNotification(d.title || "شركة غسان القابضة", { body: d.body || "", icon: "icons/icon-192.png", tag: d.tag, renotify: !!d.tag, dir: "rtl", lang: "ar" }));
});
self.addEventListener("notificationclick", e => { e.notification.close(); e.waitUntil(self.clients.openWindow(self.registration.scope)); });
