import {normalizePhoneInput} from './accountIdentity.js';
import {browserDeviceHash} from './playerDevices.js';
import {getTranslation} from '../plugins/translations.js';
import {registrationGate,reviewIdentity,APPROVAL_MESSAGE} from './registrationApprovals.js';

export async function ensureRegistrationDevices(db){
 const[[existing]]=await db.query("SELECT COUNT(*) n FROM information_schema.TABLES WHERE TABLE_SCHEMA=DATABASE() AND TABLE_NAME='registration_devices'");
 await db.query(`CREATE TABLE IF NOT EXISTS registration_devices(
  device_hash CHAR(64) CHARACTER SET ascii COLLATE ascii_bin PRIMARY KEY,
  user_id BIGINT UNSIGNED NULL,
  registered_at DATETIME(3) NULL
 ) ENGINE=InnoDB`);
 // Existing registered browsers retain their first account. A later login on a
 // replacement phone is not a registration and does not consume its allowance.
 if(!Number(existing.n))await db.query(`INSERT IGNORE INTO registration_devices(device_hash,user_id,registered_at)
  SELECT d.device_hash,MIN(e.user_id),MIN(e.occurred_at)
  FROM player_security_events e JOIN player_devices d ON d.id=e.device_id
  WHERE e.action='registered' GROUP BY d.device_hash`);
}

export function registrationDeviceError(language){
 return {code:'DEVICE_ALREADY_REGISTERED',detail:getTranslation(language,'device_already_registered')};
}

export async function registrationDeviceStatus(request,reply){
 reply.header('Cache-Control','no-store');
 const hash=browserDeviceHash(request,reply);
 const[[row]]=await request.server.mysql.query('SELECT user_id FROM registration_devices WHERE device_hash=?',[hash]);
 const phone=normalizePhoneInput(request.query.phone),gate=await registrationGate(request.server.mysql,reviewIdentity(request,reply),phone||null),language=request.headers['accept-language']?.startsWith('zh')?'ch':'my';
 if(gate.required&&!gate.usable)return{can_register:false,review_required:true,code:'REGISTRATION_APPROVAL_REQUIRED',detail:APPROVAL_MESSAGE[language]};
 const allowed=!row?.user_id||gate.usable;
 return {can_register:allowed,...(!allowed?registrationDeviceError(language):{})};
}

// The reservation, account and welcome reward share one transaction. Concurrent
// submissions using the same browser cookie serialize on this primary key.
export async function reserveRegistrationDevice(conn,hash){
 await conn.query('INSERT INTO registration_devices(device_hash) VALUES(?) ON DUPLICATE KEY UPDATE device_hash=device_hash',[hash]);
 const[[row]]=await conn.query('SELECT user_id FROM registration_devices WHERE device_hash=? FOR UPDATE',[hash]);
 return !row.user_id;
}
export async function bindRegistrationDevice(conn,hash,userId){
 const[result]=await conn.query('UPDATE registration_devices SET user_id=?,registered_at=UTC_TIMESTAMP(3) WHERE device_hash=? AND user_id IS NULL',[userId,hash]);
 if(result.affectedRows!==1)throw Error('Registration device reservation was lost');
}
