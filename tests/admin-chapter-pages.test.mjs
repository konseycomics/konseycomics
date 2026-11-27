import test from 'node:test'
import assert from 'node:assert/strict'
import { loadAdminChapterPages } from '../app/lib/adminChapterPages.js'

test('all 30 pages survive a catalog larger than the API response limit', async () => {
  const rows = Array.from({ length: 60 }, (_, chapter) =>
    Array.from({ length: 30 }, (_, page) => ({ bolum_id: chapter, sira: page + 1, gorsel_url: `${chapter}/${page + 1}.webp` }))).flat()
  const ranges = []
  const query = {
    select() { return this }, order() { return this },
    async range(start, end) { ranges.push([start, end]); return { data: rows.slice(start, end + 1), error: null } },
  }
  const pages = await loadAdminChapterPages({ from: () => query })
  assert.equal(Object.keys(pages).length, 60)
  for (const list of Object.values(pages)) assert.equal(list.length, 30)
  assert.equal(pages['59'][29], '59/30.webp')
  assert.equal(ranges.length, 4)
})

test('a failed later page rejects instead of exposing a truncated editable list', async () => {
  const query = {
    select() { return this }, order() { return this },
    async range(start) { return start ? { error: { code: 'NETWORK' } } : { data: Array(500).fill({ bolum_id: 1, sira: 1, gorsel_url: 'page.webp' }) } },
  }
  await assert.rejects(loadAdminChapterPages({ from: () => query }), /NETWORK/)
})
