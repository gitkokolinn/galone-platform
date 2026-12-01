import {LoaderCircle,MessageCircle,RefreshCw,Users} from 'lucide-react';
import {inboxWhen} from './viewHelpers';
import {supportText} from './messages';
export default function SupportUsers({support,users,opening,onOpen}){
 const t=key=>supportText(key,support.language),rows=users.data?.data||[];
 return <>
  {users.error&&<div className="cs-inbox-status error" role="alert" data-support-users-error><strong>{t('users_error')}</strong><p>{users.error}</p>{users.data&&<small>{t('inbox_stale')}</small>}<button type="button" data-support-users-retry disabled={users.loading} onClick={users.refresh}><RefreshCw size={15}/>{t(users.loading?'inbox_refreshing':'inbox_retry')}</button></div>}
  {users.loading&&!users.data&&<div className="cs-inbox-status" role="status" data-support-users-loading><RefreshCw size={20} className="cs-spinning"/><p>{t('users_loading')}</p></div>}
  {users.loading&&users.data&&<p className="cs-inbox-refreshing" role="status">{t('inbox_refreshing')}</p>}
  {rows.length>0&&<p className="cs-users-order">{t('users_order')}</p>}
  {rows.map(user=>{
   const name=user.username||'ကစားသူ #'+user.user_id,busy=opening===user.user_id;
   return <button type="button" key={user.user_id} data-support-user={user.user_id} data-support-user-online={user.is_online||undefined} className={'cs-user-row'+(user.is_online?' is-online':'')+(user.conversation_id?' has-thread':'')} disabled={busy} title={t('start_chat')} aria-label={name+'. '+t('start_chat')} onClick={()=>onOpen(user)}>
    <span className="cs-user-avatar-wrap"><span className="cs-user-avatar">{name.slice(0,1).toUpperCase()}</span>{user.is_online&&<span className="cs-user-presence" aria-hidden="true"/>}</span>
    <span className="cs-user-body">
     <span className="cs-user-top"><strong>{name}</strong>{user.unread>0&&<b className="cs-user-unread">{user.unread>99?'99+':user.unread}</b>}</span>
     <span className="cs-user-meta">{user.is_online?<span className="cs-active-now" data-support-active-now><span className="cs-active-dot" aria-hidden="true"/>{t('active_now')}</span>:<small>{t('last_active')} {inboxWhen(user.last_active_at)}</small>}<small className="cs-user-id">#{user.user_id}</small></span>
    </span>
    <span className="cs-user-open" aria-hidden="true">{busy?<LoaderCircle size={18} className="cs-spinning"/>:<MessageCircle size={18}/>}</span>
   </button>;
  })}
  {!users.loading&&users.data&&!rows.length&&<div className="cs-empty-list" data-support-users-empty><Users/><p>{t('users_empty')}</p><small>{t('users_empty_help')}</small></div>}
 </>;
}
