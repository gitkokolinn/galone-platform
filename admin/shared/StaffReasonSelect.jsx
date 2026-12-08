import './staffActions.css';
import {STAFF_ACTION_REASONS} from '../../shared/staffActionReasons';
export default function StaffReasonSelect({kind,value,onChange,label='အကြောင်းရင်း',disabled=false,required=true}){
 const options=STAFF_ACTION_REASONS[kind]||[],legacy=value&&!options.includes(value);return <label className="staff-reason-select">{label}<select aria-label={label} value={value||''} disabled={disabled} required={required} onChange={e=>onChange(e.target.value)}><option value="">အကြောင်းရင်း ရွေးပေးပါ</option>{legacy&&<option value={value}>{value}</option>}{options.map(text=><option key={text} value={text}>{text}</option>)}</select></label>;
}
