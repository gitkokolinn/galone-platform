import { useState } from "react";
import { insightsApi } from "./api";
import { useFinanceAction, downloadOwnerFile } from "./financeUi";
import { reportMoney } from "../../../shared/ownerFinance";
import { ledgerTime } from "../lib/format";
import Disclosure from "../components/Disclosure";
import QueryError from "../components/QueryError";
export default function ReportSchedule() {
  const r = insightsApi.useFinanceDataQuery(
      { path: "scheduled" },
      { pollingInterval: 60000, skipPollingIfUnfocused: true },
    ),
    d = r.currentData,
    action = useFinanceAction("schedule"),
    [edit, setEdit] = useState(null),
    [selected, setSelected] = useState(null),
    [error, setError] = useState("");
  const detail = insightsApi.useFinanceDataQuery(
    { path: "scheduled/" + selected },
    { skip: !selected },
  );
  return (
    <Disclosure
      title="သတ်မှတ်ချိန် နေ့စဉ်စာရင်း"
      hint="ပြီးဆုံးသောမြန်မာရက်အတွက် စာရင်းကို Dashboard ထဲတွင် အဆင်သင့်ထားပေးပါမည်"
      badge={d?.data.some((r) => !r.seen_at) ? "စာရင်းအသစ်ရှိသည်" : undefined}
    >
      {action.feedback}
      {r.error && <QueryError error={r.error} retry={r.refetch} />}{" "}
      {error && (
        <p className="ow-error" role="alert">
          {error}
        </p>
      )}
      {d && (
        <>
          {!d.automation_enabled && (
            <p className="ow-error">
              အလိုအလျောက်လုပ်ငန်းများ ပိတ်ထားပါသည်။ ဆာဗာတွင် ပြန်ဖွင့်ပြီးမှ
              အချိန်သတ်မှတ်စာရင်း ထုတ်ပေးနိုင်ပါမည်။
            </p>
          )}
          <p>
            {Number(d.schedule.enabled)
              ? "နေ့စဉ် " +
                String(Math.floor(d.schedule.minute_of_day / 60)).padStart(
                  2,
                  "0",
                ) +
                ":" +
                String(d.schedule.minute_of_day % 60).padStart(2, "0") +
                " မြန်မာစံတော်ချိန်"
              : "အချိန်သတ်မှတ်စာရင်း ပိတ်ထားသည်"}
          </p>
          <button
            className="ow-button"
            onClick={() =>
              setEdit({
                enabled: !!Number(d.schedule.enabled),
                time:
                  String(Math.floor(d.schedule.minute_of_day / 60)).padStart(
                    2,
                    "0",
                  ) +
                  ":" +
                  String(d.schedule.minute_of_day % 60).padStart(2, "0"),
              })
            }
          >
            ပို့ချိန်သတ်မှတ်ရန်
          </button>
          {edit && (
            <form
              onSubmit={(e) => {
                e.preventDefault();
                const [h, m] = edit.time.split(":").map(Number);
                action.submit(
                  "scheduled",
                  {
                    enabled: edit.enabled,
                    minute_of_day: h * 60 + m,
                    expected_version: d.schedule.version,
                  },
                  () => setEdit(null),
                );
              }}
            >
              <fieldset disabled={action.locked}>
                <label className="ow-check">
                  <input
                    type="checkbox"
                    checked={edit.enabled}
                    onChange={(e) =>
                      setEdit({ ...edit, enabled: e.target.checked })
                    }
                  />
                  နေ့စဉ်စာရင်း အဆင်သင့်တွက်မည်
                </label>
                <label>
                  အချိန် (မြန်မာ)
                  <input
                    type="time"
                    required
                    value={edit.time}
                    onChange={(e) => setEdit({ ...edit, time: e.target.value })}
                  />
                </label>
                <button className="ow-primary">သိမ်းမည်</button>
              </fieldset>
            </form>
          )}
          <ul className="ow-simple-list">
            {d.data.map((row) => (
              <li key={row.id}>
                <button
                  className="ow-button"
                  onClick={() => {
                    setSelected(row.id);
                    action.submit("scheduled/" + row.id + "/seen", {});
                  }}
                >
                  {String(row.day).slice(0, 10)}
                  {!row.seen_at ? " · အသစ်" : ""}
                </button>
                <span>{ledgerTime(row.created_at)}</span>
                <button
                  className="ow-button"
                  onClick={() =>
                    downloadOwnerFile(
                      "scheduled/" + row.id + "/export",
                      {},
                      "scheduled-" + row.id + ".csv",
                    ).catch((e) => setError(e.message))
                  }
                >
                  CSV ယူမည်
                </button>
              </li>
            ))}
          </ul>
        </>
      )}
      {detail.error && (
        <QueryError error={detail.error} retry={detail.refetch} />
      )}{" "}
      {detail.currentData && (
        <div className="ow-card">
          <h3>{detail.currentData.range.start} · အချိန်သတ်မှတ်စာရင်း</h3>
          <p>
            စရိတ်နုတ်ပြီးအမြတ် —{" "}
            {reportMoney(detail.currentData.totals.net_profit)}
          </p>
          <p>
            ငွေစီးဆင်းမှု — {reportMoney(detail.currentData.totals.cash_flow)}
          </p>
          <p className="ow-note">
            စာရင်းပြင်ဆင်ချိန် — {ledgerTime(detail.currentData.report_at)}။
            ဤစာရင်းသည် နေ့ချုပ်စစ်ပြီးအတည်ပြုထားသောစာရင်း မဟုတ်သေးပါ။
          </p>
        </div>
      )}
      <p className="ow-note">
        Dashboard ထဲတွင်သာ ပြပါမည်။ ဘဏ်လက်ကျန်နှင့် စရိတ်စုံလင်မှုကို စစ်ပြီးမှ
        နေ့ချုပ်မူသိမ်းပေးပါ။
      </p>
    </Disclosure>
  );
}
