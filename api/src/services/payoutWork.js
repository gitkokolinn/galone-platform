import crypto from 'node:crypto';

const tables={withdraw:'withdraw_requests',commission:'commission_withdraw_requests'};
export const workFail=(message,statusCode=409)=>{throw Object.assign(Error(message),{statusCode})};
export async function ensurePayoutWork(db){
 await db.query(`CREATE TABLE IF NOT EXISTS finance_payout_work(request_type VARCHAR(20) NOT NULL,request_id BIGINT UNSIGNED NOT NULL,holder_hash CHAR(64) NOT NULL,actor VARCHAR(100) NOT NULL,fingerprint CHAR(64) NOT NULL,version BIGINT UNSIGNED NOT NULL DEFAULT 1,started_at DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),PRIMARY KEY(request_type,request_id)) ENGINE=InnoDB`);
}
// The authenticated login and this browser tab both participate. Sharing a
// staff username does not grant another phone the current payment handoff.
export function payoutWorkHolder(secret,staff,value){
 if(value&&!/^[a-f0-9-]{36}$/i.test(value))return null;
 // Older loaded dashboards are still isolated by their authenticated login.
 // New dashboards additionally isolate tabs and survive reloads.
 return crypto.createHmac('sha256',secret).update(JSON.stringify([staff.kind||'finance',staff.id,staff.csrf,value||'legacy-login'])).digest('hex');
}
export async function workState(db,type,id){
 if(!tables[type])return null;
 const[[row]]=await db.query('SELECT * FROM finance_payout_work WHERE request_type=? AND request_id=?',[type,id]);return row||null;
}
export async function assertPayoutWork(db,type,id,holder,row){
 const work=await workState(db,type,id);
 if(!work&&row?.claimed_by)workFail('ယခင်က ကိုင်တွယ်ထားသော တောင်းဆိုချက်ဖြစ်ပါသည်။ ငွေမထပ်လွှဲဘဲ Main admin ထံ မူလငွေလွှဲကို စစ်ဆေးခိုင်းပါ။');
 if(work&&(!holder||work.holder_hash!==holder))workFail('အခြားစက်မှ ဤငွေထုတ်ကို ဆောင်ရွက်နေပါသည်။ ငွေထပ်မလွှဲပါနှင့်။ လိုအပ်ပါက Main admin ထံ ဆက်သွယ်ပေးပါ။');
 return work;
}
export async function payoutWorkView(db,type,id,holder,row){
 const work=await workState(db,type,id);return work?{mine:!!holder&&work.holder_hash===holder,version:Number(work.version),started_at:work.started_at}:tables[type]&&row?.status==='pending'&&row.claimed_by?{mine:false,version:0,legacy:true}:null;
}
export async function startPayoutWork(db,type,row,staff,fingerprint){
 if(!staff.workHolder)workFail('ဤစက်အတွက် လုံခြုံသောလုပ်ဆောင်မှုအမှတ် မရသေးပါ။ စာမျက်နှာပြန်ဖွင့်ပေးပါ။',400);
 const old=await assertPayoutWork(db,type,row.id,staff.workHolder,row);
 if(old){if(old.fingerprint!==fingerprint)workFail('လက်ခံသူ သို့မဟုတ် ပမာဏ ပြောင်းသွားပါပြီ။ ငွေမလွှဲဘဲ Main admin ထံ စစ်ဆေးခိုင်းပါ။');return old}
 await db.query('INSERT INTO finance_payout_work(request_type,request_id,holder_hash,actor,fingerprint) VALUES(?,?,?,?,?)',[type,row.id,staff.workHolder,staff.actor||`${staff.kind==='owner'?'admin':'finance'}#${staff.id}`,fingerprint]);
 return workState(db,type,row.id);
}
export async function releasePayoutWork(db,type,id,holder){
 await assertPayoutWork(db,type,id,holder);
 await db.query('DELETE FROM finance_payout_work WHERE request_type=? AND request_id=?',[type,id]);
}
