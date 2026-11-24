import { FaCheckCircle, FaExclamationTriangle, FaSync } from "react-icons/fa";
import {
  withdrawalReasons,
  type WithdrawalStatusData,
} from "../utils/withdrawReasons";
import type { Lang } from "../utils/api";
import WithdrawRequirements from './withdrawRequirements';
export default function WithdrawStatus({
  data,
  checking = false,
  failed = false,
  closed,
  pending,
  commission = false,
  balance,
  available,
  held = 0,
  onRefresh,
  t,
  language,
}: {
  data?: WithdrawalStatusData;
  checking?: boolean;
  failed?: boolean;
  closed: boolean;
  pending: boolean;
  commission?: boolean;
  balance: number;
  available: number;
  held?: number;
  onRefresh: () => void;
  t: (key: string) => string;
  language: Lang;
}) {
  const reasons = withdrawalReasons({
      data,
      closed,
      pending,
      balance,
      commission,
      t,
      language,
    }),
    blocked = failed || reasons.length > 0,
    state = checking ? "checking" : blocked ? "blocked" : "ready";
  if(state==='ready')return null;
  return (
    <section
      data-wallet-withdraw-state={state}
      className={`wallet-withdraw-state ${state}`}
      aria-label={t("wallet_withdraw_overview")}
    >
      <header role="status">
        <span aria-hidden="true">
          {checking ? (
            <FaSync className="animate-spin" />
          ) : blocked ? (
            <FaExclamationTriangle />
          ) : (
            <FaCheckCircle />
          )}
        </span>
        <div>
          <h2>
            {t(
              checking
                ? "wallet_checking_status"
                : failed
                  ? "wallet_eligibility_failed"
                  : blocked
                    ? "wallet_blocked_title"
                    : "wallet_ready_title",
            )}
          </h2>
          <p>
            {t(
              checking
                ? "wallet_wait_status"
                : failed
                  ? "wallet_check_retry_note"
                  : blocked
                    ? "wallet_blocked_intro"
                    : "wallet_ready_hint",
            )}
          </p>
        </div>
      </header>
      {!checking && !failed && blocked && (
        <ul role="alert">
          {reasons.map((reason) => (
            <li key={reason}>
              <span aria-hidden="true">!</span>
              {reason}
            </li>
          ))}
        </ul>
      )}
      {failed && (
        <button
          type="button"
          onClick={onRefresh}
          className="wallet-status-retry"
        >
          <FaSync aria-hidden="true" />
          {t("wallet_check_status")}
        </button>
      )}
      {!commission && !checking && !failed && data?.turnover && data.turnover.remaining>0 && (
        <WithdrawRequirements data={data} t={t} onRefresh={onRefresh} mode="status"/>
      )}
      <dl className="wallet-metrics">
        <div>
          <dt>{t(commission ? "commission_amount" : "withdrawable_amount")}</dt>
          <dd>
            {checking || failed
              ? "—"
              : (blocked && !commission ? 0 : available).toLocaleString(
                  "en-US",
                )}{" "}
            {t("currency_short")}
          </dd>
        </div>
        {!commission && (
          <div>
            <dt>{t("held_amount")}</dt>
            <dd>
              {checking || failed ? "—" : held.toLocaleString("en-US")}{" "}
              {t("currency_short")}
            </dd>
          </div>
        )}
      </dl>
      <p className="wallet-state-minimum">{t("wallet_minimum")}</p>
    </section>
  );
}
