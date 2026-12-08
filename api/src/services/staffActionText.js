import {STAFF_ACTION_DEFAULTS} from '../../../shared/staffActionReasons.js';
export {STAFF_ACTION_DEFAULTS};
export function staffActionText(value,fallback='',max=1000){if(value!=null&&typeof value!=='string')throw Object.assign(Error('အကြောင်းရင်း / မှတ်စု အချက်အလက် မမှန်ပါ။'),{statusCode:400});const text=String(value||'').trim();if([...text].length>max||/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/.test(text))throw Object.assign(Error('အကြောင်းရင်း / မှတ်စုကို သတ်မှတ်အရှည်အတွင်း ဖြည့်ပေးပါ။'),{statusCode:400});return text||fallback;}
