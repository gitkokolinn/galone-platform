// The six animals in the drawing game. Unknown values fall back to the raw string.
export const ANIMALS = {
  tiger: { emoji: '🐯', mm: 'ကျား' },
  elephant: { emoji: '🐘', mm: 'ဆင်' },
  fish: { emoji: '🐟', mm: 'ငါး' },
  turtle: { emoji: '🐢', mm: 'လိပ်' },
  chicken: { emoji: '🐔', mm: 'ကြက်' },
  shrimp: { emoji: '🦐', mm: 'ပုဇွန်' },
}

export const ANIMAL_KEYS = Object.keys(ANIMALS)

export function animalLabel(name, lang = 'en') {
  if (!name || name === 'none') return '—'
  const key = String(name).toLowerCase()
  const a = ANIMALS[key]
  if (!a) return String(name)
  const text = lang === 'mm' ? a.mm : key.charAt(0).toUpperCase() + key.slice(1)
  return `${a.emoji} ${text}`
}

