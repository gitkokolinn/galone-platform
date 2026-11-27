import {Component} from 'react';
import {RefreshCw,Headphones} from 'lucide-react';
export default class SupportErrorBoundary extends Component{
 state={failed:false};
 static getDerivedStateFromError(){return{failed:true}}
 render(){return this.state.failed?<div className="cs-login-shell"><div className="cs-restore" role="alert"><Headphones size={30}/><h1>စာမျက်နှာကို ပြန်ဖွင့်ပေးပါ</h1><p>စကားဝိုင်း ပြသရာတွင် ပြဿနာတစ်ခုရှိနေပါသည်။ ပြန်ဖွင့်ပြီး ဆက်လုပ်ပေးပါ။</p><button type="button" onClick={()=>location.reload()}><RefreshCw size={18}/>ပြန်ဖွင့်မည်</button></div></div>:this.props.children}
}
