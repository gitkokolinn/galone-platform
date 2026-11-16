import { ChevronLeft, ChevronRight } from 'lucide-react'
import { useI18n } from '../lib/i18n.jsx'

export function usePagination(items, pageSize = 8) {
  const totalPages = Math.max(1, Math.ceil(items.length / pageSize))
  return { totalPages, pageSize }
}

export default function Pagination({ page, totalPages, onChange }) {
  const { t } = useI18n()
  if (totalPages <= 1) return null

  const pages = []
  const windowSize = 1
  for (let p = 1; p <= totalPages; p++) {
    if (p === 1 || p === totalPages || (p >= page - windowSize && p <= page + windowSize)) {
      pages.push(p)
    } else if (pages[pages.length - 1] !== '…') {
      pages.push('…')
    }
  }

  return (
    <div className="flex items-center justify-between pt-1">
      <span className="text-[11.5px] text-text-faint tnum">
        {t('page')} {page} {t('of')} {totalPages}
      </span>
      <div className="flex items-center gap-1">
        <button
          onClick={() => onChange(Math.max(1, page - 1))}
          disabled={page === 1}
          className="w-7 h-7 rounded-md flex items-center justify-center border border-line text-text-dim hover:text-text disabled:opacity-30 disabled:hover:text-text-dim transition-colors"
        >
          <ChevronLeft size={13} />
        </button>
        {pages.map((p, i) =>
          p === '…' ? (
            <span key={`e${i}`} className="w-7 h-7 flex items-center justify-center text-text-faint text-[12px]">…</span>
          ) : (
            <button
              key={p}
              onClick={() => onChange(p)}
              className={`w-7 h-7 rounded-md flex items-center justify-center text-[12px] tnum transition-colors ${
                p === page ? 'bg-gold text-ink font-medium' : 'text-text-dim hover:text-text border border-line'
              }`}
            >
              {p}
            </button>
          )
        )}
        <button
          onClick={() => onChange(Math.min(totalPages, page + 1))}
          disabled={page === totalPages}
          className="w-7 h-7 rounded-md flex items-center justify-center border border-line text-text-dim hover:text-text disabled:opacity-30 disabled:hover:text-text-dim transition-colors"
        >
          <ChevronRight size={13} />
        </button>
      </div>
    </div>
  )
}

