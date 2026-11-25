import {useId,useState} from 'react';
import {Eye,EyeOff} from 'lucide-react';
export default function PasswordField(){
 const id=useId(),[shown,setShown]=useState(false),Icon=shown?EyeOff:Eye;
 return <div className="field"><label htmlFor={id}>စကားဝှက်</label><div className="finance-password"><input id={id} name="password" type={shown?'text':'password'} required autoComplete="current-password"/><button type="button" aria-label={shown?'စကားဝှက် ဖျောက်ရန်':'စကားဝှက် ကြည့်ရန်'} aria-pressed={shown} onClick={()=>setShown(value=>!value)}><Icon size={19} aria-hidden="true"/></button></div></div>;
}
