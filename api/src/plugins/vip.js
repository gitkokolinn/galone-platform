'use strict'
// VIP 1–5 (Task 04). Level = lifetime successful deposit total; it never goes down.

export const VIP_LEVELS = [
  { level: 1, min_deposit: 0,        daily_bonus_rate: 0.03, cashback_rate: 0.02 },
  { level: 2, min_deposit: 300000,   daily_bonus_rate: 0.05, cashback_rate: 0.03 },
  { level: 3, min_deposit: 1500000,  daily_bonus_rate: 0.06, cashback_rate: 0.05 },
  { level: 4, min_deposit: 7000000,  daily_bonus_rate: 0.08, cashback_rate: 0.07 },
  { level: 5, min_deposit: 30000000, daily_bonus_rate: 0.10, cashback_rate: 0.10 }
]

export function vipForDeposit(lifetime) {
  const total = Number(lifetime) || 0
  let found = VIP_LEVELS[0]
  for (const v of VIP_LEVELS) if (total >= v.min_deposit) found = v
  return found
}

export function vipConfig(level) {
  return VIP_LEVELS.find(v => v.level === Number(level)) || VIP_LEVELS[0]
}

export function nextVip(level) {
  return VIP_LEVELS.find(v => v.level === Number(level) + 1) || null
}

// the shape the website needs
export function vipSummary(level, lifetime) {
  const cur = vipConfig(level)
  const nxt = nextVip(cur.level)
  const total = Number(lifetime) || 0
  return {
    level: cur.level,
    lifetime_deposit: total,
    benefits: {
      daily_first_deposit_bonus_pct: Math.round(cur.daily_bonus_rate * 100),
      loss_cashback_pct: Math.round(cur.cashback_rate * 100)
    },
    next_level: nxt
      ? {
          level: nxt.level,
          required_deposit: nxt.min_deposit,
          remaining: Math.max(0, nxt.min_deposit - total),
          benefits: {
            daily_first_deposit_bonus_pct: Math.round(nxt.daily_bonus_rate * 100),
            loss_cashback_pct: Math.round(nxt.cashback_rate * 100)
          }
        }
      : null,
    levels: VIP_LEVELS.map(v => ({
      level: v.level,
      min_deposit: v.min_deposit,
      daily_first_deposit_bonus_pct: Math.round(v.daily_bonus_rate * 100),
      loss_cashback_pct: Math.round(v.cashback_rate * 100)
    }))
  }
}

