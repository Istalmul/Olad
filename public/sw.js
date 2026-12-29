// Shows notifications of finished replies, also when Olad is closed. It stores nothing and does not touch other requests.
addEventListener('install', () => skipWaiting());
addEventListener('activate', e => e.waitUntil(clients.claim()));
addEventListener('push', e => {
  let x = {}; try { x = e.data.json(); } catch {}
  e.waitUntil((async () => {
    const open = await clients.matchAll({ type: 'window' }); if (open.some(c => c.visibilityState === 'visible')) return; // the user is looking at Olad
    await registration.showNotification(x.title || 'Olad', { body: x.body || 'Your answer is ready.', icon: '/icons/192.png', tag: x.chat || 'olad', data: { chat: x.chat || '' } });
  })());
});
addEventListener('notificationclick', e => {
  e.notification.close(); const chat = e.notification.data?.chat || '';
  e.waitUntil((async () => {
    const c = (await clients.matchAll({ type: 'window' })).find(c => !/\/(admin|draw|preview|see)/.test(new URL(c.url).pathname));
    if (c) { try { await c.focus(); c.postMessage({ chat }); return; } catch {} }
    await clients.openWindow('/' + (chat ? '?chat=' + encodeURIComponent(chat) : ''));
  })());
});
