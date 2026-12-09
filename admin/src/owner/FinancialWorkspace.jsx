import ReportSchedule from "./ReportSchedule";
import FinancialExceptions from "./FinancialExceptions";
import { DayCloses, PlayerCohorts } from "./OwnerAnalysis";
import { useState, lazy, Suspense } from "react";
import { Link, useLocation } from "react-router-dom";
const FinancialChart = lazy(() => import("./FinancialChart"));
import { insightsApi } from "./api";
import { reportMoney } from "../../../shared/ownerFinance";
import {
  groupReportDays,
  reportFields,
  reportBucketRange,
} from "../../../shared/ownerReportGroups";
import { financialLabels } from "./financialLabels";
import { downloadOwnerFile } from "./financeUi";
import { ownerLink } from "./model";
import { ledgerTime } from "../lib/format";
import QueryError from "../components/QueryError";
import Disclosure from "../components/Disclosure";
import Pagination from "../components/Pagination";
import ExpensePanel from "./ExpensePanel";
import CashPanel from "./CashPanel";
function EntryList({ kind, filters, asOf }) {
  const [page, setPage] = useState(1),
    location = useLocation(),
    r = insightsApi.useFinanceDataQuery({
      path: "entries",
      kind,
      from: filters.from,
      to: filters.to,
      as_of: asOf,
      page,
    });
  return (
    <>
      {r.error && <QueryError error={r.error} retry={r.refetch} />}
      <div className="ow-table-wrap">
        <table className="ow-table">
          <thead>
            <tr>
              <th>မှတ်တမ်း</th>
              <th>အချိန်</th>
              <th>ပမာဏ / ပြန်ပေးငွေ</th>
              <th>ကစားသူ</th>
            </tr>
          </thead>
          <tbody>
            {r.currentData?.data.map((row) => (
              <tr key={row.id}>
                <td>
                  #{row.id}
                  {row.play_id && <small>ပွဲ #{row.play_id}</small>}
                </td>
                <td>{ledgerTime(row.occurred_at)}</td>
                <td>
                  {reportMoney(row.amount ?? row.stake)}
                  {row.payout != null && (
                    <small>
                      ပြန်ပေး {reportMoney(row.payout)} · မိတ်ဆက်ခ{" "}
                      {reportMoney(row.commission)}
                    </small>
                  )}
                </td>
                <td>
                  <Link
                    className="ow-account-link"
                    to={"/users/" + row.user_id}
                    state={{
                      ownerReturn:
                        location.pathname +
                        "?" +
                        new URLSearchParams({
                          ...Object.fromEntries(
                            new URLSearchParams(location.search),
                          ),
                          finance: kind === "games" ? "games" : "cash",
                        }) +
                        "#owner-finance-detail",
                    }}
                  >
                    အကောင့် #{row.user_id} ကြည့်မည်
                  </Link>
                </td>
              </tr>
            ))}
            {r.isFetching && !r.currentData && (
              <tr>
                <td colSpan={4}>စာရင်းဖတ်နေသည်…</td>
              </tr>
            )}
            {r.currentData && !r.currentData.data.length && (
              <tr>
                <td colSpan={4}>ဤကာလအတွက် စာရင်းမရှိပါ။</td>
              </tr>
            )}
          </tbody>
        </table>
      </div>
      <Pagination
        page={page}
        totalPages={r.currentData?.total_pages || 1}
        onChange={setPage}
      />
    </>
  );
}
export default function FinancialWorkspace({ filters, update, attention = 0, children }) {
  const r = insightsApi.useFinanceReportQuery(
      { from: filters.from, to: filters.to, compare: filters.compare },
      { pollingInterval: 60000, skipPollingIfUnfocused: true },
    ),
    d = r.currentData,
    [section, setSectionValue] = useState(
      ["profit", "games", "cash", "expenses"].includes(filters.finance)
        ? filters.finance
        : "profit",
    ),
    [visited, setVisited] = useState([
      "profit",
      ...(["games", "cash", "expenses"].includes(filters.finance)
        ? [filters.finance]
        : []),
    ]),
    [unit, setUnit] = useState("day"),
    [page, setPage] = useState(1),
    [columns, setColumns] = useState([
      "game_gross",
      "total_cost",
      "net_profit",
      "cash_flow",
    ]),
    [error, setError] = useState("");
  const totals = d?.totals,
    groups = d ? groupReportDays(d.daily, unit) : [];
  const setSection = (value) => {
    setSectionValue(value);
    setVisited((v) => (v.includes(value) ? v : [...v, value]));
  };
  const open = (value) => {
    setSection(value);
    const el = document.getElementById("owner-finance-detail");
    if (el) {
      el.open = true;
      el.dispatchEvent(new Event("toggle"));
      requestAnimationFrame(() =>
        el.scrollIntoView({ block: "start", behavior: "smooth" }),
      );
    }
  };
  return (
    <div className="ow-financial-workspace" data-owner-financial-report>
      {r.error && <QueryError error={r.error} retry={r.refetch} />}{" "}
      {!d && !r.error && <p role="status">အမြတ်စာရင်း ဖတ်နေသည်…</p>}
      {d && (
        <>
          <div className="ow-metrics ow-primary-metrics">
            {[
              ["game_gross", "ပွဲအမြတ်", "games"],
              ["net_profit", "စရိတ်နုတ်ပြီးအမြတ်", "profit"],
              ["cash_flow", "ငွေစီးဆင်းမှု", "cash"],
            ].map(([key, label, view]) => (
              <button
                type="button"
                className="ow-metric"
                key={key}
                onClick={() => open(view)}
              >
                <span>{label}</span>
                <strong
                  className={
                    Number(totals[key]) < 0 ? "ow-negative" : "ow-positive"
                  }
                >
                  {reportMoney(totals[key])}
                </strong>
                <small>
                  {key === "net_profit"
                    ? d.quality.legacy_commission_bets
                      ? "စရိတ်နှင့် အဟောင်းမိတ်ဆက်ခ စစ်ဆေးရန်"
                      : "စရိတ်စုံလင်မှု စစ်ဆေးရန်"
                    : "နှိပ်၍ တွက်ချက်မှုကြည့်ပါ"}
                </small>
                {d.comparison && (
                  <small>
                    ရှေ့ကာလထက်{" "}
                    {reportMoney(d.comparison.changes[key].difference)}
                    {d.comparison.changes[key].percent !== null
                      ? " (" + d.comparison.changes[key].percent + "%)"
                      : d.comparison.changes[key].crossed_zero
                        ? " · အမြတ်/အရှုံး ပြောင်းလဲ"
                        : " · ရာခိုင်နှုန်းမတွက်ပါ"}
                  </small>
                )}
              </button>
            ))}
            <a className="ow-metric" href="#owner-attention">
              <span>ယခုဆောင်ရွက်ရန်</span>
              <strong>{attention} ခု</strong>
              <small>စောင့်ဆိုင်းမှုနှင့် သတိပေးချက်များ</small>
            </a>
          </div>
          <section className="ow-print-summary">
            <h1>ဂလုံးဂလုံး · အမြတ်နှင့် ငွေစီးဆင်းမှု အကျဉ်းချုပ်</h1>
            <p>
              {d.range.start} — {d.range.end} · မြန်မာစံတော်ချိန်
            </p>
            <p>
              စာရင်းအချိန် — {ledgerTime(d.range.as_of)} · စစ်ဆေးချိန် —{" "}
              {ledgerTime(d.report_at)} · မူ {d.schema_version}
            </p>
            <p>စရိတ်စုံလင်မှု မအတည်ပြုရသေးသော ယာယီစာရင်း</p>
            <dl className="ow-ledger">
              {[
                "stake",
                "payout",
                "game_gross",
                "bonus",
                "cashback",
                "commission",
                "operating_expenses",
                "net_profit",
                "deposited",
                "withdrawn",
                "commission_paid",
                "expenses_paid",
                "cash_flow",
              ].map((k) => (
                <div key={k}>
                  <dt>{financialLabels[k]}</dt>
                  <dd>
                    {k === "operating_expenses" && !d.quality.expense_entries
                      ? "စရိတ်မထည့်ရသေး"
                      : reportMoney(totals[k])}
                  </dd>
                </div>
              ))}
            </dl>
            <p>
              ပွဲအမြတ် = လောင်းကြေး − ပြန်ပေးငွေ။ အသားတင်အမြတ် = ပွဲအမြတ် −
              ရယူပြီးဆုကြေး − ရှုံးငွေဆုကြေး − မိတ်ဆက်ခ − လုပ်ငန်းစရိတ်။
              ငွေစီးဆင်းမှု = ငွေသွင်း − ငွေထုတ် − မိတ်ဆက်ခထုတ် −
              ပေးချေပြီးစရိတ်။
            </p>
            {d.quality.notes.map((n) => (
              <p key={n}>{n}</p>
            ))}
            <p>စာရင်းအမှတ် — {d.report_key}</p>
          </section>{" "}
          <FinancialExceptions compact />
          <div className="ow-toolbar ow-report-tools">
            <label className="ow-check">
              <input
                type="checkbox"
                checked={filters.compare === "true"}
                onChange={(e) =>
                  update({ compare: e.target.checked ? "true" : null })
                }
              />
              ရှေ့ကာလတူနှင့် နှိုင်းယှဉ်မည်
            </label>
            <button
              className="ow-button"
              onClick={() =>
                downloadOwnerFile(
                  "export",
                  {
                    report_key: d.report_key,
                    from: filters.from,
                    to: filters.to,
                    as_of: d.range.as_of,
                    report_at: d.report_at,
                  },
                  `financial-${filters.from}-${filters.to}.csv`,
                ).catch((e) => setError(e.message))
              }
            >
              CSV / Excel ဖိုင်ယူမည်
            </button>
            <button className="ow-button" onClick={() => window.print()}>
              Print / PDF သိမ်းမည်
            </button>
          </div>
          {error && (
            <p role="alert" className="ow-error">
              {error}
            </p>
          )}
          <p className="ow-note">
            ယာယီတွက်ချက်စာရင်း · ကာလ {d.range.start} — {d.range.end} ·
            မြန်မာစံတော်ချိန် · စာရင်းအချိန် {ledgerTime(d.range.as_of)} · မူ{" "}
            {d.schema_version}
          </p>
          {children}
          <Disclosure
            id="owner-finance-detail"
            defaultOpen={!!filters.finance}
            title="အမြတ်၊ စရိတ်နှင့် ငွေစာရင်းအသေးစိတ်"
            hint="လိုသည့်စာရင်းကို ဖွင့်ကြည့်ပါ"
          >
            <nav className="ow-tabs" aria-label="ငွေစာရင်းအမျိုးအစား">
              {[
                ["profit", "အမြတ်တွက်ချက်မှု"],
                ["games", "ပြီးဆုံးပွဲလောင်းကြေး"],
                ["expenses", "လုပ်ငန်းစရိတ်"],
                ["cash", "ငွေဝင်/ထွက်နှင့် လက်ကျန်"],
              ].map(([v, l]) => (
                <button
                  type="button"
                  className={section === v ? "ow-primary" : "ow-button"}
                  aria-pressed={section === v}
                  key={v}
                  onClick={() => setSection(v)}
                >
                  {l}
                </button>
              ))}
            </nav>
            {section === "profit" && (
              <section className="ow-card">
                <dl className="ow-ledger">
                  {[
                    "stake",
                    "payout",
                    "game_gross",
                    "bonus",
                    "cashback",
                    "commission",
                    "operating_expenses",
                    "net_profit",
                  ].map((key) => (
                    <div key={key}>
                      <dt>
                        {financialLabels[key]}
                        {key === "operating_expenses" && (
                          <button
                            className="ow-account-link"
                            onClick={() => setSection("expenses")}
                          >
                            စရိတ်ကြည့်မည်
                          </button>
                        )}
                        {["bonus", "cashback"].includes(key) && (
                          <Link
                            className="ow-account-link"
                            to={ownerLink("/rewards", filters, {
                              date_field: "claimed",
                              state: "claimed",
                              kind: key === "cashback" ? "cashback" : "bonus",
                            })}
                          >
                            မှတ်တမ်းကြည့်မည်
                          </Link>
                        )}
                      </dt>
                      <dd
                        className={
                          key === "net_profit"
                            ? Number(totals[key]) < 0
                              ? "ow-negative"
                              : "ow-positive"
                            : ""
                        }
                      >
                        {key === "operating_expenses" &&
                        !d.quality.expense_entries
                          ? "စရိတ်မထည့်ရသေး"
                          : reportMoney(totals[key])}
                      </dd>
                    </div>
                  ))}
                </dl>
                <p className="ow-note">
                  ပွဲအမြတ် = ပြီးဆုံးလောင်းကြေး − ရလဒ်ပြန်ပေးငွေ။ အသားတင်အမြတ် =
                  ပွဲအမြတ် − ရယူပြီးဆုကြေး − ရယူပြီးရှုံးငွေဆုကြေး −
                  သက်ဆိုင်ရာပွဲမိတ်ဆက်ခ − လုပ်ငန်းစရိတ်။ ငွေသွင်း/ထုတ်ကို
                  အမြတ်/စရိတ်အဖြစ် ထပ်မတွက်ပါ။
                </p>
                {d.quality.notes.map((n) => (
                  <p key={n} className="ow-note">
                    {n}
                  </p>
                ))}
              </section>
            )}
            {section === "games" && (
              <EntryList
                kind="games"
                key={d.range.as_of}
                filters={filters}
                asOf={d.range.as_of}
              />
            )}
            {visited.includes("expenses") && (
              <div hidden={section !== "expenses"}>
                <ExpensePanel filters={filters} />
              </div>
            )}
            {visited.includes("cash") && (
              <div hidden={section !== "cash"}>
                <dl className="ow-ledger">
                  {[
                    "deposited",
                    "withdrawn",
                    "commission_paid",
                    "expenses_paid",
                    "cash_flow",
                  ].map((k) => (
                    <div key={k}>
                      <dt>{financialLabels[k]}</dt>
                      <dd>{reportMoney(totals[k])}</dd>
                    </div>
                  ))}
                </dl>
                <div className="ow-tabs">
                  {[
                    ["deposit", "ငွေသွင်း"],
                    ["withdraw", "ငွေထုတ်"],
                    ["commission", "မိတ်ဆက်ခထုတ်"],
                  ].map(([v, l]) => (
                    <Disclosure key={v} title={l + " အသေးစိတ်"}>
                      <EntryList
                        kind={v}
                        filters={filters}
                        asOf={d.range.as_of}
                      />
                    </Disclosure>
                  ))}
                </div>
                <CashPanel liabilities={d.liabilities} />
              </div>
            )}
          </Disclosure>
          <Disclosure
            title="အမြတ်နှင့် ငွေစီးဆင်းမှုအလားအလာ"
            hint="နေ့၊ အပတ်၊ လအလိုက် စုကြည့်နိုင်ပါသည်"
          >
            <label className="ow-limit">
              စုကြည့်ရန်
              <select
                value={unit}
                onChange={(e) => {
                  setUnit(e.target.value);
                  setPage(1);
                }}
              >
                <option value="day">နေ့အလိုက်</option>
                <option value="week">အပတ်အလိုက် (တနင်္လာအစ)</option>
                <option value="month">လအလိုက်</option>
              </select>
            </label>
            <Suspense fallback={<p role="status">Chart ဖွင့်နေသည်…</p>}>
              <FinancialChart groups={groups} />
            </Suspense>
            <details className="ow-extra">
              <summary>ဇယားကော်လံ ရွေးရန်</summary>
              <div className="ow-toolbar">
                {reportFields
                  .filter((k) => !["stake", "payout"].includes(k))
                  .map((k) => (
                    <label className="ow-check" key={k}>
                      <input
                        type="checkbox"
                        checked={columns.includes(k)}
                        onChange={(e) =>
                          setColumns((v) =>
                            e.target.checked
                              ? [...v, k]
                              : v.filter((c) => c !== k),
                          )
                        }
                      />
                      {financialLabels[k]}
                    </label>
                  ))}
              </div>
            </details>
            <div className="ow-table-wrap">
              <table className="ow-table">
                <thead>
                  <tr>
                    <th>ရက် / ကာလ</th>
                    {columns.map((k) => (
                      <th key={k}>{financialLabels[k]}</th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {groups.slice((page - 1) * 25, page * 25).map((g) => (
                    <tr key={g.day}>
                      <td>
                        <Link
                          className="ow-account-link"
                          to={ownerLink(
                            "/",
                            reportBucketRange(g.day, unit, filters),
                          )}
                        >
                          {g.day}
                        </Link>
                      </td>
                      {columns.map((k) => (
                        <td
                          data-label={financialLabels[k]}
                          key={k}
                          className={
                            ["net_profit", "game_gross"].includes(k)
                              ? Number(g[k]) < 0
                                ? "ow-negative"
                                : "ow-positive"
                              : ""
                          }
                        >
                          {reportMoney(
                            g[k] ??
                              Number(g.bonus) +
                                Number(g.cashback) +
                                Number(g.commission) +
                                Number(g.operating_expenses),
                          )}
                        </td>
                      ))}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <Pagination
              page={page}
              totalPages={Math.max(1, Math.ceil(groups.length / 25))}
              onChange={setPage}
            />
          </Disclosure>
          <ReportSchedule />
          <Disclosure
            title="နေ့ချုပ်မှတ်တမ်း"
            hint="ပြန်ပြင်သည့်အခါ မူအသစ်သိမ်းပြီး အရင်စာရင်းကို ဆက်ထိန်းထားပါသည်"
          >
            <DayCloses filters={filters} />
          </Disclosure>
          <Disclosure
            title="အကောင့်သစ်မှ ပြန်လည်အသုံးပြုမှုအထိ"
            hint="ပထမငွေသွင်း၊ ပထမကစားမှုနှင့် D7/D30"
          >
            <PlayerCohorts filters={filters} />
          </Disclosure>
        </>
      )}
    </div>
  );
}
