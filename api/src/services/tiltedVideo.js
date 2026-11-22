import {assertSupportedRuntime} from './runtime.js';
import {mkdir,writeFile,rename,unlink,stat} from 'node:fs/promises';
import {createReadStream} from 'node:fs';
import {createHash,randomUUID} from 'node:crypto';
import {resolve} from 'node:path';
export const MAX_REPLAY_BYTES=20*1024*1024;
export const MAX_REPLAY_SECONDS=300;
export const REPLAY_START_BUFFER_MS=3000;
export function replayError(message,statusCode=409){return Object.assign(new Error(message),{statusCode});}
export function assertTestingReplay(){assertSupportedRuntime();}
export async function ensureTiltedVideoSchema(db){
 await db.query(`CREATE TABLE IF NOT EXISTS tilted_video_evidence(
 drawing_id BIGINT UNSIGNED PRIMARY KEY,status VARCHAR(16) NOT NULL DEFAULT 'waiting',
 file_name VARCHAR(80) NULL,duration_ms INT UNSIGNED NULL,actor VARCHAR(100) NULL,
 published_at DATETIME(3) NULL,show_until_at DATETIME(3) NULL,
 created_at DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3)
 ) ENGINE=InnoDB`);
}
function boxes(buffer,start,end){
 const result=[];let offset=start;
 while(offset+8<=end){
  if(result.length>=4096)throw replayError('ဗီဒီယိုဖိုင် ဖွဲ့စည်းပုံ မမှန်ပါ။ Telegram မှ ဗီဒီယိုအဖြစ် ပြန်ပို့ပေးပါ။',400);
  let size=buffer.readUInt32BE(offset),header=8;
  if(size===1){if(offset+16>end)break;const wide=buffer.readBigUInt64BE(offset+8);if(wide>BigInt(Number.MAX_SAFE_INTEGER))break;size=Number(wide);header=16;}
  if(size===0)size=end-offset;
  if(size<header||offset+size>end)break;
  result.push({type:buffer.toString('ascii',offset+4,offset+8),data:offset+header,end:offset+size});offset+=size;
 }
 return result;
}
export function mp4DurationMs(buffer){
 if(!Buffer.isBuffer(buffer)||buffer.length<32||buffer.length>MAX_REPLAY_BYTES)throw replayError('MP4 ဗီဒီယိုဖိုင်ကို 20 MB အတွင်း ပို့ပေးပါ။',400);
 const top=boxes(buffer,0,buffer.length),ftyp=top.find(b=>b.type==='ftyp'),moov=top.find(b=>b.type==='moov');
 if(!ftyp||!moov||!top.some(b=>b.type==='mdat'))throw replayError('ဗီဒီယိုကို Telegram မှ MP4 ဗီဒီယိုအဖြစ် ပြန်ပို့ပေးပါ။',400);
 const mvhd=boxes(buffer,moov.data,moov.end).find(b=>b.type==='mvhd');
 if(!mvhd)throw replayError('ဗီဒီယိုအရှည်ကို ဖတ်မရပါ။ MP4 ဗီဒီယိုအဖြစ် ပြန်ပို့ပေးပါ။',400);
 let playable=false;
 for(const trak of boxes(buffer,moov.data,moov.end).filter(b=>b.type==='trak')){
  const mdia=boxes(buffer,trak.data,trak.end).find(b=>b.type==='mdia');if(!mdia)continue;
  const children=boxes(buffer,mdia.data,mdia.end),handler=children.find(b=>b.type==='hdlr'),minf=children.find(b=>b.type==='minf');
  if(!handler||handler.end-handler.data<12||buffer.toString('ascii',handler.data+8,handler.data+12)!=='vide'||!minf)continue;
  const stbl=boxes(buffer,minf.data,minf.end).find(b=>b.type==='stbl');if(!stbl)continue;
  const stsd=boxes(buffer,stbl.data,stbl.end).find(b=>b.type==='stsd');if(!stsd||stsd.end-stsd.data<8)continue;
  for(const sample of boxes(buffer,stsd.data+8,stsd.end)){
   if(!['avc1','avc3'].includes(sample.type)||sample.end-sample.data<78)continue;
   const avcc=boxes(buffer,sample.data+78,sample.end).find(b=>b.type==='avcC');
   if(avcc&&avcc.end-avcc.data>=4&&[66,77,100].includes(buffer[avcc.data+1]))playable=true;
  }
 }
 if(!playable)throw replayError('MP4 / H.264 ဗီဒီယိုအဖြစ် Telegram ကနေ ပြန်ပို့ပေးပါ။ ဒီဖိုင်ကို browser မှာ ဖွင့်မရနိုင်ပါ။',400);
 const version=buffer[mvhd.data],min=version===1?32:version===0?20:Infinity;
 if(mvhd.end-mvhd.data<min)throw replayError('ဗီဒီယိုဖိုင် မပြည့်စုံပါ။ ပြန်ပို့ပေးပါ။',400);
 const scale=buffer.readUInt32BE(mvhd.data+(version===1?20:12));
 const ticks=version===1?Number(buffer.readBigUInt64BE(mvhd.data+24)):buffer.readUInt32BE(mvhd.data+16);
 const ms=Math.ceil(ticks/scale*1000);
 if(!scale||!Number.isSafeInteger(ms)||ms<1||ms>MAX_REPLAY_SECONDS*1000)throw replayError('ဗီဒီယိုအရှည်ကို 5 မိနစ်အတွင်း ပို့ပေးပါ။',400);
 return ms;
}
export function replayDirectory(){return resolve(process.env.TEST_MEDIA_DIR||resolve(process.env.TEST_DATA_ROOT||process.cwd(),'.testing-media','replays'));}
export function evidenceView(row){
 return row?{status:row.status,url:row.file_name?`/api/drawing/replay-media/${row.file_name}`:null,duration_ms:row.duration_ms||null,published_at:row.published_at?new Date(row.published_at).toISOString():null,show_until_at:row.show_until_at?new Date(row.show_until_at).toISOString():null}:null;
}
export async function publishTiltedVideo(app,{drawingId,buffer,actor,now=new Date()}){
 assertTestingReplay();drawingId=Number(drawingId);
 if(!Number.isSafeInteger(drawingId)||drawingId<1||!/^(?:live-staff:)?[1-9]\d{0,19}$/.test(String(actor||'')))throw replayError('ပွဲစဉ်နံပါတ်နှင့် ဆောင်ရွက်သူ မမှန်ပါ။',400);
 const duration=mp4DurationMs(buffer),fileName=createHash('sha256').update(buffer).digest('hex')+'.mp4',dir=replayDirectory();
 await mkdir(dir,{recursive:true,mode:0o700});
 const temporary=resolve(dir,randomUUID()+'.tmp');
 const conn=await app.mysql.getConnection();let result;
 try{
  await writeFile(temporary,buffer,{mode:0o600});
  await conn.beginTransaction();await conn.query('SELECT id FROM game_control WHERE id=1 FOR UPDATE');
  const[[latest]]=await conn.query('SELECT id,cancel_reason FROM drawing ORDER BY id DESC LIMIT 1 FOR UPDATE');
  const[[pending]]=await conn.query('SELECT reason FROM pending_round_results WHERE drawing_id=? FOR UPDATE',[drawingId]);
  const[[row]]=await conn.query('SELECT * FROM tilted_video_evidence WHERE drawing_id=? FOR UPDATE',[drawingId]);
  if(!latest||latest.id!==drawingId||(latest.cancel_reason!=='an_sao'&&pending?.reason!=='an_sao')||!row)throw replayError('ဒီဗီဒီယိုကို လက်ရှိ အံစောင်းပွဲအတွက်သာ တင်နိုင်ပါတယ်။');
  if(row.file_name===fileName){await conn.rollback();return{ok:true,drawing_id:drawingId,evidence:evidenceView(row),duplicate:true};}
  if(row.status!=='waiting')throw replayError('ဒီပွဲအတွက် ဗီဒီယိုတင်ပြီးသားပါ။ ရှိပြီးသားဗီဒီယိုကို ပြန်ကြည့်ပေးပါ။');
  await rename(temporary,resolve(dir,fileName));
  const queued=pending?.reason==='an_sao';
  const until=queued?null:new Date(now.getTime()+duration+REPLAY_START_BUFFER_MS);
  await conn.query("UPDATE tilted_video_evidence SET status=?,file_name=?,duration_ms=?,actor=?,published_at=?,show_until_at=? WHERE drawing_id=?",[queued?'queued':'showing',fileName,duration,String(actor),queued?null:now,until,drawingId]);
  if(!queued)await conn.query('UPDATE drawing SET web_link=? WHERE id=?',[`/api/drawing/replay-media/${fileName}`,drawingId]);
  await conn.query("INSERT INTO admin_audit_log(admin_id,action,target_type,target_id,detail) VALUES(NULL,'test_tilted_video','drawing',?,?)",[String(drawingId),JSON.stringify({actor:String(actor),duration_ms:duration,file_name:fileName})]);
  const[[saved]]=await conn.query('SELECT * FROM tilted_video_evidence WHERE drawing_id=?',[drawingId]);result={ok:true,drawing_id:drawingId,evidence:evidenceView(saved)};
  await conn.commit();
 }catch(error){await conn.rollback();throw error}finally{conn.release();await unlink(temporary).catch(()=>{});}
 return result;
}
export async function serveTiltedVideo(request,reply){
 assertTestingReplay();const name=request.params.file;
 if(!/^[a-f0-9]{64}\.mp4$/.test(name))return reply.code(404).send({detail:'ဗီဒီယို မရှိပါ။'});
 const[[row]]=await request.server.mysql.query("SELECT file_name FROM tilted_video_evidence WHERE file_name=? AND status IN ('showing','complete') LIMIT 1",[name]);
 if(!row)return reply.code(404).send({detail:'ဗီဒီယို မရှိပါ။'});
 const path=resolve(replayDirectory(),name);let size;try{size=(await stat(path)).size}catch{return reply.code(404).send({detail:'ဗီဒီယို မရှိပါ။'})}
 let start=0,end=size-1;const range=request.headers.range;
 if(range){const m=/^bytes=(\d*)-(\d*)$/.exec(range);if(!m||(!m[1]&&!m[2]))return reply.header('Content-Range',`bytes */${size}`).code(416).send();
  if(!m[1])start=Math.max(0,size-Number(m[2]));else{start=Number(m[1]);if(m[2])end=Math.min(end,Number(m[2]));}
  if(!Number.isSafeInteger(start)||!Number.isSafeInteger(end)||start<0||start>end||start>=size)return reply.header('Content-Range',`bytes */${size}`).code(416).send();
  reply.code(206).header('Content-Range',`bytes ${start}-${end}/${size}`);
 }
 return reply.header('Accept-Ranges','bytes').header('Content-Length',end-start+1).header('X-Content-Type-Options','nosniff').type('video/mp4').send(createReadStream(path,{start,end}));
}
