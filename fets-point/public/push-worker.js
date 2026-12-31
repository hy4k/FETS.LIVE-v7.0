self.addEventListener("push", (event) => {
  let data = {};
  try {
    data = event.data.json();
  } catch {}
  const message =
    data.event === "test"
      ? "Push is working on this device."
      : data.event === "resolved"
        ? "Your case has been resolved."
        : "A new case has been raised.";
  event.waitUntil(
    self.registration.showNotification("FETS.Live", {
      body: message,
      tag: "case-" + data.id,
      icon: "/fets-mark.svg",
      data: { test: data.event === "test" },
    }),
  );
});
self.addEventListener("notificationclick", (event) => {
  event.notification.close();
  event.waitUntil(
    self.clients.openWindow(
      event.notification.data?.test ? "/my-desk" : "/incident-log",
    ),
  );
});
