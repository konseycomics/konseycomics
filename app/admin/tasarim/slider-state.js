const key = item => String(item.id)

export function slidePublicationStatus(slide, now = Date.now()) {
  if (slide?.original?.cop_kutusu_id) return 'Çöp Kutusunda'
  if (!slide?.live) return 'Pasif'
  if (Date.parse(slide.original?.baslangic_tarihi) > now) return 'Planlandı'
  if (Date.parse(slide.original?.bitis_tarihi) <= now) return 'Süresi Doldu'
  return 'Yayında'
}

export function sliderOrderValues(drafts, saved) {
  const records = new Map(saved.map(item => [key(item), item.original]))
  return drafts.map(item => records.get(key(item))).filter(Boolean)
}

export function sliderEditValues(saved, selected, value) {
  const exists = saved.some(item => key(item) === key(selected))
  return exists ? saved.map(item => key(item) === key(selected) ? value : item.original)
    : [...saved.map(item => item.original), value]
}
