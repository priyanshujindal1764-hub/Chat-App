self.addEventListener("push", event => {
  const sender = event.data?.json()?.sender;
  event.waitUntil(self.registration.showNotification("Chatty", {
    body: sender ? `New message from ${sender}` : "You have a new message.",
    icon: "/avatar.png",
  }));
});

self.addEventListener("notificationclick", event => {
  event.notification.close();
  event.waitUntil((async () => {
    const windows = await self.clients.matchAll({ type: "window", includeUncontrolled: true });
    const home = windows.find(client => new URL(client.url).pathname === "/");
    if (home) return home.focus();
    return self.clients.openWindow("/");
  })());
});
