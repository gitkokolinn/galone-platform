const ACCENTS = {
  gold: { text: 'text-gold', bg: 'bg-gold/10', ring: 'ring-gold/20' },
  jade: { text: 'text-jade', bg: 'bg-jade/10', ring: 'ring-jade/20' },
  coral: { text: 'text-coral', bg: 'bg-coral/10', ring: 'ring-coral/20' },
  neutral: { text: 'text-text', bg: 'bg-panel-raised', ring: 'ring-line' },
}

export default function StatCard({ label, value, sub, icon: Icon, accent = 'neutral', live = false }) {
  const a = ACCENTS[accent]
  return (
    <div className="rounded-xl bg-panel border border-line p-5 flex flex-col gap-3">
      <div className="flex items-center justify-between">
        <span className="text-[12.5px] text-text-dim">{label}</span>
        <div className="flex items-center gap-2">
          {live && <span className="w-1.5 h-1.5 rounded-full bg-jade live-dot" />}
          {Icon && (
            <div className={`w-7 h-7 rounded-lg ${a.bg} flex items-center justify-center`}>
              <Icon size={14} className={a.text} />
            </div>
          )}
        </div>
      </div>
      <div className="font-display font-semibold text-[26px] leading-none tnum">{value}</div>
      {sub && <div className="text-[12px] text-text-faint">{sub}</div>}
    </div>
  )
}

