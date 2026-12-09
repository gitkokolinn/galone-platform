import { useState } from "react";
import Disclosure from "../components/Disclosure";
import QueryError from "../components/QueryError";
import { insightsApi } from "./api";
import { reportMoney } from "../../../shared/ownerFinance";
import { ledgerTime } from "../lib/format";
function OutcomeData({ id, open }) {
  const r = insightsApi.useFinanceDataQuery(
      { path: "campaign-outcomes/" + id },
      {
        skip: !open,
        pollingInterval: 60000,
        skipPollingIfUnfocused: true,
        refetchOnMountOrArgChange: 60,
      },
    ),
    d = r.currentData;
  return (
    <>
      {r.error && <QueryError error={r.error} retry={r.refetch} />}{" "}
      {!d && r.isFetching && (
        <p role="status">ပေးပို့ပြီးနောက် ရလဒ်စာရင်း ဖတ်နေသည်…</p>
      )}
      {d && (
        <>
          <button
            className="ow-button"
            disabled={r.isFetching}
            onClick={r.refetch}
          >
            ရလဒ်စာရင်း ပြန်ဖတ်မည်
          </button>
          <div className="ow-table-wrap">
            <table className="ow-table">
              <thead>
                <tr>
                  <th>ကာလ</th>
                  <th>လောင်းကြေး / ပြန်ပေးငွေ</th>
                  <th>ပွဲအမြတ်</th>
                  <th>ရယူပြီးဆုကြေး</th>
                  <th>App အသုံးပြုခဲ့သူ</th>
                </tr>
              </thead>
              <tbody>
                {[7, 30].map((n) => (
                  <tr key={n}>
                    <td data-label="ကာလ">ပို့ပြီးနောက် {n} ရက်</td>
                    <td data-label="လောင်းကြေး / ပြန်ပေးငွေ">
                      {reportMoney(d["stake_" + n])}
                      <small>{reportMoney(d["payout_" + n])}</small>
                    </td>
                    <td
                      data-label="ပွဲအမြတ်"
                      className={
                        Number(d["game_gross_" + n]) < 0
                          ? "ow-negative"
                          : "ow-positive"
                      }
                    >
                      {reportMoney(d["game_gross_" + n])}
                    </td>
                    <td data-label="ရယူပြီးဆုကြေး">
                      {reportMoney(d["claimed_" + n])}
                    </td>
                    <td data-label="အသုံးပြုမှု / ကာလပြည့်သူ">
                      {d["returned_" + n] || 0} / ပို့ပြီး {d.delivered || 0}
                      <small>ကာလပြည့်သူ {d["mature_" + n] || 0}</small>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <p className="ow-note">
            7 ရက်အတွင်း ငွေသွင်းသူ — {d.deposited_7 || 0} ယောက်။ ကာလမပြည့်သေးသူ၏
            စာရင်း ဆက်တိုးနေပါမည်။ ပွဲအမြတ်မှာ မိတ်ဆက်ခနှင့် လုပ်ငန်းစရိတ်
            မနုတ်ရသေးပါ။
          </p>
          <p className="ow-note">
            {d.definition} · စစ်ဆေးချိန် — {ledgerTime(d.observed_at)}
          </p>
        </>
      )}
    </>
  );
}
export default function CampaignOutcomes({ id }) {
  const [open, setOpen] = useState(false);
  return (
    <Disclosure
      title="ပေးပို့ပြီးနောက် 7/30 ရက် ရလဒ်"
      hint="ဖွင့်ကြည့်ချိန်မှသာ တွက်ဖတ်ပါမည်"
      onOpenChange={setOpen}
    >
      <OutcomeData id={id} open={open} />
    </Disclosure>
  );
}
