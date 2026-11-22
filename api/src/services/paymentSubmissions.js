import {createHash} from 'node:crypto';
export async function ensurePaymentSubmissions(db){
 await db.query(`CREATE TABLE IF NOT EXISTS payment_submissions (
 user_id BIGINT NOT NULL, kind VARCHAR(24) NOT NULL, client_id VARCHAR(64) NOT NULL,
 fingerprint CHAR(64) NOT NULL, response JSON NOT NULL, created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
 PRIMARY KEY(user_id,kind,client_id)) ENGINE=InnoDB`);
}
function identity(request,kind){
 const id=request.body?.client_request_id;
 if(id===undefined)return null; // Older clients retain the existing pending/transaction-ID guards.
 if(typeof id!=='string'||!/^[a-zA-Z0-9-]{16,64}$/.test(id))throw Object.assign(Error('Invalid request identity'),{statusCode:400});
 const {client_request_id,recipient_token,...body}=request.body;
 const fingerprint=createHash('sha256').update(JSON.stringify(body,Object.keys(body).sort())).digest('hex');
 return {userId:request.currentUser.user_id,kind,id,fingerprint};
}
// Call only while holding the authenticated user's row lock, in the same
// transaction as request creation and any balance reservation.
export async function previousSubmission(db,request,kind){
 const key=identity(request,kind);if(!key)return null;
 const [[row]]=await db.query('SELECT fingerprint,response FROM payment_submissions WHERE user_id=? AND kind=? AND client_id=?',[key.userId,kind,key.id]);
 if(!row)return null;
 if(row.fingerprint!==key.fingerprint)throw Object.assign(Error(request.currentUser.language==='ch'?'请求内容已更改，请重新检查。':'တောင်းဆိုချက် အချက်အလက် ပြောင်းလဲနေပါတယ်။ ပြန်စစ်ပေးပါ။'),{statusCode:409});
 return typeof row.response==='string'?JSON.parse(row.response):row.response;
}
export async function rememberSubmission(db,request,kind,response){
 const key=identity(request,kind);if(!key)return;
 await db.query('INSERT INTO payment_submissions(user_id,kind,client_id,fingerprint,response) VALUES(?,?,?,?,?)',[key.userId,kind,key.id,key.fingerprint,JSON.stringify(response)]);
}
