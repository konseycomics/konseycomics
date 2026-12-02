import test from 'node:test'
import assert from 'node:assert/strict'
import { listedSeriesChapters,isScheduledChapter } from '../app/lib/chapterPublication.js'
import { sliderOrderValues,sliderEditValues,slidePublicationStatus } from '../app/admin/tasarim/slider-state.js'
const now=Date.parse('2026-12-02T10:00:00Z')
test('series lists future chapters as scheduled and transitions exactly at release; drafts never appear',()=>{
 const rows=[{id:1,yayin_durumu:'yayinda'},{id:2,yayin_durumu:'planlandi',yayin_tarihi:'2026-12-02T10:00:01Z'},{id:3,yayin_durumu:'taslak'},{id:4,yayin_durumu:'planlandi',yayin_tarihi:null}]
 assert.deepEqual(listedSeriesChapters(rows,now).map(x=>x.id),[1,2]);assert.equal(isScheduledChapter(rows[1],now),true);assert.equal(isScheduledChapter(rows[1],now+1000),false)
})
test('saving order cannot publish draft content edits, upload changes, or unsaved slides',()=>{
 const a={id:'a',title:'A',original:{id:'a',baslik:'Stored A',aktif:false}},b={id:'b',original:{id:'b',baslik:'Stored B'}}
 assert.deepEqual(sliderOrderValues([{...b,title:'Unsaved B',live:true}, {...a,title:'Unsaved A',coverFile:{}},{id:'new'}],[a,b]),[b.original,a.original])
 const edited={id:'a',baslik:'Edited A'};assert.deepEqual(sliderEditValues([a,b],a,edited),[edited,b.original])
 assert.equal(slidePublicationStatus({live:true,original:{baslangic_tarihi:'2026-12-02T10:00:01Z'}},now),'Planlandı')
 assert.equal(slidePublicationStatus({live:true,original:{baslangic_tarihi:'2026-12-02T10:00:01Z'}},now+1000),'Yayında')
 assert.equal(slidePublicationStatus({live:false},now),'Pasif')
})
test('public chapter listing exposes only safe metadata, keeps draft parents/chapters private',{skip:!process.env.PGLITE_MODULE},async()=>{
 const {PGlite}=await import(process.env.PGLITE_MODULE);const db=new PGlite();try{
 await db.exec(`create role anon;create role authenticated;create role service_role;
 create table ekip(id uuid primary key,isim text);
 create table seriler(id uuid primary key,silindi_at timestamptz,yayin_durumu text,yayin_tarihi timestamptz);
 create table bolumler(id uuid primary key,silindi_at timestamptz,seri_id uuid,sayi integer,baslik text,kapak_url text,created_at timestamptz default now(),yayin_durumu text,yayin_tarihi timestamptz,cevirmen_id uuid,balonlama_id uuid,grafik_id uuid,drive_link text);
 insert into seriler(id,yayin_durumu,yayin_tarihi) values('00000000-0000-4000-8000-000000000001','yayinda',null),('00000000-0000-4000-8000-000000000002','taslak',null);
 insert into bolumler(id,seri_id,sayi,baslik,yayin_durumu,yayin_tarihi,drive_link) values
 ('00000000-0000-4000-8000-000000000003','00000000-0000-4000-8000-000000000001',5,'Planned','planlandi','2099-01-01','SECRET'),
 ('00000000-0000-4000-8000-000000000004','00000000-0000-4000-8000-000000000001',6,'Draft','taslak',null,'SECRET'),
 ('00000000-0000-4000-8000-000000000005','00000000-0000-4000-8000-000000000002',1,'Private parent','planlandi','2099-01-01','SECRET');
 grant usage on schema public to anon;`)
 const {readFile}=await import('node:fs/promises');await db.exec(await readFile(new URL('../supabase/public_series_chapters_v1.sql',import.meta.url),'utf8'))
 await db.exec('set role anon');const rows=(await db.query("select * from public_series_chapters_v1('00000000-0000-4000-8000-000000000001')")).rows
 assert.equal(rows.length,1);assert.equal(rows[0].baslik,'Planned');assert.equal(JSON.stringify(rows).includes('SECRET'),false)
 assert.equal((await db.query("select * from public_series_chapters_v1('00000000-0000-4000-8000-000000000002')")).rows.length,0)
 }finally{await db.close()}
})
