import {createHash} from 'node:crypto';
const ownerTypes=new Set(['irregular_amount_edit','irregular_request']);
const hash=value=>createHash('sha256').update(JSON.stringify(value)).digest('hex');
const text=value=>String(value||'').normalize('NFC').trim().replace(/\s+/g,' ');
const ids=value=>{try{return[...new Set((typeof value==='string'?JSON.parse(value):value||[]).map(String))].sort()}catch{return[]}};
export const riskOwnerRequired=row=>!!Number(row.owner_required)||ownerTypes.has(row.risk_type);
export const riskEvidenceHash=row=>hash({user_id:String(row.user_id),type:row.risk_type||'',event_type:row.event_type||'',reason:text(row.reason||row.flag),evidence:text(row.evidence),refs:text(row.related_refs),related:ids(row.related_user_ids),material:row.material_evidence?canonical(typeof row.material_evidence==='string'?JSON.parse(row.material_evidence):row.material_evidence):null});
export function canonical(value){if(Array.isArray(value))return value.map(canonical).sort((a,b)=>JSON.stringify(a).localeCompare(JSON.stringify(b)));if(value&&typeof value==='object')return Object.fromEntries(Object.keys(value).filter(k=>!['observed_at','updated_at','last_seen_at','checked_at'].includes(k)).sort().map(k=>[k,canonical(value[k])]));return typeof value==='string'?text(value):value}
export const riskMaterialKey=(row,material)=>hash({user_id:String(row.user_id),type:row.risk_type||'',evidence:material?canonical(material):riskEvidenceHash(row)});
export const riskView=row=>({...row,evidence_fingerprint:riskEvidenceHash(row),review_version:Number(row.review_version||0),owner_required:riskOwnerRequired(row)});
export const riskReviewKey=rows=>hash(rows.filter(r=>r.review_status==='open').map(r=>[String(r.id),Number(r.review_version||0),riskEvidenceHash(r),riskOwnerRequired(r)]).sort((a,b)=>Number(a[0])-Number(b[0])));
export async function ensureRiskEvidence(db){
 const[cols]=await db.query('SHOW COLUMNS FROM fraud_alerts');for(const[name,definition]of Object.entries({snapshot_key:'CHAR(64) NULL',material_evidence:'JSON NULL',review_version:'BIGINT UNSIGNED NOT NULL DEFAULT 0',review_note:'VARCHAR(1000) NULL',owner_required:'TINYINT NOT NULL DEFAULT 0'}))if(!cols.some(c=>c.Field===name))await db.query(`ALTER TABLE fraud_alerts ADD ${name} ${definition}`);
 if(!cols.some(c=>c.Field==='review_version')){await db.query("UPDATE fraud_alerts SET review_status='reviewed' WHERE resolved=1 AND review_status='open'");await db.query("UPDATE fraud_alerts SET resolved=1 WHERE review_status IN ('reviewed','dismissed')")}
 const[index]=await db.query("SHOW INDEX FROM fraud_alerts WHERE Key_name='risk_material_once'");if(!index.length)await db.query('ALTER TABLE fraud_alerts ADD UNIQUE KEY risk_material_once(snapshot_key)');
 await db.query(`CREATE TABLE IF NOT EXISTS risk_review_history(id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,alert_id BIGINT UNSIGNED NOT NULL,actor VARCHAR(100) NOT NULL,status VARCHAR(30) NOT NULL,review_version BIGINT UNSIGNED NOT NULL,evidence_fingerprint CHAR(64) NOT NULL,note VARCHAR(1000) NOT NULL,created_at DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),UNIQUE KEY risk_review_once(alert_id,review_version)) ENGINE=InnoDB`);
}
