import test from 'node:test'
import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import { createHash } from 'node:crypto'
import { isTrustedBrowserRequest, isUuid } from '../app/lib/requestSecurity.js'

for (const [kind,field] of [['series','seriId'],['chapter','bolumId']]) {
 test(`${kind}: duplicate retries, successful writes, errors and request validation`,async()=>{
  const source=(await readFile(new URL(`../app/api/${kind}-views/route.js`,import.meta.url),'utf8')).replace(/^import .*\n/gm,'').replace('export async function POST','async function POST')
  const calls=[];let result={data:true,error:null}
  const createClient=()=>({async rpc(name,args){calls.push({name,args});return result}})
  const POST=new Function('NextResponse','createHash','createClient','isTrustedBrowserRequest','isUuid','process',source+'\nreturn POST')({json:Response.json},createHash,createClient,isTrustedBrowserRequest,isUuid,{env:{NEXT_PUBLIC_SUPABASE_URL:'https://example.supabase.co',SUPABASE_SERVICE_ROLE_KEY:'server-only'}})
  const request=(id='00000000-0000-4000-8000-000000000001',origin='https://www.konseycomics.com',ip='192.0.2.1')=>new Request(`https://www.konseycomics.com/api/${kind}-views`,{method:'POST',headers:{host:'www.konseycomics.com',origin,'Content-Type':'application/json',...(ip?{'cf-connecting-ip':ip}:{})},body:JSON.stringify({[field]:id})})
  assert.equal((await POST(request())).status,200)
  assert.equal(calls[0].name,'record_content_view_v1');assert.equal(calls[0].args.p_kind,kind);assert.match(calls[0].args.p_ip_hash,/^[a-f0-9]{64}$/)
  result={data:false,error:null};assert.equal((await (await POST(request())).json()).counted,false)
  result={data:null,error:{message:'private internal detail'}};const failed=await POST(request());assert.equal(failed.status,503);assert.equal((await failed.text()).includes('private'),false)
  const before=calls.length
  assert.equal((await POST(request(undefined,'https://evil.invalid'))).status,403)
  assert.equal((await POST(request('bad-id'))).status,400)
  assert.equal((await (await POST(request(undefined,undefined,''))).json()).reason,'missing_ip')
  assert.equal(calls.length,before)
 })
}

test('atomic database tracking preserves backup, deduplicates, and rolls back a failed counter update',{skip:!process.env.PGLITE_MODULE},async()=>{
 const {PGlite}=await import(process.env.PGLITE_MODULE);const db=new PGlite()
 const series='00000000-0000-4000-8000-000000000001',chapter='00000000-0000-4000-8000-000000000002'
 try {
  await db.exec(`create role anon;create role authenticated;create role service_role;
   create table seriler(id uuid primary key,baslik text,goruntuleme_sayisi integer default 0);
   create table bolumler(id uuid primary key,seri_id uuid references seriler,sayi integer,goruntuleme_sayisi integer default 0);
   create table seri_goruntuleme_kayitlari(id bigserial,seri_id uuid references seriler,ip_hash text,goruntulenme_gunu date,unique(seri_id,ip_hash,goruntulenme_gunu));
   create table bolum_goruntuleme_kayitlari(id bigserial,bolum_id uuid references bolumler,ip_hash text,goruntulenme_gunu date,unique(bolum_id,ip_hash,goruntulenme_gunu));
   insert into seriler values('${series}','Test',7);insert into bolumler values('${chapter}','${series}',1,3);
   grant usage on schema public to service_role,authenticated,anon;grant all on all tables in schema public to service_role;grant all on all sequences in schema public to service_role;`)
  const sql=await readFile(new URL('../supabase/atomic_view_tracking_v1.sql',import.meta.url),'utf8');await db.exec(sql)
  assert.equal((await db.query('select count(*)::int as n from konsey_gecis_yedek.view_tracking_v1')).rows[0].n,1)
  await db.exec(sql);assert.equal((await db.query('select count(*)::int as n from konsey_gecis_yedek.view_tracking_v1')).rows[0].n,1)
  await db.exec('set role authenticated');await assert.rejects(()=>db.query("select record_content_view_v1('series',$1,$2,current_date)",[series,'a'.repeat(64)]),/permission denied/)
  await db.exec('set role service_role')
  const record=(kind,id,hash)=>db.query('select record_content_view_v1($1,$2,$3,current_date) as counted',[kind,id,hash])
  assert.equal((await record('series',series,'a'.repeat(64))).rows[0].counted,true)
  assert.equal((await record('series',series,'a'.repeat(64))).rows[0].counted,false)
  await Promise.all(Array.from({length:20},(_,i)=>record('series',series,i.toString(16).padStart(64,'0'))))
  assert.equal((await db.query('select goruntuleme_sayisi from seriler')).rows[0].goruntuleme_sayisi,28)
  await record('chapter',chapter,'b'.repeat(64));assert.equal((await db.query('select goruntuleme_sayisi from bolumler')).rows[0].goruntuleme_sayisi,4)
  await db.exec('reset role;alter table bolumler add constraint maximum_test_counter check(goruntuleme_sayisi<=4);set role service_role')
  await assert.rejects(()=>record('chapter',chapter,'c'.repeat(64)),/maximum_test_counter/)
  assert.equal((await db.query('select count(*)::int as n from bolum_goruntuleme_kayitlari')).rows[0].n,1)
  await db.exec('reset role;update seriler set goruntuleme_sayisi=2')
  const repair=await readFile(new URL('../supabase/reconcile_view_counters_v1.sql',import.meta.url),'utf8');await db.exec(repair)
  assert.equal((await db.query('select goruntuleme_sayisi from seriler')).rows[0].goruntuleme_sayisi,21)
  assert.equal((await db.query('select goruntuleme_sayisi from bolumler')).rows[0].goruntuleme_sayisi,4)
  await db.exec(repair)
  assert.equal((await db.query('select count(*)::int as n from konsey_gecis_yedek.view_tracking_v1')).rows[0].n,2)
 }finally{await db.close()}
})
