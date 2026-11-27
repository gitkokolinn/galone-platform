const numerals={'零':'0','〇':'0','一':'1','二':'2','两':'2','三':'3','四':'4','五':'5','六':'6','七':'7','八':'8','九':'9'};
export function outcomeAmount(value){
 const text=String(value??'').normalize('NFKC').trim().replace(/[၀-၉]/g,c=>String(c.charCodeAt(0)-0x1040)).replace(/[零〇一二两三四五六七八九]/g,c=>numerals[c]);
 if(!text)return null;
 if(!/^\d+$/.test(text)&&!/^\d{1,3}(,\d{3})+$/.test(text))throw Error('ပမာဏကို အပေါင်းကိန်းပြည့်ဖြင့် ဖြည့်ပေးပါ။');
 const n=Number(text.replaceAll(',',''));if(!Number.isSafeInteger(n))throw Error('ပမာဏ အလွန်များနေပါသည်။ ပြန်စစ်ပေးပါ။');return n;
}
export function outcomePatch({state='all',min='',max=''}){
 if(!['all','won','lost','even','unsettled'].includes(state))throw Error('နိုင်သူ သို့မဟုတ် ရှုံးသူကို ရွေးပေးပါ။');
 const patch={win_state:state==='all'?null:state,net_min:null,net_max:null};
 if(!['won','lost'].includes(state))return patch;
 const low=outcomeAmount(min),high=outcomeAmount(max);if(low!==null&&high!==null&&low>high)throw Error('အများဆုံးပမာဏကို အနည်းဆုံးပမာဏထက် မငယ်အောင် ဖြည့်ပေးပါ။');
 // Net is payout minus stake. A loss of 10k–50k is net -50k–-10k.
 return {...patch,net_min:state==='lost'?(high===null?null:-high):low,net_max:state==='lost'?(low===null?null:-low):high};
}
export function outcomeDraft(filters={}){
 const state=filters.win_state||'all',value=k=>filters[k]===undefined||filters[k]===null||filters[k]===''?'':String(filters[k]);
 return {state,min:state==='lost'?(value('net_max')?String(Math.abs(Number(filters.net_max))):''):['won'].includes(state)?value('net_min'):'',max:state==='lost'?(value('net_min')?String(Math.abs(Number(filters.net_min))):''):state==='won'?value('net_max'):''};
}
export function outcomeDescription(filters={}){
 const d=outcomeDraft(filters),money=v=>Number(v).toLocaleString('en-US')+' ကျပ်';
 if(['won','lost'].includes(d.state)){const label=d.state==='lost'?'ရှုံးငွေ':'နိုင်ငွေ';return d.min&&d.max?`${label} ${money(d.min)} မှ ${money(d.max)} အထိ`:d.min?`${label} ${money(d.min)} နှင့်အထက်`:d.max?`${label} ${money(d.max)} အထိ`:d.state==='lost'?'အသားတင်ရှုံးသူများ':'အသားတင်နိုင်သူများ'}
 if(d.state==='even')return 'အရင်းကျေသူများ';if(d.state==='unsettled')return 'ပြီးဆုံးကစားမှု မရှိသူများ';
 if(filters.net_min!==undefined||filters.net_max!==undefined)return `အသားတင်နိုင်ရှုံး ${filters.net_min??'ကန့်သတ်မထား'} မှ ${filters.net_max??'ကန့်သတ်မထား'} အထိ`;
 return '';
}
