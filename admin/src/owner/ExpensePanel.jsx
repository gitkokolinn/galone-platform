import { Fragment, useState } from "react";
import { insightsApi } from "./api";
import { useFinanceAction, downloadOwnerFile } from "./financeUi";
import { expenseKinds, reportMoney } from "../../../shared/ownerFinance";
import { today } from "./model";
import QueryError from "../components/QueryError";
import Disclosure from "../components/Disclosure";
import { ledgerTime } from "../lib/format";
import Pagination from "../components/Pagination";
const initial = () => ({
  category: "hosting",
  title: "",
  amount: "",
  period_from: today(),
  period_to: today(),
  paid_at: "",
});
function ExpenseHistory({ id }) {
  const [page, setPage] = useState(1),
    r = insightsApi.useFinanceDataQuery({
      path: "expenses/" + id + "/history",
      page,
    });
  return (
    <section className="ow-card">
      <h3>စရိတ် #{id} ပြင်ဆင်မှတ်တမ်း</h3>
      {r.error && <QueryError error={r.error} retry={r.refetch} />}
      <div className="ow-table-wrap">
        <table className="ow-table">
          <thead>
            <tr>
              <th>မူ / စစ်ဆေးသူ</th>
              <th>စရိတ်</th>
              <th>ပမာဏ / ကာလ</th>
              <th>အခြေအနေ</th>
            </tr>
          </thead>
          <tbody>
            {r.currentData?.data?.map((row) => (
              <tr key={row.version}>
                <td data-label="မူ / စစ်ဆေးသူ">
                  မူ {row.version}
                  <small>
                    {row.actor || "ယခင်စီမံသူ"} · {ledgerTime(row.created_at)}
                  </small>
                </td>
                <td data-label="စရိတ်">
                  {expenseKinds[row.record.category]} · {row.record.title}
                </td>
                <td data-label="ပမာဏ / ကာလ">
                  {reportMoney(row.record.amount)}
                  <small>
                    {String(row.record.period_from).slice(0, 10)} —{" "}
                    {String(row.record.period_to).slice(0, 10)}
                  </small>
                </td>
                <td data-label="အခြေအနေ">
                  {row.record.state === "void"
                    ? "ပယ်ဖျက်ထား"
                    : row.record.paid_at
                      ? "ငွေပေးပြီး"
                      : "ငွေမပေးရသေး"}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <Pagination
        page={page}
        totalPages={r.currentData?.total_pages || 1}
        onChange={setPage}
      />
    </section>
  );
}
export default function ExpensePanel({ filters }) {
  const [page, setPage] = useState(1),
    [editor, setEditor] = useState(null),
    [historyId, setHistoryId] = useState(null),
    [form, setForm] = useState(initial),
    [localError, setLocalError] = useState(""),
    [receipt, setReceipt] = useState(null),
    [template, setTemplate] = useState({
      category: "hosting",
      title: "",
      amount: "",
      cadence: "monthly",
      start_day: today(),
      enabled: true,
    });
  const action = useFinanceAction("expenses"),
    r = insightsApi.useFinanceDataQuery({
      path: "expenses",
      from: filters.from,
      to: filters.to,
      page,
      state: "all",
    }),
    templates = insightsApi.useFinanceDataQuery({ path: "expense-templates" });
  const change = (key, value) => setForm((v) => ({ ...v, [key]: value }));
  const save = (e) => {
    e.preventDefault();
    action.submit(
      receipt && !editor?.id
        ? "expenses-with-receipt"
        : "expenses" + (editor?.id ? "/" + editor.id : ""),
      {
        ...form,
        ...(receipt ? { receiptFile: receipt } : {}),
        paid_at: form.paid_at ? form.paid_at + ":00+06:30" : null,
        ...(editor?.id ? { expected_version: editor.version } : {}),
      },
      () => {
        setEditor(null);
        setReceipt(null);
        setForm(initial());
      },
    );
  };
  return (
    <div className="ow-finance-panel">
      <div className="ow-toolbar">
        <button
          className="ow-primary"
          disabled={action.locked}
          onClick={() => {
            setEditor({});
            setReceipt(null);
            setForm(initial());
          }}
        >
          စရိတ်ထည့်မည်
        </button>
        <button
          className="ow-button"
          onClick={r.refetch}
          disabled={r.isFetching}
        >
          စာရင်းပြန်ဖတ်မည်
        </button>
      </div>
      {action.feedback}
      {localError && (
        <p role="alert" className="ow-error">
          {localError}
        </p>
      )}
      {r.error && <QueryError error={r.error} retry={r.refetch} />}
      {editor && !editor.voiding && (
        <form className="ow-card ow-finance-form" onSubmit={save}>
          <h3>{editor.id ? "စရိတ် ပြင်ဆင်ရန်" : "စရိတ်အသစ်"}</h3>
          <fieldset disabled={action.locked}>
            <div className="ow-filter-grid">
              <label>
                စရိတ်အမျိုးအစား
                <select
                  value={form.category}
                  onChange={(e) => change("category", e.target.value)}
                >
                  {Object.entries(expenseKinds).map(([v, l]) => (
                    <option key={v} value={v}>
                      {l}
                    </option>
                  ))}
                </select>
              </label>
              <label>
                အမည်
                <input
                  maxLength={150}
                  value={form.title}
                  onChange={(e) => change("title", e.target.value)}
                />
              </label>
              <label>
                ပမာဏ (ကျပ်ပြည့်)
                <input
                  required
                  inputMode="numeric"
                  value={form.amount}
                  onChange={(e) => change("amount", e.target.value)}
                />
              </label>
              <label>
                စရိတ် စရက်
                <input
                  required
                  type="date"
                  value={form.period_from}
                  onChange={(e) => change("period_from", e.target.value)}
                />
              </label>
              <label>
                စရိတ် ဆုံးရက်
                <input
                  required
                  type="date"
                  min={form.period_from}
                  value={form.period_to}
                  onChange={(e) => change("period_to", e.target.value)}
                />
              </label>
              <label>
                ငွေပေးပြီးချိန် (မပေးရသေးလျှင် ချန်ထားပါ)
                <input
                  type="datetime-local"
                  value={form.paid_at}
                  onChange={(e) => change("paid_at", e.target.value)}
                />
              </label>
            </div>
            {!editor.id && (
              <label>
                ပြေစာ (မထည့်လည်းရသည် · 10 MB အောက်)
                <input
                  type="file"
                  accept=".jpg,.jpeg,.png,.webp,.pdf"
                  onChange={(e) => {
                    const file = e.target.files?.[0];
                    if (
                      file &&
                      (file.size > 10 * 1024 * 1024 ||
                        !/[.](jpg|jpeg|png|webp|pdf)$/i.test(file.name))
                    ) {
                      setLocalError(
                        "ပြေစာကို JPG၊ PNG၊ WebP သို့မဟုတ် PDF 10 MB အောက်ဖြင့် ရွေးပေးပါ။",
                      );
                      setReceipt(null);
                      e.target.value = "";
                      return;
                    }
                    setLocalError("");
                    setReceipt(file || null);
                  }}
                />
              </label>
            )}
            <p className="ow-note">
              စရိတ်ကို သက်ဆိုင်သည့်ကာလအလိုက် ခွဲတွက်ပါသည်။ ငွေစီးဆင်းမှုတွင်
              အမှန်တကယ်ပေးချေချိန်ကို သုံးပါသည်။
            </p>
            <div className="ow-toolbar">
              <button className="ow-primary">
                {action.busy ? "သိမ်းနေသည်…" : "သိမ်းမည်"}
              </button>
              <button
                type="button"
                className="ow-button"
                onClick={() => setEditor(null)}
              >
                ပိတ်မည်
              </button>
            </div>
          </fieldset>
        </form>
      )}
      <div className="ow-table-wrap">
        <table className="ow-table">
          <thead>
            <tr>
              <th>စရိတ် / ကာလ</th>
              <th>ဤကာလတွင် ပါဝင်စရိတ်</th>
              <th>ငွေပေးချေမှု</th>
              <th>လုပ်ဆောင်ရန်</th>
            </tr>
          </thead>
          <tbody>
            {r.currentData?.data?.map((row) => (
              <Fragment key={row.id}>
                <tr>
                  <td data-label="စရိတ်">
                    {expenseKinds[row.category]} · {row.title}
                    <small>
                      {row.period_from} — {row.period_to} · မူ {row.version}
                    </small>
                  </td>
                  <td data-label="ပမာဏ">
                    {reportMoney(row.allocated_amount ?? row.amount)}
                    <small>ပြေစာအပြည့် {reportMoney(row.amount)}</small>
                  </td>
                  <td data-label="ငွေပေးချေမှု">
                    {row.state === "void"
                      ? "ပယ်ဖျက်ထား"
                      : row.paid_at
                        ? "ပေးပြီး"
                        : "မပေးရသေး"}
                  </td>
                  <td>
                    <div className="ow-toolbar">
                      {row.state === "active" && (
                        <>
                          <button
                            className="ow-button"
                            disabled={action.locked}
                            onClick={() => {
                              setEditor(row);
                              setForm({
                                ...row,
                                amount: String(Number(row.amount)),
                                paid_at: row.paid_at
                                  ? new Date(
                                      Date.parse(row.paid_at) + 390 * 60000,
                                    )
                                      .toISOString()
                                      .slice(0, 16)
                                  : "",
                              });
                            }}
                          >
                            ပြင်မည်
                          </button>
                          <button
                            className="ow-button ow-negative"
                            disabled={action.locked}
                            onClick={() => setEditor({ ...row, voiding: true })}
                          >
                            ပယ်ဖျက်ရန်
                          </button>
                        </>
                      )}
                      <button
                        type="button"
                        className="ow-button"
                        aria-expanded={historyId === row.id}
                        onClick={() =>
                          setHistoryId((v) => (v === row.id ? null : row.id))
                        }
                      >
                        ပြင်ဆင်မှတ်တမ်း
                      </button>
                      {row.receipt_name && (
                        <button
                          className="ow-button"
                          onClick={() =>
                            downloadOwnerFile(
                              "expenses/" + row.id + "/receipt",
                              {},
                              row.receipt_name,
                            ).catch((e) => setLocalError(e.message))
                          }
                        >
                          ပြေစာယူမည်
                        </button>
                      )}
                    </div>
                    {editor?.id === row.id && editor.voiding && (
                      <div role="group" className="ow-error">
                        ဤစရိတ်ကို အမြတ်စာရင်းမှ ပယ်ဖျက်မည်။ မူလမှတ်တမ်းကို
                        ဆက်ထိန်းထားမည်။
                        <button
                          className="ow-button"
                          disabled={action.locked}
                          onClick={() =>
                            action.submit(
                              "expenses/" + row.id,
                              { action: "void", expected_version: row.version },
                              () => setEditor(null),
                            )
                          }
                        >
                          အတည်ပြု ပယ်ဖျက်မည်
                        </button>
                        <button
                          className="ow-button"
                          onClick={() => setEditor(null)}
                          disabled={action.locked}
                        >
                          မပယ်တော့ပါ
                        </button>
                      </div>
                    )}
                  </td>
                </tr>
                {historyId === row.id && (
                  <tr>
                    <td colSpan={4}>
                      <ExpenseHistory id={row.id} key={row.id} />
                    </td>
                  </tr>
                )}
              </Fragment>
            ))}
            {r.isFetching && !r.currentData && (
              <tr>
                <td colSpan={4}>စရိတ်စာရင်း ဖတ်နေသည်…</td>
              </tr>
            )}
            {r.currentData && !r.currentData.data.length && (
              <tr>
                <td colSpan={4} className="ow-empty">
                  ဤကာလအတွက် စရိတ်မထည့်ရသေးပါ။
                </td>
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
      <Disclosure
        title="ပုံမှန်စရိတ် သတ်မှတ်ရန်"
        hint="လစာ၊ လစဉ် Server နှင့် အခြားနေ့စဉ်/လစဉ်စရိတ်"
      >
        <form
          onSubmit={(e) => {
            e.preventDefault();
            action.submit(
              "expense-templates" + (template.id ? "/" + template.id : ""),
              {
                ...template,
                ...(template.id ? { expected_version: template.version } : {}),
              },
              () =>
                setTemplate({
                  category: "hosting",
                  title: "",
                  amount: "",
                  cadence: "monthly",
                  start_day: today(),
                  enabled: true,
                }),
            );
          }}
        >
          <fieldset disabled={action.locked}>
            <div className="ow-filter-grid">
              <label>
                အမျိုးအစား
                <select
                  value={template.category}
                  onChange={(e) =>
                    setTemplate({ ...template, category: e.target.value })
                  }
                >
                  {Object.entries(expenseKinds).map(([v, l]) => (
                    <option value={v} key={v}>
                      {l}
                    </option>
                  ))}
                </select>
              </label>
              <label>
                စရိတ်အမည်
                <input
                  value={template.title}
                  maxLength={150}
                  onChange={(e) =>
                    setTemplate({ ...template, title: e.target.value })
                  }
                />
              </label>
              <label>
                ပမာဏ
                <input
                  required
                  inputMode="numeric"
                  value={template.amount}
                  onChange={(e) =>
                    setTemplate({ ...template, amount: e.target.value })
                  }
                />
              </label>
              <label>
                အကြိမ်နှုန်း
                <select
                  value={template.cadence}
                  onChange={(e) =>
                    setTemplate({ ...template, cadence: e.target.value })
                  }
                >
                  <option value="monthly">လစဉ်</option>
                  <option value="daily">နေ့စဉ်</option>
                </select>
              </label>
              <label>
                စတင်ရက်
                <input
                  required
                  type="date"
                  value={template.start_day}
                  onChange={(e) =>
                    setTemplate({ ...template, start_day: e.target.value })
                  }
                />
              </label>
            </div>
            <button className="ow-primary">
              {template.id ? "ပုံမှန်စရိတ် ပြင်မည်" : "ပုံမှန်စရိတ် သိမ်းမည်"}
            </button>
          </fieldset>
        </form>
        {templates.error && (
          <QueryError error={templates.error} retry={templates.refetch} />
        )}
        <ul className="ow-simple-list">
          {templates.currentData?.data.map((t) => (
            <li key={t.id}>
              <span>
                {t.title || expenseKinds[t.category]} · {reportMoney(t.amount)}{" "}
                · {t.cadence === "monthly" ? "လစဉ်" : "နေ့စဉ်"}
              </span>
              <button
                className="ow-button"
                disabled={action.locked}
                onClick={() =>
                  setTemplate({
                    ...t,
                    amount: String(Number(t.amount)),
                    enabled: !!Number(t.enabled),
                    start_day: String(t.start_day).slice(0, 10),
                    end_day: t.end_day ? String(t.end_day).slice(0, 10) : null,
                  })
                }
              >
                ပြင်မည်
              </button>
              <button
                className="ow-button"
                disabled={action.locked}
                onClick={() =>
                  action.submit("expense-templates/" + t.id, {
                    ...t,
                    amount: String(Number(t.amount)),
                    start_day: String(t.start_day).slice(0, 10),
                    end_day: t.end_day ? String(t.end_day).slice(0, 10) : null,
                    expected_version: t.version,
                    enabled: !Number(t.enabled),
                  })
                }
              >
                {Number(t.enabled) ? "ရပ်ထားမည်" : "ပြန်ဖွင့်မည်"}
              </button>
            </li>
          ))}
        </ul>
        <p className="ow-note">
          ပုံမှန်စရိတ်ကို မပေးရသေးသောစရိတ်အဖြစ်သာ မှတ်တမ်းတင်ပါသည်။ ဘဏ်မှ
          အလိုအလျောက် ငွေနုတ်ခြင်း မရှိပါ။
        </p>
      </Disclosure>
    </div>
  );
}
