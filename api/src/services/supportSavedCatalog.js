import {starterReplies,SAVED_CATALOG_REVISION} from '../../../shared/supportSaved.js';
import {createHash} from 'node:crypto';
import {legacyStarterHashes} from './supportSavedLegacy.js';

const content=['title','category','shortcut','body_my','body_ch'];
const same=(row,key)=>legacyStarterHashes[key]===createHash('sha256').update(JSON.stringify(content.map(field=>String(row[field]??'')))).digest('hex');

// Caller holds the staff row lock shared with saved-message edits. Upgrade
// only untouched v1 text. Edited/deleted v1 rows remain intact; the approved
// replacement gets its own durable identity, including its deletion tombstone.
export async function seedSavedReplies(conn,staffId){
 const[rows]=await conn.query("SELECT * FROM support_saved_messages WHERE staff_id=? AND client_id LIKE 'starter-%'",[staffId]);
 const existing=new Map(rows.map(row=>[row.client_id,row]));
 const insert=async(row,clientId)=>conn.query('INSERT IGNORE INTO support_saved_messages(staff_id,client_id,title,category,shortcut,body_my,body_ch,catalog_revision) VALUES(?,?,?,?,?,?,?,?)',[staffId,clientId,...content.map(key=>row[key]),SAVED_CATALOG_REVISION]);
 // Welcome/help are initially at the top; favorites and recently-used replies
 // still use the existing staff-controlled ordering.
 for(const row of [...starterReplies].reverse()){
  const clientId='starter-'+row.key,prior=existing.get(clientId);
  if(!prior){await insert(row,clientId);continue}
  if(Number(prior.catalog_revision)>=SAVED_CATALOG_REVISION)continue;
  if(!prior.deleted&&same(prior,row.key)){
   await conn.query('UPDATE support_saved_messages SET title=?,category=?,shortcut=?,body_my=?,body_ch=?,catalog_revision=?,version=version+1,updated_at=UTC_TIMESTAMP(3) WHERE id=?',[...content.map(key=>row[key]),SAVED_CATALOG_REVISION,prior.id]);
   await conn.query("INSERT INTO support_workspace_audit(staff_id,action,target_id,detail) VALUES(?,'saved-catalog-update',?,?)",[staffId,prior.id,JSON.stringify({catalog_revision:SAVED_CATALOG_REVISION,key:row.key})]);
  }else{
   await conn.query('UPDATE support_saved_messages SET catalog_revision=? WHERE id=?',[SAVED_CATALOG_REVISION,prior.id]);
   await insert(row,'starter-approved-v2-'+row.key);
  }
 }
 // Existing saved replies outside this approved set remain available.
}
