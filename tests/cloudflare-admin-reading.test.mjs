import test from 'node:test'
import assert from 'node:assert/strict'
import worker from '../cloudflare/free-preview/entry.js'
import { adminReading } from '../app/lib/adminReading.js'
import { allowsInteractiveApi } from '../cloudflare/free-preview/interactive-policy.js'

const env = { NEXT_PUBLIC_SUPABASE_URL:'https://example.supabase.co', NEXT_PUBLIC_SUPABASE_KEY:'anon', SUPABASE_SERVICE_ROLE_KEY:'private' }
const request = token => new Request('https://www.konseycomics.com/api/admin/reading', {headers:token ? {Authorization:'Bearer '+token} : {}})
function fixture({role='kurucu',suspended=false,valid=true,fail=false}={}) {
  let eventQueries=0
  const filters=[]
  const create=(_url,key) => ({
    auth:{ async getUser(){return valid ? {data:{user:{id:'founder'}}} : {error:true}} },
    from(table) {
      const query={select(){return this},eq(){return this},gte(...args){filters.push(args);return this},order(){return this},
        async maybeSingle(){return {data:{rol:role,askiya_alindi:suspended}}},
        async range(start){eventQueries++;assert.equal(key,'private');if(fail)return {error:{code:'failure'}};return {data:start===0 ? [{kullanici_id:'other-reader',bolum_id:'chapter',okundu_at:'2026-11-29T00:00:00Z'}] : []}},
      }
      assert.ok(['profiller','kullanici_bolum_okumalari'].includes(table));return query
    },
  })
  return {create,filters,count:()=>eventQueries}
}
test('reading report authenticates and checks report permissions before reading other users',async()=>{
  assert.equal((await adminReading(request(),{env})).status,401)
  for(const options of [{valid:false},{role:'okuyucu'},{role:'yonetici'},{suspended:true}]){
    const f=fixture(options);const r=await adminReading(request('session'),{env,create:f.create})
    assert.equal(r.status,options.valid===false ? 401 : 403);assert.equal(f.count(),0)
  }
})
test('authorized report reads all qualifying events through private server credentials without caching',async()=>{
  const f=fixture();const r=await adminReading(request('session'),{env,create:f.create})
  assert.equal(r.status,200);assert.equal((await r.json()).events[0].kullanici_id,'other-reader')
  assert.deepEqual(f.filters,[['completion_ratio',0.7],['okuma_suresi_sec',15]])
  assert.match(r.headers.get('cache-control'),/private, no-store/);assert.match(r.headers.get('x-robots-tag'),/noindex/)
})
test('report failure is unavailable, never a fabricated empty event list',async()=>{
  const f=fixture({fail:true});const r=await adminReading(request('session'),{env,create:f.create})
  assert.equal(r.status,503);assert.equal((await r.json()).events,undefined)
})
test('worker permits only the authenticated GET report with interactive flags enabled',()=>{
  const flags={KONSEY_PREVIEW_ACCOUNTS:'1',KONSEY_PREVIEW_INTERACTIVE:'1'}
  assert.equal(allowsInteractiveApi('/api/admin/reading','GET',flags),true)
  assert.equal(allowsInteractiveApi('/api/admin/reading','POST',flags),false)
  assert.equal(allowsInteractiveApi('/api/admin/reading','GET',{}),false)
})

test('worker report dispatch rejects anonymous callers before rendering and retains noindex',async()=>{
 const r=await worker.fetch(request(),{KONSEY_PREVIEW_ACCOUNTS:'1',KONSEY_PREVIEW_INTERACTIVE:'1'}, {})
 assert.equal(r.status,401);assert.match(r.headers.get('x-robots-tag'),/noindex/)
})
