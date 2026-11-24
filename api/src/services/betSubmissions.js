import {createHash} from 'node:crypto';

export async function ensureBetSubmissions(db) {
  await db.query(`CREATE TABLE IF NOT EXISTS bet_submissions (
    user_id BIGINT UNSIGNED NOT NULL,
    client_request_id VARCHAR(64) CHARACTER SET ascii COLLATE ascii_bin NOT NULL,
    fingerprint CHAR(64) CHARACTER SET ascii COLLATE ascii_bin NOT NULL,
    status_code SMALLINT UNSIGNED NULL, response JSON NULL,
    created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    PRIMARY KEY(user_id,client_request_id)
  ) ENGINE=InnoDB`);
}

export function betIdentity(request,kind) {
  const b=request.body,id=b?.client_request_id;
  if(typeof id!=='string'||!/^[A-Za-z0-9-]{16,64}$/.test(id))
    throw Object.assign(Error('bet_request_identity_required'),{statusCode:400});
  const animals=kind==='one'?[b.animal]:kind==='two'?[b.animal1,b.animal2]:[b.animal1,b.animal2,b.animal3];
  const fingerprint=createHash('sha256').update(JSON.stringify([kind,String(b.play_id),animals,b.amount])).digest('hex');
  return {userId:request.currentUser.user_id,id,fingerprint};
}

// This reservation, the bets, commission, balance and receipt commit together.
// Concurrent requests for the same identity wait on this row before reading it.
export async function reserveBet(conn,key) {
  await conn.query(`INSERT INTO bet_submissions(user_id,client_request_id,fingerprint)
    VALUES(?,?,?) ON DUPLICATE KEY UPDATE client_request_id=client_request_id`,[key.userId,key.id,key.fingerprint]);
  const [[row]]=await conn.query('SELECT fingerprint,status_code,response FROM bet_submissions WHERE user_id=? AND client_request_id=? FOR UPDATE',[key.userId,key.id]);
  if(!row||row.fingerprint!==key.fingerprint)
    throw Object.assign(Error('bet_request_conflict'),{statusCode:409});
  return row.response===null?null:{status:Number(row.status_code),body:typeof row.response==='string'?JSON.parse(row.response):row.response};
}

export async function rememberBet(conn,key,status,body) {
  await conn.query('UPDATE bet_submissions SET status_code=?,response=? WHERE user_id=? AND client_request_id=?',
    [status,JSON.stringify(body),key.userId,key.id]);
}

export async function getBetSubmission(request,reply) {
  const id=request.params.id;
  if(!/^[A-Za-z0-9-]{16,64}$/.test(id))return reply.code(400).send({detail:'Invalid request identity'});
  const [[row]]=await request.server.mysql.query('SELECT status_code,response FROM bet_submissions WHERE user_id=? AND client_request_id=?',
    [request.currentUser.user_id,id]);
  if(!row?.response)return reply.code(404).send({status:'unconfirmed'});
  return {status:'confirmed',status_code:Number(row.status_code),response:typeof row.response==='string'?JSON.parse(row.response):row.response};
}
