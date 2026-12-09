import {isIP} from 'node:net';
const states=new WeakMap();
export function installPlayerLocations(app){const s={queued:new Set(),known:new Map(),running:false,closed:false};states.set(app,s);app.addHook('onClose',async()=>{s.closed=true;s.queued.clear()})}
export function publicLocationIp(value){
 let ip=String(value||'').trim();if(ip.startsWith('::ffff:'))ip=ip.slice(7);
 const version=isIP(ip);if(!version)return null;
 if(version===4){const[a,b]=ip.split('.').map(Number);if(a===0||a===10||a===127||a>=224||a===169&&b===254||a===172&&b>=16&&b<=31||a===192&&[0,168].includes(b)||a===100&&b>=64&&b<=127||a===198&&([18,19].includes(b)||b===51&&ip.split('.')[2]==='100')||a===203&&b===0&&ip.split('.')[2]==='113')return null}
 else {ip=ip.toLowerCase();if(!/^[23][0-9a-f]{0,3}:/.test(ip)||ip.startsWith('2001:db8:')||ip.startsWith('2001:0:')||ip.startsWith('2002:'))return null}
 return ip;
}
export async function ensurePlayerLocations(db){
 const[[column]]=await db.query("SELECT COUNT(*) n FROM information_schema.COLUMNS WHERE TABLE_SCHEMA=DATABASE() AND TABLE_NAME='player_devices' AND COLUMN_NAME='first_location'");
 if(!Number(column.n))try{await db.query('ALTER TABLE player_devices ADD COLUMN first_location JSON NULL')}catch(e){if(e.code!=='ER_DUP_FIELDNAME')throw e}
 await db.query(`CREATE TABLE IF NOT EXISTS player_ip_locations(ip VARCHAR(45) PRIMARY KEY,state VARCHAR(20) NOT NULL,city VARCHAR(100),country VARCHAR(100),country_code VARCHAR(2),provider VARCHAR(30) NOT NULL DEFAULT 'ipapi.is',checked_at DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),expires_at DATETIME(3) NOT NULL,KEY location_expiry(expires_at)) ENGINE=InnoDB`);
 await db.query('CREATE TABLE IF NOT EXISTS player_geo_usage(day DATE PRIMARY KEY,calls INT UNSIGNED NOT NULL DEFAULT 0) ENGINE=InnoDB');
}
const clean=(v,n)=>typeof v==='string'?v.replace(/[\x00-\x1f\x7f]/g,'').slice(0,n):null;
export async function resolveIpLocation(db,value,{fetcher=fetch,key=process.env.IPAPI_IS_KEY||'',limit=key?900:25}={}){
 const ip=publicLocationIp(value);if(!ip)return {state:'unavailable'};
 const[[cached]]=await db.query('SELECT * FROM player_ip_locations WHERE ip=? AND expires_at>UTC_TIMESTAMP(3)',[ip]);if(cached)return cached;
 // Persist the daily budget before an external call, including failed attempts.
 await db.query('INSERT IGNORE INTO player_geo_usage(day,calls) VALUES(UTC_DATE(),0)');
 const[count]=await db.query('UPDATE player_geo_usage SET calls=calls+1 WHERE day=UTC_DATE() AND calls<?',[limit]);
 if(!count.affectedRows)return {state:'quota'};
 let state='unavailable',city=null,country=null,code=null;
 try{
  const response=await fetcher('https://api.ipapi.is/?q='+encodeURIComponent(ip),{signal:AbortSignal.timeout(3000),headers:{Accept:'application/json',...(key?{'X-API-Key':key}:{})}});
  if(response.ok){const d=await response.json(),location=d.location||d;if(publicLocationIp(d.ip)===ip&&!d.error&&!d.is_bogon){city=clean(location.city,100);country=clean(location.country,100);code=/^[A-Z]{2}$/.test(location.country_code||'')?location.country_code:null;if(city||country)state='ready'}}
 }catch{/* Location lookup is optional; it never changes an account or money state. */}
 await db.query(`INSERT INTO player_ip_locations(ip,state,city,country,country_code,expires_at) VALUES(?,?,?,?,?,DATE_ADD(UTC_TIMESTAMP(3),INTERVAL ? HOUR)) ON DUPLICATE KEY UPDATE state=VALUES(state),city=VALUES(city),country=VALUES(country),country_code=VALUES(country_code),checked_at=UTC_TIMESTAMP(3),expires_at=VALUES(expires_at)`,[ip,state,city,country,code,state==='ready'?720:6]);
 return {state,city,country,country_code:code};
}
export async function copyFirstLocationFromCache(db,deviceId){
 await db.query(`UPDATE player_devices d JOIN player_ip_locations l ON l.ip=d.first_ip SET d.first_location=JSON_OBJECT('state','ready','city',l.city,'country',l.country,'country_code',l.country_code,'source','ip','checked_at',DATE_FORMAT(l.checked_at,'%Y-%m-%dT%H:%i:%s.%fZ')) WHERE d.id=? AND d.first_location IS NULL AND d.first_seen_at>=DATE_SUB(UTC_TIMESTAMP(3),INTERVAL 1 DAY) AND l.state='ready' AND l.expires_at>UTC_TIMESTAMP(3)`,[deviceId]);
}
export async function rememberFirstLocation(db,ip,result){
 if(result.state!=='ready')return;
 await db.query('UPDATE player_devices SET first_location=? WHERE first_ip=? AND first_location IS NULL AND first_seen_at>=DATE_SUB(UTC_TIMESTAMP(3),INTERVAL 1 DAY)',[JSON.stringify({...locationView(result),checked_at:result.checked_at||new Date().toISOString()}),ip]);
}
export function queueIpLocation(app,value){
 const ip=publicLocationIp(value);if(!ip||process.env.GEOLOCATION==='off'||process.env.GALONE_TESTING==='true')return;
 let s=states.get(app);if(!s){s={queued:new Set(),known:new Map(),running:false,closed:false};states.set(app,s)}
 const now=Date.now();if(s.closed||s.queued.has(ip)||(s.known.get(ip)||0)>now||s.queued.size>=200)return;
 s.queued.add(ip);if(s.running)return;s.running=true;
 void(async()=>{while(!s.closed&&s.queued.size){const ip=s.queued.values().next().value;s.queued.delete(ip);try{const result=await resolveIpLocation(app.mysql,ip);await rememberFirstLocation(app.mysql,ip,result);s.known.set(ip,Date.now()+(result.state==='ready'?86400000:3600000))}catch{app.log?.warn('Approximate player location unavailable');s.known.set(ip,Date.now()+3600000)}while(s.known.size>2000)s.known.delete(s.known.keys().next().value)}s.running=false})().catch(()=>{s.running=false});
}
export const locationView=row=>row?.state==='ready'?{state:'ready',city:row.city||null,country:row.country||null,country_code:row.country_code||null,source:'ip',checked_at:row.checked_at||null}:{state:'unavailable',source:'ip'};
