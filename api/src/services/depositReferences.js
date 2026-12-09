import {financeFail} from './financeAuth.js';
import {idOf} from './financeData.js';
import {transferReferenceInput} from '../../../shared/transferReference.js';

// Five digits repeat across banks and days. These are candidates for bank
// verification, never proof of duplicate payment or grounds for auto-rejection.
export async function depositReferenceMatches(db,row){
 const reference=transferReferenceInput(row.transaction_number||''),suffix=/\d{5}$/.exec(reference)?.[0];
 if(!suffix)return {suffix:null,data:[],more:false};
 const[rows]=await db.query(`SELECT r.id,r.user_id,u.username,r.amount,r.method,r.acc_name,r.acc_number,r.transaction_number,r.recipient_name,r.recipient_phone,r.status,r.created_at
  FROM recharge_requests r JOIN users u ON u.user_id=r.user_id
  WHERE r.id<>? AND r.method=? AND RIGHT(r.transaction_number,5)=?
   AND r.status IN ('pending','completed')
   AND r.created_at>=DATE_SUB(?,INTERVAL 90 DAY) AND r.created_at<DATE_ADD(?,INTERVAL 1 DAY)
   AND (? IS NULL OR r.recipient_phone IS NULL OR r.recipient_phone=?)
  ORDER BY (r.amount=?) DESC,r.created_at DESC,r.id DESC LIMIT 9`,
 [row.id,row.method,suffix,row.created_at,row.created_at,row.recipient_phone||null,row.recipient_phone||null,row.amount]);
 return {suffix,data:rows.slice(0,8),more:rows.length>8};
}

export async function completedDepositChoices(db,id,query={}){
 id=idOf(id);const[[source]]=await db.query('SELECT user_id FROM recharge_requests WHERE id=?',[id]);
 if(!source)financeFail('တောင်းဆိုချက်ကို ရှာမတွေ့ပါ။',404);
 const q=String(query.q||'').trim().slice(0,100),params=[source.user_id,id];
 let where="user_id=? AND id<>? AND status='completed'";
 if(q){where+=' AND (CAST(id AS CHAR)=? OR transaction_number LIKE ? OR CAST(amount AS CHAR)=?)';params.push(q,'%'+q+'%',q)}
 const[rows]=await db.query(`SELECT id,amount,method,transaction_number,acc_name,acc_number,recipient_name,recipient_phone,created_at FROM recharge_requests WHERE ${where} ORDER BY id DESC LIMIT 21`,params);
 return {data:rows.slice(0,20),more:rows.length>20};
}
