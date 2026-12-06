import {useEffect,useRef,useState} from 'react'
import { NavLink, useNavigate,useLocation } from 'react-router-dom'
import { useDispatch, useSelector } from 'react-redux'
import {
  LayoutGrid, Users, ArrowDownToLine, ArrowUpFromLine,
  PiggyBank, ShieldAlert, FileBarChart, Settings, Gem, LogOut, Dices, Megaphone,Network,Bell,ChevronDown
} from 'lucide-react'
import { useGetRechargeQuery, useGetWithdrawQuery, useGetFraudQuery, useGetCommissionWithdrawQuery, useLogoutMutation } from '../services/adminApi'
import { selectCurrentAdmin, loggedOut } from '../features/auth/authSlice'
import { useI18n } from '../lib/i18n.jsx'


export default function Sidebar({ open, onNavigate }) {
  const { t } = useI18n()
  const dispatch = useDispatch()
  const navigate = useNavigate()
  const admin = useSelector(selectCurrentAdmin)
  const {pathname}=useLocation()
  const [logoutRequest] = useLogoutMutation()
  const [logoutError,setLogoutError]=useState(''),[loggingOut,setLoggingOut]=useState(false),logoutFlight=useRef(false)

  // limit:1 — we only need `total` for the badge, not the rows themselves
  const { data: rechargeData } = useGetRechargeQuery({ page: 1, limit: 1, status: 'pending' })
  const { data: withdrawData } = useGetWithdrawQuery({ page: 1, limit: 1, status: 'pending' })
  const { data: fraudData } = useGetFraudQuery({ page: 1, limit: 1, resolved: false })
  const {data:commissionData}=useGetCommissionWithdrawQuery({page:1,limit:1,status:'pending'},{skip:admin?.role!=='super_admin'})

  const NAV = [
    { to: '/', label: t('dashboard'), icon: LayoutGrid, end: true },
    { to: '/drawings', label: t('drawings'), icon: Dices },
    { to: '/users', label: t('users'), icon: Users },
    ...(admin?.role==='super_admin'?[{to:'/agents',label:'အေးဂျင့်များ',icon:Network},{to:'/registration-reviews',label:'အကောင့်ဖွင့်ခွင့်',icon:ShieldAlert}]:[]),
    ...(admin?.role==='super_admin'?[{to:'/campaigns',label:'အသိပေးစာနှင့် ဆုကြေး',icon:Bell}]:[]),
    ...(admin?.role==='super_admin'?[{to:'/money',label:'ငွေသွင်း / ငွေထုတ်',icon:ArrowDownToLine,badge:Number(rechargeData?.total||0)+Number(withdrawData?.total||0)+Number(commissionData?.total||0),badgeColor:'jade'},{to:'/rewards',label:'ဆုကြေးမှတ်တမ်း',icon:FileBarChart},{to:'/alerts',label:'သတိပေးချက်များ',icon:ShieldAlert,badge:fraudData?.total,badgeColor:'coral'}]:[
    { to: '/recharge', label: t('recharge_requests'), icon: ArrowDownToLine, badge: rechargeData?.total, badgeColor: 'jade' },
    { to: '/withdraw', label: t('withdraw_requests'), icon: ArrowUpFromLine, badge: withdrawData?.total, badgeColor: 'gold' },
    // { to: '/cashback', label: t('cashback'), icon: PiggyBank },
    { to: '/fraud', label: t('fraud_alerts'), icon: ShieldAlert, badge: fraudData?.total, badgeColor: 'coral' }]),
    { to: '/announcements', label: t('announcements'), icon: Megaphone },
    ...(admin?.role==='super_admin'?[{to:'/staff',label:'ဝန်ထမ်းများ',icon:Users},{to:'/support-overview',label:"ကစားသူဝန်ဆောင်မှု",icon:Users},{to:'/audit',label:'လုပ်ဆောင်မှု မှတ်တမ်း',icon:FileBarChart}]:[]),
    { to: '/settings', label: t('settings'), icon: Settings },
  ]

  async function handleLogout() {
    if(logoutFlight.current)return;
    logoutFlight.current=true;setLoggingOut(true);setLogoutError('');
    try{
      try{await logoutRequest().unwrap()}catch(error){if(error?.status!==401)throw error}
      dispatch(loggedOut());navigate('/login',{replace:true});
    }catch{setLogoutError('အကောင့်ထွက်မှုကို အတည်မပြုနိုင်သေးပါ။ ချိတ်ဆက်မှုစစ်ပြီး ထွက်မည်ကို ပြန်နှိပ်ပေးပါ။')}
    finally{logoutFlight.current=false;setLoggingOut(false)}
  }

  const initials = admin?.name ? admin.name.split(' ').map(n => n[0]).slice(0, 2).join('') : '—'
  const roleLabel = admin?.role === 'super_admin' ? "အဓိကစီမံခန့်ခွဲသူ" : "စီမံခန့်ခွဲရေးဝန်ထမ်း"

  return (
    <aside id="admin-navigation" className={`admin-sidebar ${open ? 'is-open' : ''} w-[232px] shrink-0 sticky top-0 flex flex-col bg-panel border-r border-line`}>
      <div className="flex items-center gap-2.5 px-5 h-16 border-b border-line">
        <div className="w-8 h-8 rounded-lg bg-gold/15 flex items-center justify-center">
          <Gem size={16} className="text-gold" />
        </div>
        <span className="font-display font-semibold text-[17px] tracking-tight">ဂလုံးဂလုံး စီမံခန့်ခွဲရေး</span>
      </div>

      <nav aria-label="ပင်မလမ်းညွှန်" className="flex-1 py-3 px-3 flex flex-col gap-0.5 overflow-y-auto">
        {(admin?.role==='super_admin'?NAV.filter(n=>['/','/users','/money','/agents','/campaigns','/alerts'].includes(n.to)):NAV).map(item=><SidebarLink key={item.to} item={item} onNavigate={onNavigate}/>)}
        {admin?.role==='super_admin'&&<>
          <NavGroup label="မှတ်တမ်းများ" active={['/rewards','/audit'].includes(pathname)}>
            {NAV.filter(n=>['/rewards','/audit'].includes(n.to)).map(item=><SidebarLink key={item.to} item={item} onNavigate={onNavigate}/>)}
          </NavGroup>
          <NavGroup label="အခြားစီမံမှုများ" active={['/drawings','/announcements','/staff','/support-overview','/settings','/registration-reviews'].some(p=>pathname===p||pathname.startsWith(p+'/'))}>
            {NAV.filter(n=>['/drawings','/announcements','/staff','/support-overview','/settings','/registration-reviews'].includes(n.to)).map(item=><SidebarLink key={item.to} item={item} onNavigate={onNavigate}/>)}
          </NavGroup>
        </>}
      </nav>

      <div className="p-3 border-t border-line flex flex-col gap-3">
        {logoutError&&<p role="alert" data-owner-logout-error className="text-coral text-[12px] leading-relaxed">{logoutError}</p>}

        <div className="flex items-center gap-2.5 px-3 py-2.5 rounded-lg bg-panel-raised">
          <div className="w-7 h-7 rounded-full bg-jade/20 flex items-center justify-center text-[11px] font-medium text-jade shrink-0">
            {initials}
          </div>
          <div className="flex-1 min-w-0">
            <div className="text-[12.5px] font-medium truncate">{admin?.name==='Test Owner'?'အဓိကစီမံခန့်ခွဲသူ':admin?.name||'စီမံခန့်ခွဲသူ'}</div>
            <div className="text-[11px] text-text-faint">{roleLabel}</div>
          </div>
          <button
            onClick={handleLogout}
            title="အကောင့်ထွက်ရန်" aria-label="အကောင့်မှထွက်ရန်" disabled={loggingOut} aria-busy={loggingOut}
            className="w-11 h-11 rounded-md flex items-center justify-center text-text-faint disabled:opacity-50 hover:text-coral hover:bg-coral/10 transition-colors shrink-0"
          >
            <LogOut size={14} />
          </button>
        </div>
      </div>
    </aside>
  )
}


function NavGroup({label,active,children}){
 const[open,setOpen]=useState(active);
 useEffect(()=>setOpen(active),[active]);
 return <details className="admin-nav-group" open={open} onToggle={e=>setOpen(e.currentTarget.open)}><summary>{label}<ChevronDown size={15} aria-hidden/></summary><div>{children}</div></details>
}
function SidebarLink({item,onNavigate}){
 const{to,label,icon:Icon,end,badge,badgeColor}=item;
 return <NavLink to={to} end={end} onClick={onNavigate} className={({isActive})=>`group flex items-center gap-3 px-3 py-2 rounded-lg text-[13px] transition-colors ${isActive?'bg-panel-raised text-text':'text-text-dim hover:text-text hover:bg-panel-raised/60'}`}>
  {({isActive})=><><Icon size={17} strokeWidth={1.8} className={isActive?'text-gold':''}/><span className="flex-1">{label}</span>{Boolean(badge)&&<span data-admin-nav-count aria-label={`ဆောင်ရွက်ရန် ${badge} ခု`} className={`tnum text-[11px] min-w-[20px] text-center px-1.5 py-0.5 rounded-full ${badgeColor==='coral'?'bg-coral/20 text-coral':badgeColor==='jade'?'bg-jade/20 text-jade':'bg-gold/20 text-gold'}`}>{badge}</span>}</>}
 </NavLink>
}
