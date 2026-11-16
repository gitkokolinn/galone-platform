// First defined value among several possible field names. The drawings API
// may use camelCase or snake_case; this keeps the pages tolerant of either.
export function pick(obj, ...keys) {
  for (const k of keys) {
    if (obj && obj[k] !== undefined && obj[k] !== null) return obj[k]
  }
  return undefined
}

// results come as resultOne/resultTwo (+ 'none' while undecided)
export function drawingResults(d) {
  return [pick(d, 'resultOne', 'result_one'), pick(d, 'resultTwo', 'result_two'), pick(d, 'resultThree', 'result_three')]
    .filter(r => r && r !== 'none')
}

export function isLiveStatus(status) {
  return ['active', 'open', 'betting', 'live'].includes(String(status || '').toLowerCase())
}

