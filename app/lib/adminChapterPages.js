import { fetchAllRows } from './seoRules.js'

export async function loadAdminChapterPages(db) {
  // All chapters share the response row limit; paginate before grouping pages.
  const rows = await fetchAllRows(db.from('bolum_sayfalari')
    .select('bolum_id, sira, gorsel_url').order('bolum_id').order('sira'))
  return rows.reduce((map, row) => {
    const key = String(row.bolum_id)
    if (!map[key]) map[key] = []
    map[key].push(row.gorsel_url)
    return map
  }, {})
}
