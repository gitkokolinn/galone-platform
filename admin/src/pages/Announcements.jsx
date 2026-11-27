import {useSelector} from 'react-redux'
import {useSearchParams} from 'react-router-dom'
import PaymentControl from '../components/PaymentControl'
import LiveDisplayPanel from '../components/LiveDisplayPanel'
import TickerPanel from '../components/TickerPanel'

const TABS = [
  ['live', "တိုက်ရိုက်နေရာ"],
  ['ticker', "ပြေးစာတန်း"],
]

// Four independent switches exist on the platform: payment hours, game hours,
// live area and ticker. This page owns three of them; game hours stay with the bot.
export default function Announcements() {
  const[search,setSearch]=useSearchParams();const tab=search.get('tab')==='ticker'?'ticker':'live';const setTab=value=>setSearch({...Object.fromEntries(search),tab:value},{replace:true})
  const role=useSelector(s=>s.auth.admin?.role)

  return (
    <div className="flex flex-col gap-5">
      {role!=='super_admin'&&<PaymentControl/>}

      <div className="flex items-center gap-3">
        <div className="flex items-center gap-1 bg-panel border border-line rounded-lg p-1">
          {TABS.map(([key, label]) => (
            <button
              key={key}
              onClick={() => setTab(key)}
              className={`px-3 py-1.5 rounded-md text-[12.5px] transition-colors ${tab === key ? 'bg-panel-raised text-text' : 'text-text-dim hover:text-text'}`}
            >
              {label}
            </button>
          ))}
        </div>
        <span className="text-[12px] text-text-faint">
          {tab === 'live'
            ? "ကစားသူအားလုံး၏ ဗီဒီယိုနေရာကို အစားထိုးပြပါမည်။"
            : "ပွဲအပေါ်ဘက်တွင် ပြေးနေသော စာတန်းပါ။ ပြသစရာမရှိချိန်တွင် ဖျောက်ထားပါမည်။"}
        </span>
      </div>

      {tab === 'live' ? <LiveDisplayPanel /> : <TickerPanel />}
    </div>
  )
}

