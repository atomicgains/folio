// Keep old caches alive while a document is open. An updated worker takes
// control only after the last tab using the previous build has closed.
const prefix='folio:'+self.registration.scope+':'
const cacheName=prefix+'BUILD_VERSION'
const assets=/* precache */[]
const allowed=new Set(assets.map(name=>new URL(name,self.registration.scope).href))
self.addEventListener('install',event=>{
  event.waitUntil((async()=>{
    const cache=await caches.open(cacheName)
    try {
      await cache.addAll([...allowed].map(url=>new Request(url,{cache:'reload',credentials:'omit'})))
    } catch (error) {
      await caches.delete(cacheName)
      throw error
    }
  })())
})
self.addEventListener('activate',event=>{
  event.waitUntil((async()=>{
    for(const name of await caches.keys()) if(name.startsWith(prefix)&&name!==cacheName)await caches.delete(name)
    await self.clients.claim()
  })())
})
// Never cache user files, blob URLs, query strings from a document, or data
// supplied to a viewer. The install manifest is the complete offline surface.
self.addEventListener('fetch',event=>{
  const req=event.request
  if(req.method!=='GET')return
  const url=new URL(req.url)
  if(url.origin!==location.origin)return
  // Only this exact local renderer flag describes the same immutable host page.
  if(req.mode==='navigate'&&url.href===new URL('advanced.html?cpu',self.registration.scope).href)url.search=''
  if(req.mode==='navigate' && url.pathname===new URL(self.registration.scope).pathname){
    url.pathname+='index.html'
    url.search=''
  }
  if(!allowed.has(url.href))return
  event.respondWith(caches.open(cacheName).then(async cache=>await cache.match(url.href)||fetch(url.href)))
})
self.addEventListener('message',event=>{
  if(event.data!=='offline-check')return
  event.waitUntil(caches.open(cacheName).then(async cache=>{
    const keys=new Set((await cache.keys()).map(req=>req.url))
    event.ports[0]?.postMessage(allowed.size>15&&[...allowed].every(url=>keys.has(url)))
  }))
})
