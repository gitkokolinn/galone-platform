export default function PaymentSteps({ t }: { t: (key: string) => string }) {
  return (
    <ol
      aria-label={t("wallet_deposit_steps")}
      data-payment-steps
      className="wallet-payment-steps"
    >
      {["wallet_step_method", "wallet_step_transfer", "wallet_step_submit"].map(
        (key, i) => (
          <li key={key}>
            <span aria-hidden="true">{i + 1}</span>
            <span>{t(key)}</span>
          </li>
        ),
      )}
    </ol>
  );
}
