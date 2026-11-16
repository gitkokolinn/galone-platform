import { useEffect, useRef, useState } from 'react'

// Returns the Set of row ids that appeared AFTER the first load of a list, so
// rows that arrive live over the socket can flash briefly. The first batch of
// rows is never flagged (otherwise the whole table would flash on page open).
export function useNewIds(items, key = 'id') {
  const seen = useRef(null)
  const [fresh, setFresh] = useState(() => new Set())

  useEffect(() => {
    if (!items) return
    const ids = items.map(i => i[key])
    if (seen.current === null) {
      seen.current = new Set(ids)
      return
    }
    const added = ids.filter(id => !seen.current.has(id))
    if (!added.length) return
    added.forEach(id => seen.current.add(id))
    setFresh(new Set(added))
    const timer = setTimeout(() => setFresh(new Set()), 2400)
    return () => clearTimeout(timer)
  }, [items, key])

  return fresh
}

