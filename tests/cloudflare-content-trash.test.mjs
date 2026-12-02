import test from 'node:test'
import assert from 'node:assert/strict'
import {readFile} from 'node:fs/promises'
import {isPublished} from '../app/lib/seoRules.js'

test('trashed content is never treated as published even with stale publication fields',()=>{
 assert.equal(isPublished({yayin_durumu:'yayinda',silindi_at:'2026-12-02T00:00:00Z'}),false)
})

test('content trash hides public data, preserves pages/counts and restores original statuses/slider',{skip:!process.env.PGLITE_MODULE},async()=>{
 const {PGlite}=await import(process.env.PGLITE_MODULE);const db=new PGlite()
 const s='00000000-0000-4000-8000-000000000001',b='00000000-0000-4000-8000-000000000002'
 try{
 await db.exec(`create role anon;create role authenticated;
 create function public.is_admin_user() returns boolean language sql stable as $$select coalesce(current_setting('app.admin',true),'')='yes'$$;
 create table seriler(id uuid primary key,slug text,baslik text,kapak_url text,yayin_durumu text,yayin_tarihi timestamptz,goruntuleme_sayisi integer);
 create table bolumler(id uuid primary key,seri_id uuid references seriler,sayi integer,baslik text,kapak_url text,yayin_durumu text,yayin_tarihi timestamptz,goruntuleme_sayisi integer);
 create table bolum_sayfalari(bolum_id uuid references bolumler,gorsel_url text);
 create table site_ayarlari(anahtar text primary key,deger jsonb,guncellendi_at timestamptz);
 insert into seriler values('${s}','test','Series',null,'yayinda',now(),100);
 insert into bolumler values('${b}','${s}',1,'Chapter',null,'planlandi','2099-01-01',50);
 insert into bolum_sayfalari values('${b}','original.webp');
 insert into site_ayarlari values('anasayfa_hero_slider','[{"id":"series","seri_id":"${s}","aktif":true},{"id":"chapter","seri_id":"${s}","bolum_id":"${b}","aktif":true}]',now());
 alter table seriler enable row level security;alter table bolumler enable row level security;
 create policy admin_write on seriler for all to authenticated using(is_admin_user()) with check(is_admin_user());
 create policy admin_write on bolumler for all to authenticated using(is_admin_user()) with check(is_admin_user());
 grant usage on schema public to anon,authenticated;grant select on seriler,bolumler to anon;grant all on all tables in schema public to authenticated;`)
 await db.exec(await readFile(new URL('../supabase/admin_content_trash_v1.sql',import.meta.url),'utf8'))
 const action=(kind,id,op)=>db.query('select admin_content_trash_v1($1,$2,$3)',[kind,id,op])
 await db.exec("set role authenticated;set app.admin='no'");await assert.rejects(()=>action('series',s,'trash'),/ADMIN_REQUIRED/)
 await db.exec("set app.admin='yes'");await action('chapter',b,'trash');await action('chapter',b,'trash')
 assert.equal((await db.query('select goruntuleme_sayisi from bolumler')).rows[0].goruntuleme_sayisi,50)
 assert.equal((await db.query('select count(*)::int as n from bolum_sayfalari')).rows[0].n,1)
 assert.equal((await db.query('select * from admin_content_trash_list_v1()')).rows.length,1)
 await action('series',s,'trash');await assert.rejects(()=>action('chapter',b,'restore'),/RESTORE_SERIES_FIRST/)
 await db.exec("reset role;set app.admin='no';set role anon")
 assert.equal((await db.query('select * from seriler')).rows.length,0);assert.equal((await db.query('select * from bolumler')).rows.length,0)
 await assert.rejects(()=>db.query('select * from admin_content_trash_list_v1()'),/permission denied/)
 await db.exec("reset role;set app.admin='yes';set role authenticated");await action('series',s,'restore')
 assert.equal((await db.query('select yayin_durumu from seriler')).rows[0].yayin_durumu,'yayinda')
 let slides=(await db.query("select deger from site_ayarlari where anahtar='anasayfa_hero_slider'")).rows[0].deger
 assert.equal(slides[0].aktif,true);assert.equal(slides[1].aktif,false)
 await action('chapter',b,'restore');await action('chapter',b,'restore')
 assert.equal((await db.query('select yayin_durumu from bolumler')).rows[0].yayin_durumu,'planlandi')
 slides=(await db.query("select deger from site_ayarlari where anahtar='anasayfa_hero_slider'")).rows[0].deger
 assert.equal(slides[1].aktif,true);assert.equal(slides[1].cop_kutusu_id,undefined)
 assert.equal((await db.query('select * from admin_content_trash_list_v1()')).rows.length,0)
 }finally{await db.close()}
})
