import {useEffect,useRef} from 'react';
import AlertToggle from '../../shared/AlertToggle';
import {useAdminAlerts} from '../../shared/AlertProvider';
import {selectToasts} from '../features/toast/toastSlice';
import { Wifi, WifiOff, Menu } from 'lucide-react'
import { useSelector } from 'react-redux'
import { selectSocketStatus } from '../features/socket/socketSlice'

export default function TopBar({ title, subtitle, menuOpen, onToggleMenu }) {
  const status = useSelector(selectSocketStatus)
  const alerts=useAdminAlerts();const toasts=useSelector(selectToasts),seen=useRef(new Set());
  useEffect(()=>{for(const t of toasts){if(!seen.current.has(t.id)&&['alert','info'].includes(t.kind))alerts.play();seen.current.add(t.id)}},[toasts,alerts.play]);

  return (
    <header className="admin-topbar h-16 sticky top-0 z-10 flex items-center gap-2 sm:gap-4 px-3 sm:px-6 border-b border-line bg-ink/95 backdrop-blur">
      <button id="admin-menu-toggle" className="admin-menu-toggle" aria-label="လမ်းညွှန်စာရင်း ဖွင့်ရန်" aria-expanded={menuOpen} aria-controls="admin-navigation" onClick={onToggleMenu}><Menu size={22} /></button>
      <div className="min-w-0">
        <h1 className="font-display font-semibold text-[18px] leading-tight truncate">{title}</h1>
        {subtitle && <p className="text-[12px] text-text-faint truncate">{subtitle}</p>}
      </div>

      <div className="flex-1" />

      <AlertToggle alerts={alerts}/>
      <SocketBadge status={status} />
    </header>
  )
}

function SocketBadge({ status }) {
  const isLive = status === 'connected'
  return (
    <div
      className="admin-connection-badge flex items-center gap-1.5 px-2.5 py-1 rounded-full border border-line text-[11px]"
      title={isLive ? "အချက်အလက်များ တိုက်ရိုက်ရရှိနေသည်" : 'Not connected — pages refresh on a timer until the connection returns'}
    >
      {isLive ? (
        <>
          <span className="w-1.5 h-1.5 rounded-full bg-jade live-dot" />
          <span className="connection-text text-text-dim">တိုက်ရိုက်</span>
        </>
      ) : (
        <>
          {status === 'connecting' || status === 'reconnecting'
            ? <Wifi size={12} className="text-gold" />
            : <WifiOff size={12} className="text-coral" />}
          <span className="connection-text text-text-faint capitalize">{({connecting:'ချိတ်ဆက်နေသည်',reconnecting:'ပြန်ချိတ်နေသည်',disconnected:'ချိတ်ဆက်မှုပြတ်နေသည်',idle:'ချိတ်ဆက်နေသည်'})[status]||'ပြန်ချိတ်နေသည်'}</span>
        </>
      )}
    </div>
  )
}

