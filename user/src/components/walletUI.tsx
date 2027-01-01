import PaymentIcon from "./paymentIcon";
import {Link,NavLink} from "react-router-dom";
import PayoutReceipt from './payoutReceipt';
import {useState,type ReactNode} from "react";
import PaymentHistoryPanel from './paymentHistoryPanel';
import { FaCheckCircle, FaCopy } from "react-icons/fa";
import { formatDate } from "../i18n";
import { normalizeStatus, statusText, pickText } from "../utils/api";
import type { PaymentRequestView } from "./paymentRequestStatus";
import "../wallet.css";
export type WalletMethod = "kpay" | "wave";
export function WalletHeader({
  title,
  icon,
  navigation,
  balance,
  label,
}: {
  title: string;
  icon: ReactNode;
  navigation?: ReactNode;
  balance?: string;
  label?: string;
}) {
  return (
    <header className="wallet-header">
      {navigation ?? <h1>{icon}{title}</h1>}
      {balance && (
        <div className="wallet-header-balance">
          <span>{label}</span>
          <strong>{balance}</strong>
        </div>
      )}
    </header>
  );
}
export function WalletSupportLink({t}:{t:(key:string)=>string}) {
  return <Link className="wallet-support-link" to="/customer-service">{t('customer_service')}</Link>;
}
export function WalletServiceNavigation({t}:{t:(key:string)=>string}) {
  return <nav data-wallet-service-nav className="wallet-service-nav" aria-label={t('wallet_tab')}>
    <NavLink to="/recharge">{({isActive})=>isActive?<h1><PaymentIcon direction="in"/>{t("recharge")}</h1>:<span>{t("recharge")}</span>}</NavLink>
    <NavLink to="/withdraw">{({isActive})=>isActive?<h1><PaymentIcon direction="out"/>{t("withdraw")}</h1>:<span>{t("withdraw")}</span>}</NavLink>
  </nav>;
}
export function WalletMethods({
  method,
  onChange,
  disabled,
  t,
}: {
  method: WalletMethod;
  onChange: (value: WalletMethod) => void;
  disabled?: boolean;
  t: (key: string) => string;
}) {
  return (
    <div
      data-wallet-methods
      className="wallet-methods"
      role="group"
      aria-label={t("payment_method")}
    >
      {(
        [
          { id: "kpay", name: "KBZ Pay", image: "/kPay.jpg" },
          { id: "wave", name: "WavePay", image: "/wavepay.png" },
        ] as const
      ).map((item) => (
        <button
          key={item.id}
          type="button"
          disabled={disabled}
          aria-pressed={method === item.id}
          onClick={() => onChange(item.id)}
        >
          <img src={item.image} alt="" />
          <span>{item.name}</span>
          {method === item.id && <FaCheckCircle aria-hidden="true" />}
        </button>
      ))}
    </div>
  );
}
export function WalletField({
  id,
  label,
  icon,
  error,
  help,
  children,
}: {
  id: string;
  label: ReactNode;
  icon: ReactNode;
  error?: string;
  help?: ReactNode;
  children: ReactNode;
}) {
  return (
    <div className="wallet-field">
      <label htmlFor={id}>{label}</label>
      <div className={`wallet-input${error ? " invalid" : ""}`}>
        {icon}
        {children}
      </div>
      {error && (
        <p id={`${id}-error`} role="alert" className="wallet-field-error">
          {error}
        </p>
      )}
      {help && <div className="wallet-field-help">{help}</div>}
    </div>
  );
}
export function WalletRecipient({
  name,
  phone,
  copyLabel,
  onCopy,
  title,
  nameLabel,
}: {
  name: string;
  phone: string;
  copyLabel: string;
  onCopy: () => void;
  title: string;
  nameLabel: string;
}) {
  return (
    <section data-wallet-recipient className="wallet-recipient">
      <div className="wallet-card-heading">{title}</div>
      <div className="wallet-recipient-row">
        <div>
          <span className="wallet-recipient-name-label">{nameLabel}</span>
          <strong>{name}</strong>
          <span dir="ltr">{phone}</span>
        </div>
        <button type="button" aria-label={copyLabel} onClick={onCopy}>
          <FaCopy aria-hidden="true" />
          <span>{copyLabel}</span>
        </button>
      </div>
    </section>
  );
}
export function WalletHistory({
  payoutType,
  rows,
  title,
  t,
}: {
  payoutType?:'withdraw'|'commission';
  rows: PaymentRequestView[];
  title: string;
  t: (key: string) => string;
}) {
  const [historyOpen,setHistoryOpen]=useState(false);
  return (<>
    <details data-wallet-history className="wallet-disclosure">
      <summary>
        {title}
        <span>{rows.length}</span>
      </summary>
      <button type="button" className="wallet-open-history" data-open-payment-history onClick={()=>setHistoryOpen(true)}>{t('h_title')}</button>
      {rows.length ? (
        <ul className="wallet-history-list">
          {rows.map((row) => (
            <li key={row.id}>
              <details>
                <summary>
                  <div>
                    <strong>
                      {Number(row.amount).toLocaleString("en-US")}{" "}
                      {t("currency_short")}
                    </strong>
                    <small>
                      #{row.id} ·{" "}
                      {row.method === "kpay" ? "KBZ Pay" : "WavePay"}
                    </small>
                    {row.created_at&&<time dateTime={row.created_at}>{formatDate(row.created_at,'datetime')}</time>}
                    {row.transfer_reference_last5&&<small data-transfer-last5>{t('withdraw_transfer_last5')} — <b dir="ltr">{row.transfer_reference_last5}</b></small>}
                  </div>
                  <span
                    className={`wallet-status ${normalizeStatus(row.status)}`}
                  >
                    {statusText(row.status)}
                  </span>
                </summary>
                {row.has_payout_receipt&&payoutType&&<PayoutReceipt id={row.id} type={payoutType} t={t}/>}
                <dl>
                  <div>
                    <dt>{t("account_name")}</dt>
                    <dd>{row.acc_name}</dd>
                  </div>
                  <div>
                    <dt>{t("phone_number")}</dt>
                    <dd dir="ltr">{row.acc_number}</dd>
                  </div>
                  {row.transaction_number && (
                    <div>
                      <dt>{t("transaction_id")}</dt>
                      <dd>{row.transaction_number}</dd>
                    </div>
                  )}
                  {normalizeStatus(row.status)==='completed'&&row.updated_at&&<div><dt>{t('wallet_completed_at')}</dt><dd><time dateTime={row.updated_at}>{formatDate(row.updated_at,'datetime')}</time></dd></div>}
                  {Boolean(row.reason || row.cancel_reason) && (
                    <div>
                      <dt>{t("reason_label")}</dt>
                      <dd>
                        {pickText(
                          (row.reason || row.cancel_reason) as Parameters<
                            typeof pickText
                          >[0],
                        )}
                      </dd>
                    </div>
                  )}
                </dl>
              </details>
            </li>
          ))}
        </ul>
      ) : (
        <p className="wallet-empty">{t("no_record")}</p>
      )}
    </details>
    {historyOpen&&<PaymentHistoryPanel initialType={payoutType||'deposit'} onClose={()=>setHistoryOpen(false)}/>}
  </>);
}
