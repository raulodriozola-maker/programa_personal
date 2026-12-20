// Recibe los avisos (mails nuevos) aunque la app esté cerrada y los muestra como notificación.
// No guarda nada en el teléfono ni intercepta la carga de la página: la app se sigue actualizando sola como siempre.
self.addEventListener('install', () => self.skipWaiting());
self.addEventListener('activate', e => e.waitUntil(self.clients.claim()));

self.addEventListener('push', e => {
  let a = {};
  try { a = e.data ? e.data.json() : {}; } catch { a = { texto: e.data && e.data.text() }; }
  e.waitUntil(self.registration.showNotification(a.titulo || 'Asistente personal', {
    body: a.texto || '', icon: 'icono-192.png', badge: 'icono-192.png', tag: 'mails', renotify: true,
    data: { url: a.url || '#inicio' },
  }));
});

// Al tocar el aviso se abre la app (o se trae al frente si ya estaba abierta).
self.addEventListener('notificationclick', e => {
  e.notification.close();
  const destino = new URL((e.notification.data && e.notification.data.url) || '#inicio', self.registration.scope).href;
  e.waitUntil(self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then(ventanas => {
    const v = ventanas.find(x => x.url.startsWith(self.registration.scope));
    if (v) return v.focus().then(() => v.navigate ? v.navigate(destino) : null).catch(() => null);
    return self.clients.openWindow(destino);
  }));
});
