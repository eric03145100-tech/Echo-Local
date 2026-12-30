import json,pathlib
w=pathlib.Path('web')
files=sorted('./'+p.relative_to(w).as_posix() for p in w.rglob('*') if p.is_file() and p.name not in {'sw.js','.nojekyll'})
(w/'sw.js').write_text('const assets='+json.dumps(files)+'''
const prefix='echo-local-'+self.registration.scope+'-',v=prefix+'1.0.1-import.1'
self.addEventListener('install',e=>e.waitUntil((async()=>{
 const c=await caches.open(v)
 for(let i=0;i<assets.length;i+=4)await c.addAll(assets.slice(i,i+4))
 await c.put('./',await c.match('./index.html'))
})()))
self.addEventListener('activate',e=>e.waitUntil((async()=>{
 for(const k of await caches.keys())if(k.startsWith(prefix)&&k!==v)await caches.delete(k)
 await clients.claim()
})()))
self.addEventListener('fetch',e=>{
 if(e.request.method==='GET'&&e.request.url.startsWith(self.registration.scope))e.respondWith(caches.open(v).then(async c=>await c.match(e.request,{ignoreSearch:true})||fetch(e.request)))
})
''')
