import './guard.js';
// Tests explicitly control both services; production compatibility is via APIs,
// not by silently rewriting the retired combined SQL fields at read time.
export const PAYMENT_STATE_COLUMNS=[
 'payment_override','payment_override_until','payment_override_by','payment_override_at',
 ...['deposit','withdraw'].flatMap(kind=>['override','override_until','override_by','override_at'].map(field=>'payment_'+kind+'_'+field)),
 'payment_service_revision',
];
export async function snapshotPaymentOverrides(db){const[[row]]=await db.query('SELECT '+PAYMENT_STATE_COLUMNS.join(',')+' FROM settings WHERE id=1');return row}
export async function restorePaymentOverrides(db,row){
 if(!row)return;
 const fields=PAYMENT_STATE_COLUMNS.filter(key=>key!=='payment_service_revision');
 // The live plugin orders broadcasts by revision; restoration is itself a new
 // state change and must never make later legitimate updates look stale.
 await db.query('UPDATE settings SET '+fields.map(key=>key+'=?').join(',')+',payment_service_revision=GREATEST(payment_service_revision,?)+1 WHERE id=1',[...fields.map(key=>row[key]??null),Number(row.payment_service_revision)||0]);
}
export async function setAllPaymentOverrides(db,mode='open',{minutes=15,actor='automated local checks'}={}){
 const value=mode==='auto'?'none':mode;
 if(!['none','open','closed'].includes(value))throw Error('Invalid local payment fixture mode');
 const until=value==='none'?null:new Date(Date.now()+minutes*60000),params=[],updates=[];
 for(const prefix of ['payment_','payment_deposit_','payment_withdraw_']){
  for(const[key,v]of [['override',value],['override_until',until],['override_by',actor]]){updates.push(prefix+key+'=?');params.push(v)}updates.push(prefix+'override_at=UTC_TIMESTAMP()');
 }
 updates.push('payment_service_revision=payment_service_revision+1');await db.query('UPDATE settings SET '+updates.join(',')+' WHERE id=1',params);
}
