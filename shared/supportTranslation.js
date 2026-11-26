export const translationLabels={
 my:{automatic:'အလိုအလျောက် ဘာသာပြန်ထားသည်',original:'မူရင်းကြည့်ရန်',loading:'ဘာသာပြန်နေသည်…',failed:'ဘာသာပြန်မရသေးပါ။ မူရင်းစာကို ပြထားပါတယ်။',retry:'ပြန်ကြိုးစားမည်',setup:'အလိုအလျောက် ဘာသာပြန်ဝန်ဆောင်မှု မချိတ်ဆက်ရသေးပါ။'},
 ch:{automatic:'已自动翻译',original:'查看原文',loading:'正在翻译…',failed:'暂时无法翻译，已显示原文。',retry:'重试翻译',setup:'自动翻译服务尚未连接。'}
};
export function needsChatTranslation(text,target){return typeof text==='string'&&(target==='my'?/\p{Script=Han}/u.test(text):target==='ch'?/\p{Script=Myanmar}/u.test(text):false)}
// Limit work per browser and discard queued work when its conversation closes.
let active=0;const queue=[];
function drain(){while(active<2&&queue.length){const job=queue.shift();if(job.signal.aborted){job.reject(job.signal.reason);continue}active++;void Promise.resolve().then(job.run).then(job.resolve,job.reject).finally(()=>{active--;drain()})}}
export function queueChatTranslation(run,signal){return new Promise((resolve,reject)=>{if(signal.aborted)return reject(signal.reason);const job={run,signal,resolve,reject};queue.push(job);const abort=()=>{const i=queue.indexOf(job);if(i>=0){queue.splice(i,1);reject(signal.reason)}};signal.addEventListener('abort',abort,{once:true});const finish=fn=>v=>{signal.removeEventListener('abort',abort);fn(v)};job.resolve=finish(resolve);job.reject=finish(reject);drain()})}
