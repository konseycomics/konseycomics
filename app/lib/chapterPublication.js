import { fetchAllRows, isPublished } from './seoRules.js'

export function isScheduledChapter(chapter, now = Date.now()) {
  return chapter.yayin_durumu === 'planlandi' && Date.parse(chapter.yayin_tarihi) > now
}

export function listedSeriesChapters(chapters, now = Date.now()) {
  return chapters.filter(chapter => isPublished(chapter, now) || isScheduledChapter(chapter, now))
}

export async function loadSeriesChapterListing(db, seriesId) {
  return fetchAllRows(db.rpc('public_series_chapters_v1', { p_series_id: seriesId }).order('sayi').order('id'))
}
