// Notification display for browsers that require service worker notifications.
self.addEventListener('notificationclick',event=>{
 event.notification.close();
 event.waitUntil((async()=>{
  const clients=await self.clients.matchAll({type:'window',includeUncontrolled:true});
  const current=clients.find(c=>new URL(c.url).origin===self.location.origin);
  if(current)return current.focus();
  return self.clients.openWindow('/');
 })());
});
