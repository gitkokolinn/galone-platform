import { cohortPlayerFilters } from "../../../shared/ownerCohortLinks";
import Pagination from "../components/Pagination";
import { useState } from "react";
import { Link } from "react-router-dom";
import { insightsApi } from "./api";
import { useFinanceAction, downloadOwnerFile } from "./financeUi";
import { reportMoney } from "../../../shared/ownerFinance";
import { ownerLink, today } from "./model";
import { ledgerTime } from "../lib/format";
import QueryError from "../components/QueryError";
import Disclosure from "../components/Disclosure";
export function DayCloses({ filters }) {
  const [page, setPage] = useState(1),
    r = insightsApi.useFinanceDataQuery({
      path: "closes",
      from: filters.from,
      to: filters.to,
      page,
    }),
    [day, setDay] = useState(
      filters.to < today()
        ? filters.to
        : new Date(Date.parse(today()) - 86400000).toISOString().slice(0, 10),
    ),
    [reviewed, setReviewed] = useState(false),
    [reason, setReason] = useState("initial"),
    [selected, setSelected] = useState(""),
    [error, setError] = useState(""),
    action = useFinanceAction("closes");
  const detail = insightsApi.useFinanceDataQuery(
      { path: "closes/" + selected },
      { skip: !selected },
    ),
    prior = r.currentData?.latest_revisions?.[day] || 0;
  return (
    <div className="ow-finance-panel">
      {action.feedback}
      {r.error && <QueryError error={r.error} retry={r.refetch} />}
      <form
        onSubmit={(e) => {
          e.preventDefault();
          action.submit(
            "closes",
            { day, costs_reviewed: reviewed, reason, expected_revision: prior },
            (data) => {
              setSelected(String(data.id));
              setReviewed(false);
            },
          );
        }}
      >
        <fieldset disabled={action.locked}>
          <div className="ow-filter-grid">
            <label>
              နေ့ချုပ်ရက် (မြန်မာ 00:00 — 24:00)
              <input
                required
                type="date"
                max={new Date(Date.parse(today()) - 86400000)
                  .toISOString()
                  .slice(0, 10)}
                value={day}
                onChange={(e) => setDay(e.target.value)}
              />
            </label>
            <label>
              သိမ်းရသည့်အကြောင်း
              <select
                value={reason}
                onChange={(e) => setReason(e.target.value)}
              >
                {Object.entries({
                  initial: "ပထမဆုံး နေ့ချုပ်",
                  cost_correction: "စရိတ်ဖြည့်စွက်/ပြင်ဆင်",
                  payment_update: "ငွေပေးချေမှုဖြည့်စွက်",
                  result_correction: "ရလဒ်စာရင်းပြင်ဆင်",
                }).map(([v, l]) => (
                  <option key={v} value={v}>
                    {l}
                  </option>
                ))}
              </select>
            </label>
          </div>
          <label className="ow-check">
            <input
              type="checkbox"
              required
              checked={reviewed}
              onChange={(e) => setReviewed(e.target.checked)}
            />
            ဤရက်အတွက် စရိတ်စုံလင်မှုကို စစ်ပြီးပါပြီ
          </label>
          <button className="ow-primary" disabled={!reviewed}>
            နေ့ချုပ် မူ {prior + 1} သိမ်းမည်
          </button>
        </fieldset>
      </form>
      <p className="ow-note">
        နေ့ချုပ်ဟောင်းကို အစားမထိုးပါ။ ပွဲဖွင့်ချိန်မှ ပိတ်ချိန်အလိုက် မဟုတ်ဘဲ
        မြန်မာပြက္ခဒိန်ရက်အလိုက် ဖြစ်ပါသည်။ စောင့်ဆိုင်းတောင်းဆိုချက်များကို
        ဆက်လက်စောင့်ဆိုင်းစာရင်းအဖြစ် ထိန်းထားပါသည်။
      </p>
      <ul className="ow-simple-list">
        {r.currentData?.data.map((row) => (
          <li key={row.id}>
            <button
              className="ow-button"
              onClick={() => setSelected(String(row.id))}
            >
              {String(row.day).slice(0, 10)} · မူ {row.revision}
            </button>
            <span>{ledgerTime(row.created_at)}</span>
            <button
              className="ow-button"
              onClick={() =>
                downloadOwnerFile(
                  "closes/" + row.id + "/export",
                  {},
                  "day-close-" + row.id + ".csv",
                ).catch((e) => setError(e.message))
              }
            >
              CSV ယူမည်
            </button>
          </li>
        ))}
      </ul>
      <Pagination
        page={page}
        totalPages={r.currentData?.total_pages || 1}
        onChange={setPage}
      />
      {error && (
        <p role="alert" className="ow-error">
          {error}
        </p>
      )}
      {detail.error && (
        <QueryError error={detail.error} retry={detail.refetch} />
      )}{" "}
      {detail.currentData && (
        <section className="ow-card">
          <h3>
            နေ့ချုပ် {detail.currentData.close.day} · မူ{" "}
            {detail.currentData.close.revision}
          </h3>
          <dl className="ow-ledger">
            {[
              ["ပွဲအမြတ်", "game_gross"],
              ["လုပ်ငန်းစရိတ်", "operating_expenses"],
              ["စရိတ်နုတ်ပြီးအမြတ်", "net_profit"],
              ["ငွေစီးဆင်းမှု", "cash_flow"],
            ].map(([l, k]) => (
              <div key={k}>
                <dt>{l}</dt>
                <dd>{reportMoney(detail.currentData.totals[k])}</dd>
              </div>
            ))}
          </dl>
          <p className="ow-note">
            {detail.currentData.quality.legacy_commission_bets
              ? "အဟောင်းမိတ်ဆက်ခ ခန့်မှန်းချက် ပါဝင်သည်။"
              : "စရိတ်စစ်ဆေးပြီးသော မှတ်တမ်း။"}{" "}
            စာရင်းအချိန် — {ledgerTime(detail.currentData.range.as_of)}
          </p>
        </section>
      )}
    </div>
  );
}
export function PlayerCohorts({ filters }) {
  const r = insightsApi.useFinanceDataQuery({
      path: "cohorts",
      from: filters.from,
      to: filters.to,
    }),
    d = r.currentData,
    playerFilters = d ? cohortPlayerFilters(filters, d.observed_at) : null;
  return (
    <>
      {r.error && <QueryError error={r.error} retry={r.refetch} />}{" "}
      {d && (
        <>
          <div className="ow-summary-strip">
            {[
              ["အကောင့်ဖွင့်သူ", "registered"],
              ["ပထမငွေသွင်းသူ", "first_deposit"],
              ["ပထမပြီးဆုံးကစားသူ", "first_settled_play"],
            ].map(([l, k]) => (
              <span key={k}>
                {l} <b>{d.summary[k]}</b>
              </span>
            ))}
          </div>
          <div className="ow-toolbar">
            {[
              ["funded", "ငွေသွင်းထားသူ"],
              ["bonus_only", "ငွေမသွင်းဘဲ ကစားထားသူ"],
              ["no_deposit", "ငွေမသွင်းရသေးသူ"],
            ].map(([v, l]) => (
              <Link
                key={v}
                className="ow-button"
                to={ownerLink("/users", playerFilters, {
                  ...playerFilters,
                  funding: v,
                })}
              >
                {l}
              </Link>
            ))}
            <Link
              className="ow-button"
              to={ownerLink("/users", playerFilters, {
                ...playerFilters,
                funding: "never_settled",
              })}
            >
              ပြီးဆုံးကစားမှုမရှိသူ
            </Link>
          </div>
          <p className="ow-note">
            လူစာရင်းတွင် အကောင့်ဖွင့်ရက်အလိုက် ရွေးပြီး စစ်ဆေးချိန်အထိ
            ငွေသွင်း/ပြီးဆုံးကစားမှုရှိမရှိ စစ်ထားသည်။ ငွေစာရင်းကော်လံများကို
            အများဆုံး နောက်ဆုံး 366 ရက်အတွင်း ပြပါမည်။
          </p>
          <div className="ow-table-wrap">
            <table className="ow-table">
              <thead>
                <tr>
                  <th>အကောင့်ဖွင့်သည့်အပတ်</th>
                  <th>အကောင့်သစ်</th>
                  <th>ပထမငွေသွင်း / ကစား</th>
                  <th>D7 ပြန်သုံးသူ / စစ်နိုင်သူ</th>
                  <th>D30 ပြန်သုံးသူ / စစ်နိုင်သူ</th>
                </tr>
              </thead>
              <tbody>
                {d.data.map((row) => (
                  <tr key={row.week}>
                    <td>{String(row.week).slice(0, 10)}</td>
                    <td>{row.registered}</td>
                    <td>
                      {row.first_deposit} / {row.first_settled_play}
                    </td>
                    <td>
                      {row.d7_returned} / {row.d7_eligible} ·{" "}
                      {row.d7_percent == null
                        ? "အချိန်/မှတ်တမ်း မပြည့်သေး"
                        : row.d7_percent + "%"}
                    </td>
                    <td>
                      {row.d30_returned} / {row.d30_eligible} ·{" "}
                      {row.d30_percent == null
                        ? "အချိန်/မှတ်တမ်း မပြည့်သေး"
                        : row.d30_percent + "%"}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <p className="ow-note">
            {d.definition} ရွေးထားသောကာလတွင် အကောင့်ဖွင့်သူများကို
            ယခုစစ်ဆေးချိန်အထိ လိုက်ကြည့်ထားပါသည်။
          </p>
        </>
      )}
    </>
  );
}
export function AgentContribution({ filters }) {
  const r = insightsApi.useFinanceDataQuery({
      path: "agent-contribution",
      from: filters.from,
      to: filters.to,
    }),
    d = r.currentData;
  return (
    <Disclosure
      title="တိုက်ရိုက်အဖွဲ့မှ ဖြစ်ပေါ်သောရလဒ်"
      hint="မိတ်ဆက်ထားသူ အရေအတွက်ထက် ပွဲအမြတ်၊ ဆုကြေးနှင့် မိတ်ဆက်ခကိုပါ ကြည့်ပါ"
    >
      {r.error && <QueryError error={r.error} retry={r.refetch} />}{" "}
      {d && (
        <>
          <p className="ow-note">{d.basis}</p>
          <div className="ow-table-wrap">
            <table className="ow-table">
              <thead>
                <tr>
                  <th>မိတ်ဆက်သူ</th>
                  <th>တိုက်ရိုက် / ကစားသူ</th>
                  <th>ပထမငွေသွင်း / ပြန်သုံးသူ</th>
                  <th>ပွဲအမြတ်</th>
                  <th>ဆုကြေး / မိတ်ဆက်ခ</th>
                  <th>လုပ်ငန်းစရိတ်မနုတ်မီ</th>
                </tr>
              </thead>
              <tbody>
                {d.data.map((row) => (
                  <tr key={row.agent_id}>
                    <td>
                      <Link
                        className="ow-account-link"
                        to={ownerLink("/agents/" + row.agent_id, filters)}
                      >
                        {row.username} · #{row.agent_id}
                      </Link>
                    </td>
                    <td>
                      {row.direct_players} / {row.played}
                    </td>
                    <td>
                      {row.first_deposit || 0} / {row.returned || 0}
                    </td>
                    <td>{reportMoney(row.game_gross)}</td>
                    <td>
                      {reportMoney(Number(row.bonus) + Number(row.cashback))} /{" "}
                      {reportMoney(row.commission)}
                    </td>
                    <td
                      className={
                        Number(row.net_profit) < 0
                          ? "ow-negative"
                          : "ow-positive"
                      }
                    >
                      {reportMoney(row.net_profit)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </>
      )}
    </Disclosure>
  );
}
