import { pickText, type LocalText, type Lang } from "./api";
export interface WithdrawalStatusData {
  canWithdraw: boolean;
  reasons?: string[];
  messages?: Record<string, LocalText>;
  message?: LocalText;
  minRechargeHistoryMet?: boolean;
  hasUnsettledBet?: boolean;
  hasPendingWithdraw?: boolean;
  turnover?: {
    required: number;
    done: number;
    remaining: number;
    met: boolean;
  };
  remainingTurnover?: number;
  withdrawableAmount?: number;
  restrictedAmount?: number;
  hasCompletedWithdrawal?: boolean;
}
export function withdrawalReasons({
  data,
  closed,
  pending,
  balance,
  commission = false,
  t,
  language,
}: {
  data?: WithdrawalStatusData;
  closed: boolean;
  pending: boolean;
  balance: number;
  commission?: boolean;
  t: (key: string) => string;
  language: Lang;
}): string[] {
  const codes = new Set<string>(commission ? [] : (data?.reasons ?? []));
  if (closed) codes.add("payment_closed");
  if (pending) codes.add("pending_withdraw");
  if (balance < 5000) codes.add("insufficient_balance");
  if (!commission && data) {
    if (data.minRechargeHistoryMet === false)
      codes.add("no_qualifying_deposit");
    if (data.hasUnsettledBet) codes.add("bet_unsettled");
    if (data.hasPendingWithdraw) codes.add("pending_withdraw");
    if (data.turnover?.met === false && !codes.has('cleared_below_minimum') && (!data.canWithdraw || (data.withdrawableAmount ?? 0) < 5000)) codes.add("turnover_not_met");
  }
  const known: Record<string, string> = {
    payment_closed: t("wallet_block_service"),
    pending_withdraw: t("wallet_block_pending"),
    no_qualifying_deposit: t("wallet_block_deposit"),
    bet_unsettled: t("wallet_block_round"),
    insufficient_balance: t(
      commission ? "wallet_block_commission_min" : "wallet_block_balance_min",
    ),
    turnover_not_met: t("wallet_block_turnover").replace(
      "{amount}",
      Math.max(
        0,
        data?.turnover?.remaining ?? data?.remainingTurnover ?? 0,
      ).toLocaleString("en-US"),
    ),
  };
  const result = [...codes].map(
    (code) =>
      known[code] ||
      pickText(data?.messages?.[code], language) ||
      pickText(data?.message, language) ||
      t("wallet_block_generic"),
  );
  if (!commission && data?.canWithdraw === false && !result.length)
    result.push(pickText(data.message, language) || t("wallet_block_generic"));
  return [...new Set(result)];
}
