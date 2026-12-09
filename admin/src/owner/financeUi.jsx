import { useRef, useState } from "react";
import { useSelector, useDispatch } from "react-redux";
import { axiosClient } from "../services/axiosClient";
import { insightsApi } from "./api";
export function useFinanceAction(scope = "general") {
  const actor = useSelector((s) => s.auth.admin),
    actorId = String(actor?.admin_id ?? actor?.id),
    dispatch = useDispatch(),
    key = "galone:owner-report-write:v1:" + actorId + ":" + scope;
  const [initial] = useState(() => {
    try {
      const raw = localStorage.getItem(key);
      if (!raw) return {};
      const value = JSON.parse(raw);
      if (
        !value ||
        value.actor !== actorId ||
        typeof value.path !== "string" ||
        !value.body?.operation_id
      )
        throw Error();
      return { operation: value };
    } catch {
      return {
        error:
          "မူလတောင်းဆိုချက်မှတ်တမ်း ဖတ်မရပါ။ Browser သိမ်းဆည်းခွင့်ကို ပြန်စစ်ပေးပါ။",
      };
    }
  });
  const actorRef = useRef(actorId);
  actorRef.current = actorId;
  const pending = useRef(initial.operation || null),
    inflight = useRef(false),
    [busy, setBusy] = useState(false),
    [uncertain, setUncertain] = useState(!!initial.operation),
    [error, setError] = useState(initial.error || ""),
    [notice, setNotice] = useState(""),
    [needsFile, setNeedsFile] = useState(false);
  const persist = (operation) => {
    const { receiptFile, ...body } = operation.body;
    const encoded = JSON.stringify({
      actor: actorId,
      path: operation.path,
      body,
      receiptRequired: operation.receiptRequired || !!receiptFile,
      receiptHash: operation.receiptHash,
    });
    localStorage.setItem(key, encoded);
    if (localStorage.getItem(key) !== encoded)
      throw Error("မူလတောင်းဆိုချက်ကို စက်ထဲတွင် သိမ်းမရပါ။");
  };
  async function finish(operation, result) {
    pending.current = null;
    localStorage.removeItem(key);
    setUncertain(false);
    setNeedsFile(false);
    setNotice("သိမ်းပြီးပါပြီ။");
    dispatch(insightsApi.util.invalidateTags(["Dashboard"]));
    operation.done?.(result);
    return result;
  }
  async function submit(path, body, done) {
    if (inflight.current || initial.error) return;
    inflight.current = true;
    setBusy(true);
    setError("");
    setNotice("");
    let operation = pending.current;
    try {
      if (operation && operation.actor !== actorRef.current)
        throw Error(
          "အကောင့်ပြောင်းထားပါသည်။ စာမျက်နှာကို ပြန်ဖွင့်ပြီးမှ ဆက်လုပ်ပေးပါ။",
        );
      if (operation) {
        const receipt = await axiosClient.get(
          "/admin/finance-report/operations/" + operation.body.operation_id,
        );
        if (receipt.data.found)
          return await finish(operation, receipt.data.result);
      }
      if (!operation) {
        operation = {
          actor: actorId,
          path,
          body: {
            ...body,
            actor_id: actorId,
            operation_id: crypto.randomUUID(),
          },
          done,
          receiptRequired: !!body.receiptFile,
        };
        if (body.receiptFile) {
          const hash = await crypto.subtle.digest(
            "SHA-256",
            await body.receiptFile.arrayBuffer(),
          );
          operation.receiptHash = [...new Uint8Array(hash)]
            .map((b) => b.toString(16).padStart(2, "0"))
            .join("");
        }
        persist(operation);
        pending.current = operation;
      }
      if (operation.receiptRequired && !operation.body.receiptFile) {
        setNeedsFile(true);
        setUncertain(true);
        setError(
          "မူလပြေစာဖိုင်ကို ပြန်ရွေးပြီး မူလတောင်းဆိုချက်ကို ပြန်စစ်ပေးပါ။",
        );
        return;
      }
      if (operation.actor !== actorRef.current)
        throw Error(
          "အကောင့်ပြောင်းထားပါသည်။ စာမျက်နှာကို ပြန်ဖွင့်ပြီးမှ ဆက်လုပ်ပေးပါ။",
        );
      let payload = operation.body;
      if (payload.receiptFile) {
        const { receiptFile, ...fields } = payload,
          data = new FormData();
        data.set("text", JSON.stringify(fields));
        data.set("file", receiptFile);
        payload = data;
      }
      const response = await axiosClient.post(
        "/admin/finance-report/" + operation.path,
        payload,
        payload instanceof FormData
          ? { headers: { "Content-Type": undefined } }
          : undefined,
      );
      return await finish(operation, response.data);
    } catch (e) {
      const unknown =
        !!pending.current && (!e.response || e.response.status >= 500 || [401,403].includes(e.response.status));
      setUncertain(unknown);
      if (!unknown) {
        pending.current = null;
        try {
          localStorage.removeItem(key);
        } catch {}
      }
      setError(
        unknown
          ? "သိမ်းပြီး/မပြီး အဖြေမရသေးပါ။ မူလတောင်းဆိုချက်ကိုပဲ ပြန်စစ်နိုင်ပါသည်။"
          : e.response?.data?.detail || e.message,
      );
    } finally {
      inflight.current = false;
      setBusy(false);
    }
  }
  async function reselect(file) {
    if (!file || !pending.current) return;
    const hash = await crypto.subtle.digest(
        "SHA-256",
        await file.arrayBuffer(),
      ),
      value = [...new Uint8Array(hash)]
        .map((b) => b.toString(16).padStart(2, "0"))
        .join("");
    if (value !== pending.current.receiptHash) {
      setError("မူလတင်ခဲ့သော ပြေစာနှင့် မတူပါ။ မူလပြေစာကို ရွေးပေးပါ။");
      return;
    }
    pending.current.body.receiptFile = file;
    setNeedsFile(false);
    void submit();
  }
  const scopeMismatch = !!pending.current && pending.current.actor !== actorId,
    visibleError = scopeMismatch
      ? "အကောင့်ပြောင်းထားပါသည်။ စာမျက်နှာကို ပြန်ဖွင့်ပြီးမှ ဆက်လုပ်ပေးပါ။"
      : error;
  return {
    busy,
    locked: busy || uncertain || !!initial.error || scopeMismatch,
    error: visibleError,
    notice,
    submit,
    retry: () => pending.current && submit(),
    feedback: (
      <>
        {visibleError && (
          <p className="ow-error" role="alert">
            {visibleError}
            {uncertain && !scopeMismatch && (
              <button
                type="button"
                className="ow-button"
                disabled={busy}
                onClick={() => submit()}
              >
                မူလတောင်းဆိုချက် ပြန်စစ်မည်
              </button>
            )}
            {needsFile && !scopeMismatch && (
              <label>
                မူလပြေစာ
                <input
                  type="file"
                  accept=".jpg,.jpeg,.png,.webp,.pdf"
                  disabled={busy}
                  onChange={(e) => void reselect(e.target.files?.[0])}
                />
              </label>
            )}
          </p>
        )}
        {uncertain && !visibleError && (
          <p className="ow-error" role="status">
            မူလတောင်းဆိုချက်အဖြေကို ပြန်စစ်ရန် ကျန်ပါသည်။{" "}
            <button
              className="ow-button"
              disabled={busy}
              onClick={() => submit()}
            >
              ပြန်စစ်မည်
            </button>
          </p>
        )}
        {notice && (
          <p className="ow-note" role="status">
            {notice}
          </p>
        )}
      </>
    ),
  };
}
export async function downloadOwnerFile(path, params, name) {
  const r = await axiosClient.get("/admin/finance-report/" + path, {
      params,
      responseType: "blob",
    }),
    url = URL.createObjectURL(r.data),
    a = document.createElement("a");
  a.href = url;
  a.download = name;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
