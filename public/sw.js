// Coinoy notifications only: no caching and no fetch handler, so pages always come fresh from the network.
// A push carries no text; the message is read from Coinoy with the person's own session.
self.addEventListener('install',()=>self.skipWaiting());
self.addEventListener('activate',event=>event.waitUntil(self.clients.claim()));

self.addEventListener('push',event=>{
  event.waitUntil((async()=>{
    let messages=[];
    try {
      const response=await fetch('/api/push/pending',{credentials:'same-origin',cache:'no-store'});
      if(response.ok)messages=(await response.json()).messages??[];
    } catch {}
    if(!messages.length)messages=[{title:'Coinoy',body:'Ada yang perlu kamu cek di Coinoy.',url:'/',tag:'coinoy'}];
    for(const message of messages.slice(0,3)) {
      await self.registration.showNotification(message.title||'Coinoy',{body:message.body,tag:message.tag||undefined,
        icon:'/og-icon.png',badge:'/og-icon.png',data:{url:message.url||'/'}});
    }
  })());
});

self.addEventListener('notificationclick',event=>{
  event.notification.close();
  const target=new URL(event.notification.data?.url||'/',self.location.origin);
  if(target.origin!==self.location.origin)return;
  event.waitUntil((async()=>{
    const windows=await self.clients.matchAll({type:'window',includeUncontrolled:true});
    for(const client of windows) {
      if(new URL(client.url).origin===target.origin&&'focus' in client) {
        await client.focus();
        if('navigate' in client)await client.navigate(target.href).catch(()=>{});
        return;
      }
    }
    await self.clients.openWindow(target.href);
  })());
});
