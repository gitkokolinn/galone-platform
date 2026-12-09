import {observePlayerDevice} from './playerDevices.js';
import {PRESENCE_FRESHNESS} from '../../../shared/playerPresence.js';
import {queueIpLocation,locationView} from './playerLocations.js';
const pages=new Set(['play','deposit','withdraw','profile','support','account','other']);
export async function ensurePlayerPresence(db){
 await db.query(`CREATE TABLE IF NOT EXISTS player_device_presence(device_id BIGINT UNSIGNED PRIMARY KEY,last_active_at DATETIME(3) NULL,last_signal_at DATETIME(3) NOT NULL,page VARCHAR(20),ip VARCHAR(45),KEY presence_last_active(last_active_at),CONSTRAINT presence_device_ref FOREIGN KEY(device_id) REFERENCES player_devices(id) ON DELETE CASCADE) ENGINE=InnoDB`);
}
export function livePresence(socket,now=Date.now()){
 const p=socket.playerPresence;return !!(p?.visible&&socket.readyState===1&&now-p.lastSignalAt<=PRESENCE_FRESHNESS);
}
export async function trackPlayerPresence(app,socket,request,userId){
 // The caller has verified the websocket's user and session. Reuse its signed
 // browser cookie and the canonical device directory, not a second device ID.
 const observed={...request,server:app,headers:{...request.headers,authorization:request.headers.authorization||'Bearer '+String(request.query?.token||'')}};
 const deviceId=await observePlayerDevice(observed,null,userId);
 const p=socket.playerPresence={deviceId,visible:false,lastActiveAt:null,lastSignalAt:0,page:null};
 let writing=false,queued=false,lastSaved=0,lastVisible=false,closed=false;
 async function persist(force=false){
  if(!deviceId||!p.lastActiveAt||!force&&Date.now()-lastSaved<60000)return;
  if(writing){queued=true;return}writing=true;const active=p.lastActiveAt,signal=p.lastSignalAt,page=p.page;
  try{await app.mysql.query(`INSERT INTO player_device_presence(device_id,last_active_at,last_signal_at,page,ip) VALUES(?,?,?,?,?) ON DUPLICATE KEY UPDATE last_active_at=GREATEST(last_active_at,VALUES(last_active_at)),last_signal_at=GREATEST(last_signal_at,VALUES(last_signal_at)),page=IF(VALUES(last_signal_at)>=last_signal_at,VALUES(page),page),ip=VALUES(ip)`,[deviceId,new Date(active),new Date(signal),page,String(request.ip||'').slice(0,45)]);lastSaved=Date.now()}
  catch{app.log?.warn('Player foreground activity could not be saved')}
  finally{writing=false;if(queued){queued=false;void persist(true)}}
 }
 const receive=raw=>{
  if(closed||raw.length>512)return;
  let data;try{data=JSON.parse(raw.toString())}catch{return}if(data.type!=='presence'||typeof data.visible!=='boolean')return;
  const now=Date.now();if(data.visible&&now-p.lastSignalAt<1000&&lastVisible)return;
  lastVisible=p.visible;p.visible=data.visible;p.lastSignalAt=now;p.page=data.visible&&pages.has(data.page)?data.page:null;
  if(data.visible)p.lastActiveAt=now;
  void persist(!data.visible||lastVisible!==data.visible);lastVisible=data.visible;
 };
 socket.on('message',receive);
 socket.once('close',()=>{closed=true;p.visible=false;p.lastSignalAt=Date.now();void persist(true);socket.off('message',receive)});
 queueIpLocation(app,request.ip);
 if(socket.readyState===1)socket.send(JSON.stringify({type:'presence_ready'}));
}
export async function playerPresence(app,userId,{sensitive=false,now=Date.now()}={}){
 const connected=[...(app.wsConnections?.get(String(userId))||[])],byDevice=new Map(),current=[...new Set(connected.map(s=>Number(s.playerPresence?.deviceId)).filter(Number.isSafeInteger))].slice(0,10);
 const priority=current.length?'(d.id IN ('+current.map(()=>'?').join(',')+')) DESC,':'';
 const[rows]=await app.mysql.query(`SELECT d.id,d.os,d.browser,d.kind,p.last_active_at,p.last_signal_at,p.page,d.last_ip AS ip,
  l.state,l.city,l.country,l.country_code,l.checked_at
  FROM player_devices d LEFT JOIN player_device_presence p ON p.device_id=d.id
  LEFT JOIN player_ip_locations l ON l.ip=d.last_ip
  WHERE d.user_id=? ORDER BY ${priority}p.last_active_at DESC,d.last_seen_at DESC,d.id DESC LIMIT 10`,[userId,...current]);
 for(const socket of connected){
  const p=socket.playerPresence;if(!p?.deviceId)continue;
  const old=byDevice.get(Number(p.deviceId)),active=livePresence(socket,now),stale=p.visible&&p.lastSignalAt>0&&now-p.lastSignalAt>PRESENCE_FRESHNESS;
  byDevice.set(Number(p.deviceId),{active:!!(old?.active||active),stale:!!(old?.stale||stale),signal:Math.max(old?.signal||0,p.lastSignalAt),last:Math.max(old?.last||0,p.lastActiveAt||0),page:active?p.page:old?.page||null});
 }
 let last=null,anyActive=false,anyStale=false;
 const devices=rows.map(r=>{const p=byDevice.get(Number(r.id)),stored=r.last_active_at?new Date(r.last_active_at).getTime():null,at=Math.max(stored||0,p?.last||0)||null,active=p?.active===true;
  if(at&&(!last||at>last))last=at;if(active)anyActive=true;else if(p?.stale)anyStale=true;
  return {id:r.id,os:r.os,browser:r.browser,kind:r.kind,active,last_active_at:at?new Date(at).toISOString():null,page:active?p.page:null,location:locationView(r),...(sensitive?{ip:r.ip||null}:{})};
 });
 return {state:anyActive?'active':anyStale?'stale':last?'inactive':'unknown',last_active_at:last?new Date(last).toISOString():null,devices,as_of:new Date(now).toISOString(),freshness_seconds:PRESENCE_FRESHNESS/1000};
}
