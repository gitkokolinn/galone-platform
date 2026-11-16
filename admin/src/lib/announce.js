// Helpers shared by the live-area and ticker panels.

// Text fields arrive either as { my, zh } objects, plain strings, or flat
// <key>_my / <key>_zh columns — normalise all of them to { my, zh }.
export function pair(obj, key) {
  const v = obj?.[key]
  if (v && typeof v === 'object') return { my: v.my ?? '', zh: v.zh ?? v.ch ?? '' }
  if (typeof v === 'string') return { my: v, zh: '' }
  return { my: obj?.[`${key}_my`] ?? '', zh: obj?.[`${key}_zh`] ?? '' }
}

// Texts may contain date/time placeholders that the backend fills from the
// "reopening" time. Publishing is rejected if one remains without a date.
export const PLACEHOLDER_HINT = '[နေ့ရက်] [အချိန်] [日期] [时间] {date} {time}'
export const hasPlaceholder = (s) => /\[(နေ့ရက်|အချိန်|日期|时间)\]|\{(date|time)\}/.test(s || '')

