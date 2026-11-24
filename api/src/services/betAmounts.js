export const MIN_BET = 500

// No business maximum. Keep whole-kyat stakes and their possible returns exact
// in the existing cent-based ledger, including all three two-animal pairs.
export function validBetAmount(amount, selections = 1) {
  const payoutFactor = selections === 1 ? 4 : selections === 2 ? 6 : selections === 3 ? 18 : 0
  return payoutFactor > 0 && Number.isSafeInteger(amount) && amount >= MIN_BET &&
    Number.isSafeInteger(amount * payoutFactor * 100)
}
