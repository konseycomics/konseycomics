import test from 'node:test';
import {readFile} from 'node:fs/promises';import assert from 'node:assert/strict';
test('permanent purge requires admin, trash and title; cascades data, preserves shared media and records gone paths',{skip:!process.env.PGLITE_MODULE},async()=>{
const {PGlite}=await import(process.env.PGLITE_MODULE);const db=new PGlite();try{
await db.exec(`create role anon;create role authenticated;create role service_role;
create function is_admin_user() returns boolean language sql as $$select coalesce(current_setting('app.admin',true),'')='yes'$$;
create table seriler(id uuid primary key,slug text,baslik text,kapak_url text,arkaplan_url text,yayin_durumu text,yayin_tarihi timestamptz);
create table bolumler(id uuid primary key,seri_id uuid references seriler on delete cascade,sayi int,baslik text,kapak_url text,yayin_durumu text,yayin_tarihi timestamptz);
create table bolum_sayfalari(bolum_id uuid references bolumler on delete cascade,gorsel_url text);
create table site_ayarlari(anahtar text primary key,deger jsonb,guncellendi_at timestamptz);
create table ziyaretler(sayfa text);create table xp_kazanimlari(id bigint,kaynak text);create table admin_activity(entity text,record_id text,label text);create table unvan_tanimlari(seri_id uuid);create table unvan_olay_loglari(seri_id uuid,bolum_id uuid);create table instagram_gonderileri(bolum_id uuid);
insert into ziyaretler values('/seri/test'),('/oku/test/1'),('/seri/keep');insert into xp_kazanimlari values(1,'chapter:00000000-0000-4000-8000-000000000002');insert into admin_activity values('seriler','00000000-0000-4000-8000-000000000001','Test');
insert into seriler values('00000000-0000-4000-8000-000000000001','test','Test','shared.webp','banner.webp','yayinda',now()),('00000000-0000-4000-8000-000000000003','keep','Keep','shared.webp',null,'yayinda',now());
insert into bolumler values('00000000-0000-4000-8000-000000000002','00000000-0000-4000-8000-000000000001',1,'Test #1','chapter.webp','yayinda',now());
insert into bolum_sayfalari values('00000000-0000-4000-8000-000000000002','page.webp');
insert into site_ayarlari values('anasayfa_hero_slider','[{"id":"remove","seri_id":"00000000-0000-4000-8000-000000000001","aktif":true},{"id":"keep","aktif":true}]',now());`);
await db.exec(await readFile('supabase/admin_content_trash_v1.sql','utf8'));
await db.exec(await readFile('supabase/admin_content_purge_v1.sql','utf8'));
const purge=()=>db.query("select admin_content_purge_v1('series','00000000-0000-4000-8000-000000000001','Test')");
await assert.rejects(purge,/ADMIN_REQUIRED/);await db.exec("set app.admin='yes'");await assert.rejects(purge,/TRASH_REQUIRED/);
await db.exec("select admin_content_trash_v1('series','00000000-0000-4000-8000-000000000001','trash')");
await assert.rejects(()=>db.query("select admin_content_purge_v1('series','00000000-0000-4000-8000-000000000001','wrong')"),/CONFIRMATION_MISMATCH/);
await purge();assert.equal((await db.query('select count(*)::int n from ziyaretler')).rows[0].n,3);assert.equal((await db.query("select count(*)::int n from ziyaretler where sayfa='/kaldirilan-icerik'")).rows[0].n,2);assert.equal((await db.query('select kaynak from xp_kazanimlari')).rows[0].kaynak,'removed:1');assert.equal((await db.query('select record_id from admin_activity')).rows[0].record_id,null);assert.equal((await db.query('select count(*)::int n from bolum_sayfalari')).rows[0].n,0);
assert.equal((await db.query('select count(*)::int n from seriler')).rows[0].n,1);
const job=(await db.query('select * from content_media_cleanup')).rows[0];assert(!job.urls.includes('shared.webp'));assert(job.urls.includes('page.webp'));
assert.equal((await db.query("select public_content_removed_v1('/seri/test') v")).rows[0].v,true);
assert.equal((await db.query("select public_content_removed_v1('/oku/test/1') v")).rows[0].v,true);
assert.equal((await db.query("select public_content_removed_v1('/seri/keep') v")).rows[0].v,false);
}finally{await db.close()}
});

import {ownedMediaKey,cleanupContentMedia,purgeContent,removedContentResponse} from '../cloudflare/free-preview/content-purge.js'
test('media deletion only accepts owned image paths and leaves external/download/avatar paths untouched',()=>{
 assert.equal(ownedMediaKey('https://cdn.konseycomics.com/preview-uploads/test.webp'),'preview-uploads/test.webp')
 for(const url of ['https://evil.test/site/test.webp','https://cdn.konseycomics.com/avatarlar/avatar.webp','https://cdn.konseycomics.com/site/%2e%2e/secret','https://cdn.konseycomics.com/site/a.webp?x=1']) assert.equal(ownedMediaKey(url),null)
})
test('gone paths return 410 and noindex, live paths continue, database errors cannot expose stale HTML',async()=>{
 const env={NEXT_PUBLIC_SUPABASE_URL:'https://db.test',NEXT_PUBLIC_SUPABASE_KEY:'public'}
 const req=new Request('https://www.konseycomics.com/seri/removed/')
 const removed=await removedContentResponse(req,env,async(_,init)=>{assert.equal(JSON.parse(init.body).p_path,'/seri/removed');return Response.json(true)})
 assert.equal(removed.status,410);assert.match(removed.headers.get('x-robots-tag'),/noindex/)
 assert.equal(await removedContentResponse(req,env,async()=>Response.json(false)),null)
 assert.equal((await removedContentResponse(req,env,async()=>new Response('',{status:503}))).status,503)
})
test('media jobs stay queued after storage failure and purge endpoint requires an authenticated admin',async()=>{
 const env={NEXT_PUBLIC_SUPABASE_URL:'https://db.test',NEXT_PUBLIC_SUPABASE_KEY:'public',SUPABASE_SERVICE_ROLE_KEY:'private',MEDIA_PREVIEW:{delete:async()=>{throw new Error('unavailable')}}}
 let calls=0
 await assert.rejects(()=>cleanupContentMedia(env,async()=>{calls++;return Response.json([{id:'job',urls:['https://cdn.konseycomics.com/site/test.webp']}])}),/unavailable/)
 assert.equal(calls,1)
 assert.equal((await purgeContent(new Request('https://www.konseycomics.com/api/admin/content/purge',{method:'POST'}),env)).status,401)
})
