import { errorMessage } from '../lib/useToast'

// Retries only read operations supplied by the page, never an action mutation.
export default function QueryError({ error, retry, busy = false }) {
  return <div className="oc-error" role="alert" data-admin-query-error>
    <span>{errorMessage(error, 'အချက်အလက် မရသေးပါ။ ပြန်စမ်းပေးပါ။')}</span>
    {retry && <button type="button" onClick={retry} disabled={busy}>{busy ? 'ပြန်ဖတ်နေသည်…' : 'ပြန်စမ်းမည်'}</button>}
  </div>
}
