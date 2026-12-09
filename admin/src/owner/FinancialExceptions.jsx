import { useState } from "react";
import { Link } from "react-router-dom";
import { insightsApi } from "./api";
import { useFinanceAction } from "./financeUi";
import { reportMoney } from "../../../shared/ownerFinance";
import { ledgerTime } from "../lib/format";
import QueryError from "../components/QueryError";
import Disclosure from "../components/Disclosure";
export default function FinancialExceptions({ compact = false }) {
  const [include, setInclude] = useState(false),
    [form, setForm] = useState(null),
    r = insightsApi.useFinanceDataQuery(
      { path: "exceptions", include_acknowledged: include ? "true" : "false" },
      { pollingInterval: 60000, skipPollingIfUnfocused: true },
    ),
    d = r.currentData,
    action = useFinanceAction("exceptions");
  if (compact)
    return (
      <>
        {r.error && <QueryError error={r.error} retry={r.refetch} />}{" "}
        {d?.data.length > 0 && (
          <Link className="ow-error ow-account-link" to="/alerts">
            ငွေစာရင်းဆိုင်ရာ စစ်ဆေးရန် {d.data.length} ခု ရှိပါသည်။
            အသေးစိတ်ကြည့်မည် →
          </Link>
        )}
      </>
    );
  return (
    <Disclosure
      title="လုပ်ငန်းနှင့် ငွေစာရင်း သတိပေးချက်များ"
      defaultOpen
      hint="စောင့်ဆိုင်းချိန်၊ ပွဲအရှုံးနှင့် စာရင်းကွာခြားမှု"
    >
      {r.error && <QueryError error={r.error} retry={r.refetch} />}{" "}
      {action.feedback}
      {d && (
        <>
          <div className="ow-summary-strip">
            {d.aging.map((a) => (
              <span key={a.type}>
                {a.label}{" "}
                <b>
                  {a.count} ခု · {reportMoney(a.amount)}
                </b>
                <small> အကြာဆုံး — {ledgerTime(a.oldest_at)}</small>
              </span>
            ))}
          </div>
          <div className="ow-toolbar">
            <label className="ow-check">
              <input
                type="checkbox"
                checked={include}
                onChange={(e) => setInclude(e.target.checked)}
              />
              စစ်ပြီးဖြစ်သော သတိပေးချက်ပါ ကြည့်မည်
            </label>
            <button
              className="ow-button"
              disabled={r.isFetching}
              onClick={r.refetch}
            >
              ပြန်စစ်မည်
            </button>
          </div>
          <ul className="ow-simple-list">
            {d.data.map((c) => (
              <li key={c.key}>
                <span>
                  <strong>{c.title}</strong>
                  <small>{c.detail}</small>
                </span>
                <Link className="ow-button" to={c.to}>
                  အသေးစိတ်
                </Link>
                {c.acknowledged ? (
                  <span className="ow-state">စစ်ပြီး</span>
                ) : (
                  <button
                    className="ow-button"
                    disabled={action.locked}
                    onClick={() =>
                      action.submit("exceptions/acknowledge", {
                        case_key: c.key,
                        material_hash: c.material_hash,
                      })
                    }
                  >
                    စစ်ပြီးအဖြစ် မှတ်မည်
                  </button>
                )}
              </li>
            ))}
          </ul>
          {!d.data.length && (
            <p className="ow-note">
              လက်ရှိသတ်မှတ်ချက်အရ စစ်ဆေးရန် သတိပေးချက် မရှိပါ။
            </p>
          )}
          <Disclosure
            title="သတိပေးမည့် သတ်မှတ်ချက်များ"
            hint="ပမာဏ/အချိန်ကို သတ်မှတ်မှသာ သက်ဆိုင်ရာ သတိပေးချက် တက်ပါမည်"
          >
            <button
              className="ow-button"
              onClick={() => setForm({ ...d.settings })}
            >
              သတ်မှတ်ချက်ပြင်ရန်
            </button>
            {form && (
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  action.submit(
                    "settings",
                    { settings: form, expected_version: d.version },
                    () => setForm(null),
                  );
                }}
              >
                <fieldset disabled={action.locked}>
                  <div className="ow-filter-grid">
                    {[
                      [
                        "pending_minutes",
                        "စောင့်ဆိုင်းချိန် အများဆုံး (မိနစ်)",
                      ],
                      ["game_loss", "ယနေ့ပွဲအရှုံး (ကျပ်)"],
                      ["rejection_percent", "ယနေ့ပယ်ချနှုန်း (%)"],
                      [
                        "rejection_minimum",
                        "ပယ်ချနှုန်းတွက်မည့် အနည်းဆုံးတောင်းဆိုချက်",
                      ],
                    ].map(([k, l]) => (
                      <label key={k}>
                        {l}
                        <input
                          inputMode="numeric"
                          value={form[k] ?? ""}
                          placeholder="မသုံးလျှင် ချန်ထားပါ"
                          onChange={(e) =>
                            setForm({ ...form, [k]: e.target.value })
                          }
                        />
                      </label>
                    ))}
                  </div>
                  <button className="ow-primary">သတ်မှတ်ချက်သိမ်းမည်</button>
                </fieldset>
              </form>
            )}
            <p className="ow-note">
              တူညီသောအခြေအနေကို စစ်ပြီးမှတ်ထားလျှင် အချိန်ကြာသွားရုံဖြင့်
              ပြန်မတက်ပါ။ အချက်အလက်အသစ်ရှိမှ ပြန်တက်ပါသည်။ ဤသတိပေးချက်များက
              အကောင့်ကို အလိုအလျောက်မပိတ်ပါ။
            </p>
          </Disclosure>
        </>
      )}
    </Disclosure>
  );
}
