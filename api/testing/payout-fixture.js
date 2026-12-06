import {readFileSync} from 'node:fs';
import './guard.js';
import {randomUUID} from 'node:crypto';import {mkdir,unlink} from 'node:fs/promises';import {resolve} from 'node:path';
import {fingerprint} from '../src/services/financeData.js';import {checkedChatFile,supportFileRoot,persistChatFile} from '../src/services/supportFiles.js';
const png=readFileSync(new URL('../../testing/fixtures/payout-test.png',import.meta.url));
// Old wallet suites supply the external-transfer evidence as a guarded fixture.
// The receipt acceptance suite separately exercises every real report/upload API.
export async function seedPayoutReceipt(db,type,id,actor='local-fixture'){
 const table=type==='withdraw'?'withdraw_requests':'commission_withdraw_requests',[[row]]=await db.query(`SELECT * FROM ${table} WHERE id=?`,[id]);if(!row||row.status!=='pending')return;
 const[[state]]=await db.query('SELECT receipt_id FROM payout_transfer_states WHERE request_type=? AND request_id=?',[type,id]);if(state?.receipt_id)return;
 const dir=resolve(supportFileRoot(),'payout-receipts'),key=randomUUID(),file=checkedChatFile('fixture.png',png);await mkdir(dir,{recursive:true});await persistChatFile(dir,key,png);
 const[insert]=await db.query('INSERT IGNORE INTO payout_receipt_images(request_type,request_id,storage_key,original_name,mime_type,size_bytes,sha256,uploaded_by) VALUES(?,?,?,?,?,?,?,?)',[type,id,key,file.original_name,file.mime_type,file.size_bytes,file.sha256,row.claimed_by||actor]);
 const[[image]]=await db.query('SELECT id FROM payout_receipt_images WHERE request_type=? AND request_id=? AND sha256=?',[type,id,file.sha256]);if(!insert.insertId)await unlink(resolve(dir,key));
 await db.query('INSERT INTO payout_transfer_states(request_type,request_id,reported_by,fingerprint,receipt_id) VALUES(?,?,?,?,?) ON DUPLICATE KEY UPDATE receipt_id=VALUES(receipt_id)',[type,id,row.claimed_by||actor,fingerprint(type,row),image.id]);
}
export async function seedPayoutPath(db,path){let m=path.match(/\/requests\/(withdraw|commission)\/(\d+)\/complete$/);if(m)return seedPayoutReceipt(db,m[1],m[2]);m=path.match(/\/withdraw\/(commission\/)?(\d+)\/approve$/);if(m)return seedPayoutReceipt(db,m[1]?'commission':'withdraw',m[2])}
