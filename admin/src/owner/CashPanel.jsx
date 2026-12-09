import { useState } from "react";
import { insightsApi } from "./api";
import { useFinanceAction } from "./financeUi";
import { reportMoney } from "../../../shared/ownerFinance";
import QueryError from "../components/QueryError";
import { ledgerTime } from "../lib/format";
import Disclosure from "../components/Disclosure";
const nowLocal = () =>
  new Date(Date.now() + 390 * 60000).toISOString().slice(0, 16);
export default function CashPanel({ liabilities }) {
  const r = insightsApi.useFinanceDataQuery({ path: "cash" }),
    accounts = insightsApi.useFinanceDataQuery({ path: "cash/accounts" }),
    action = useFinanceAction("cash"),
    [account, setAccount] = useState({ name: "", provider: "kbz" }),
    [balances, setBalances] = useState({}),
    [at, setAt] = useState(nowLocal),
    [opening, setOpening] = useState(false),
    [complete, setComplete] = useState(false),
    [adjust, setAdjust] = useState({
      account_id: "",
      kind: "capital_in",
      amount: "",
      occurred_at: nowLocal(),
    });
  const d = r.currentData,
    check = d?.reconciliation;
  return (
    <div className="ow-finance-panel">
      {action.feedback}
      {r.error && <QueryError error={r.error} retry={r.refetch} />}
      <section className="ow-card">
        <h3>ကစားသူများကို ပေးရန်ရှိငွေ · လက်ရှိ</h3>
        <dl className="ow-ledger">
          {[
            ["ကစားသူလက်ကျန်", liabilities?.wallet_balance],
            ["ငွေထုတ်အတွက် ထိန်းထားငွေ", liabilities?.withdraw_hold],
            ["မိတ်ဆက်ခလက်ကျန်", liabilities?.commission_balance],
            ["ပေးရန်ရှိငွေ စုစုပေါင်း", liabilities?.total],
          ].map(([l, v]) => (
            <div key={l}>
              <dt>{l}</dt>
              <dd>{v == null ? "—" : reportMoney(v)}</dd>
            </div>
          ))}
        </dl>
        <details className="ow-extra">
          <summary>ရလဒ် / ရယူမှု စောင့်ဆိုင်းစာရင်း</summary>
          <dl className="ow-ledger">
            {[
              ["ရလဒ်စောင့်လောင်းကြေး", "stakes"],
              [
                "မပြီးဆုံးပွဲမှ မိတ်ဆက်ခ (လက်ကျန်ထဲ ပါပြီး)",
                "earned_commission",
              ],
              ["မရယူရသေးသော ဆုကြေး", "bonuses"],
            ].map(([label, key]) => (
              <div key={key}>
                <dt>{label}</dt>
                <dd>
                  {liabilities?.pending?.[key] == null
                    ? "—"
                    : reportMoney(liabilities.pending[key])}
                </dd>
              </div>
            ))}
          </dl>
          {Number(liabilities?.pending?.legacy_commission_bets) > 0 && (
            <p className="ow-note">
              အဟောင်းအလောင်းများ၏ စောင့်ဆိုင်းမိတ်ဆက်ခတွင် ခန့်မှန်းချက်
              ပါဝင်ပါသည်။
            </p>
          )}
        </details>
        <p className="ow-note">
          ငွေထုတ်စောင့်ဆိုင်းငွေသည် ထိန်းထားငွေထဲတွင် ပါပြီး၊
          မိတ်ဆက်ခထုတ်စောင့်ငွေသည် မိတ်ဆက်ခလက်ကျန်ထဲတွင် ပါပြီးဖြစ်၍
          ထပ်မပေါင်းပါ။ မပြီးဆုံးလောင်းကြေးနှင့် မရယူရသေးသောဆုကြေးကို
          သီးခြားစောင့်ဆိုင်းစာရင်းအဖြစ်သာ စစ်ဆေးပါ။
        </p>
      </section>
      <section className="ow-card">
        <h3>အမှန်တကယ်ငွေလက်ကျန်နှင့် စာရင်းကိုက်ညီမှု</h3>
        {check ? (
          <>
            <p className="ow-note">
              {ledgerTime(check.from)} — {ledgerTime(check.until)}
            </p>
            <dl className="ow-ledger">
              {[
                ["အစလက်ကျန်", check.opening],
                ["စနစ်အရ ရှိသင့်ငွေ", check.expected],
                ["စစ်ဆေးထားသော လက်ကျန်", check.actual],
                ["ကွာခြားငွေ", check.difference],
              ].map(([l, v]) => (
                <div key={l}>
                  <dt>{l}</dt>
                  <dd
                    className={
                      l === "ကွာခြားငွေ" && Number(v) !== 0 ? "ow-negative" : ""
                    }
                  >
                    {reportMoney(v)}
                  </dd>
                </div>
              ))}
            </dl>
          </>
        ) : (
          <p className="ow-note">
            အစလက်ကျန်နှင့် နောက်စစ်ဆေးချိန်လက်ကျန်ကို အကောင့်အားလုံးအတွက်
            မှတ်တမ်းတင်ပြီးမှ ကိုက်ညီမှုကို တွက်ပြနိုင်ပါမည်။
          </p>
        )}
        <p className="ow-note">
          {d?.note} ဘဏ်/ငွေသိမ်းရာအကောင့်အားလုံး ပါဝင်မှုနှင့် ပြင်ပငွေဝင်/ထွက်
          စုံလင်မှုကို စစ်ဆေးပေးပါ။
        </p>
      </section>
      <Disclosure
        title="ငွေသိမ်းရာအကောင့်များ"
        hint="KBZPay၊ WavePay၊ ဘဏ်နှင့် လက်ဝယ်ငွေ"
      >
        <form
          onSubmit={(e) => {
            e.preventDefault();
            action.submit(
              "cash/accounts" + (account.id ? "/" + account.id : ""),
              {
                ...account,
                ...(account.id ? { expected_version: account.version } : {}),
              },
              () => setAccount({ name: "", provider: "kbz" }),
            );
          }}
        >
          <fieldset disabled={action.locked}>
            <div className="ow-filter-grid">
              <label>
                အကောင့်အမည်
                <input
                  required
                  maxLength={100}
                  value={account.name}
                  onChange={(e) =>
                    setAccount({ ...account, name: e.target.value })
                  }
                />
              </label>
              <label>
                အမျိုးအစား
                <select
                  value={account.provider}
                  onChange={(e) =>
                    setAccount({ ...account, provider: e.target.value })
                  }
                >
                  {Object.entries({
                    kbz: "KBZPay",
                    wave: "WavePay",
                    bank: "ဘဏ်",
                    cash: "လက်ဝယ်ငွေ",
                    other: "အခြား",
                  }).map(([v, l]) => (
                    <option value={v} key={v}>
                      {l}
                    </option>
                  ))}
                </select>
              </label>
            </div>
            <button className="ow-primary">
              {account.id ? "အကောင့်ပြင်မည်" : "အကောင့်ထည့်မည်"}
            </button>
          </fieldset>
        </form>
        <ul className="ow-simple-list">
          {accounts.currentData?.data.map((a) => (
            <li key={a.id}>
              <span>
                {a.name} · {a.provider}
                {!Number(a.active) ? " · ရပ်ထား" : ""}
              </span>
              <div className="ow-toolbar">
                <button
                  className="ow-button"
                  disabled={action.locked}
                  onClick={() =>
                    setAccount({ ...a, active: !!Number(a.active) })
                  }
                >
                  ပြင်မည်
                </button>
                <button
                  className="ow-button"
                  disabled={action.locked}
                  onClick={() =>
                    action.submit("cash/accounts/" + a.id, {
                      ...a,
                      active: !Number(a.active),
                      expected_version: a.version,
                    })
                  }
                >
                  {Number(a.active) ? "ရပ်ထားမည်" : "ပြန်သုံးမည်"}
                </button>
              </div>
            </li>
          ))}
        </ul>
      </Disclosure>
      <Disclosure
        title="လက်ကျန် စစ်ဆေးမှတ်တမ်းတင်ရန်"
        hint="ဘဏ်/Wallet ကို စစ်ပြီး လက်ကျန်အမှန်ကို ဖြည့်ပါ"
      >
        <form
          onSubmit={(e) => {
            e.preventDefault();
            action.submit(
              "cash/checks",
              {
                as_of: at + ":00+06:30",
                opening,
                complete,
                balances: Object.entries(balances)
                  .filter(([, v]) => v !== "")
                  .map(([account_id, amount]) => ({ account_id, amount })),
              },
              () => {
                setBalances({});
                setOpening(false);
              },
            );
          }}
        >
          <fieldset disabled={action.locked}>
            <div className="ow-filter-grid">
              <label>
                စစ်ဆေးချိန် (မြန်မာ)
                <input
                  type="datetime-local"
                  required
                  value={at}
                  onChange={(e) => setAt(e.target.value)}
                />
              </label>
              {d?.accounts.map((a) => (
                <label key={a.id}>
                  {a.name} လက်ကျန် (ကျပ်ပြည့်)
                  <input
                    inputMode="numeric"
                    value={balances[a.id] || ""}
                    onChange={(e) =>
                      setBalances({ ...balances, [a.id]: e.target.value })
                    }
                  />
                </label>
              ))}
            </div>
            <label className="ow-check">
              <input
                type="checkbox"
                checked={opening}
                onChange={(e) => setOpening(e.target.checked)}
              />
              ကိုက်ညီမှုတွက်ရန် အစလက်ကျန်အဖြစ် သတ်မှတ်မည်
            </label>
            <label className="ow-check">
              <input
                type="checkbox"
                checked={complete}
                onChange={(e) => setComplete(e.target.checked)}
              />
              ငွေသိမ်းရာအကောင့်အားလုံး ပါဝင်ပြီး အချိန်တူလက်ကျန်ဖြစ်ကြောင်း
              စစ်ပြီးပါပြီ
            </label>
            <button className="ow-primary">လက်ကျန် မှတ်တမ်းတင်မည်</button>
          </fieldset>
        </form>
        <ul className="ow-simple-list">
          {d?.checks.map((c) => (
            <li key={c.id}>
              <span>
                {ledgerTime(c.as_of)} · {c.complete ? "အကောင့်စုံ" : "မစုံသေး"}
                {c.opening ? " · အစလက်ကျန်" : ""}
              </span>
              <b>
                {reportMoney(
                  c.balances.reduce((n, b) => n + Number(b.amount), 0),
                )}
              </b>
            </li>
          ))}
        </ul>
      </Disclosure>
      <Disclosure
        title="ပြင်ပအရင်းငွေဝင်/ထွက်"
        hint="ငွေသွင်း/ငွေထုတ် request နှင့် စရိတ်တွင် ပါပြီးငွေကို ထပ်မထည့်ပါနှင့်"
      >
        <form
          onSubmit={(e) => {
            e.preventDefault();
            action.submit(
              "cash/adjustments",
              { ...adjust, occurred_at: adjust.occurred_at + ":00+06:30" },
              () => setAdjust({ ...adjust, amount: "" }),
            );
          }}
        >
          <fieldset disabled={action.locked}>
            <div className="ow-filter-grid">
              <label>
                အကောင့်
                <select
                  required
                  value={adjust.account_id}
                  onChange={(e) =>
                    setAdjust({ ...adjust, account_id: e.target.value })
                  }
                >
                  <option value="">ရွေးပါ</option>
                  {d?.accounts.map((a) => (
                    <option key={a.id} value={a.id}>
                      {a.name}
                    </option>
                  ))}
                </select>
              </label>
              <label>
                အမျိုးအစား
                <select
                  value={adjust.kind}
                  onChange={(e) =>
                    setAdjust({ ...adjust, kind: e.target.value })
                  }
                >
                  {Object.entries({
                    capital_in: "အရင်းငွေထည့်",
                    capital_out: "အရင်းငွေထုတ်",
                    correction_in: "ပြင်ပငွေဝင်ပြင်ဆင်",
                    correction_out: "ပြင်ပငွေထွက်ပြင်ဆင်",
                  }).map(([v, l]) => (
                    <option key={v} value={v}>
                      {l}
                    </option>
                  ))}
                </select>
              </label>
              <label>
                ပမာဏ
                <input
                  required
                  inputMode="numeric"
                  value={adjust.amount}
                  onChange={(e) =>
                    setAdjust({ ...adjust, amount: e.target.value })
                  }
                />
              </label>
              <label>
                အမှန်တကယ်အချိန်
                <input
                  type="datetime-local"
                  required
                  value={adjust.occurred_at}
                  onChange={(e) =>
                    setAdjust({ ...adjust, occurred_at: e.target.value })
                  }
                />
              </label>
            </div>
            <button className="ow-primary">မှတ်တမ်းတင်မည်</button>
          </fieldset>
        </form>
        <ul className="ow-simple-list">
          {d?.adjustments.map((a) => (
            <li key={a.id}>
              {ledgerTime(a.occurred_at)} · {a.name} · {a.kind}
              <b>{reportMoney(a.amount)}</b>
            </li>
          ))}
        </ul>
      </Disclosure>
    </div>
  );
}
