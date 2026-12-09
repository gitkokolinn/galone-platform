import {checkPDF,checkZIP} from './supportDocuments.js';
import {imageSize} from 'image-size';
import {randomUUID,createHash} from 'node:crypto';
import {mkdir,writeFile,unlink,stat,copyFile,chmod} from 'node:fs/promises';
import {createReadStream,constants} from 'node:fs';
import {resolve,extname} from 'node:path';
const fail=(message,statusCode=400)=>{throw Object.assign(Error(message),{statusCode})};
export const CHAT_FILE_LIMIT=10*1024*1024;
export const CHAT_FILE_ACCEPT='.jpg,.jpeg,.png,.gif,.webp,.pdf,.txt,.csv,.docx,.xlsx,.zip';
export async function ensureSupportFileSchema(db){await db.query(`CREATE TABLE IF NOT EXISTS support_attachments(
 id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,message_id BIGINT UNSIGNED NOT NULL UNIQUE,
 conversation_id BIGINT UNSIGNED NOT NULL,storage_key CHAR(36) NOT NULL UNIQUE,
 original_name VARCHAR(255) NOT NULL,mime_type VARCHAR(120) NOT NULL,size_bytes INT UNSIGNED NOT NULL,
 sha256 CHAR(64) NOT NULL,created_at DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),INDEX(conversation_id,id)
) ENGINE=InnoDB`)}
export function supportFileRoot(){if(process.env.GALONE_APP_MODE==='production'&&!process.env.TEST_DATA_ROOT)fail('ဖိုင်သိမ်းဆည်းရာ လောလောဆယ် မရရှိသေးပါ။',503);return resolve(process.env.TEST_DATA_ROOT||'/tmp/galone-local-chat','.support-files')}
export function checkedChatFile(filename,buffer){
 const cleaned=String(filename||'').replaceAll('\\','/').split('/').at(-1).replace(/[\u0000-\u001f\u007f]/g,'').trim();
 const extension=extname(cleaned),stem=extension?cleaned.slice(0,-extension.length):cleaned;
 const name=[...cleaned].length>180?[...stem].slice(0,Math.max(0,180-[...extension].length)).join('')+extension:cleaned;
 if(!name||!buffer.length)fail('အလွတ်ဖိုင်ကို ပို့၍မရပါ။');if(buffer.length>CHAT_FILE_LIMIT)fail('ဖိုင်တစ်ခုလျှင် 10 MB အောက်သာ ပို့နိုင်ပါသည်။',413);
 const ext=extname(name).toLowerCase(),starts=bytes=>buffer.subarray(0,bytes.length).equals(Buffer.from(bytes));let mime;
 if(['.jpg','.jpeg'].includes(ext)&&starts([255,216,255]))mime='image/jpeg';
 else if(ext==='.png'&&starts([137,80,78,71,13,10,26,10]))mime='image/png';
 else if(ext==='.gif'&&/^GIF8[79]a/.test(buffer.subarray(0,6).toString('ascii')))mime='image/gif';
 else if(ext==='.webp'&&buffer.subarray(0,4).toString()==='RIFF'&&buffer.subarray(8,12).toString()==='WEBP')mime='image/webp';
 else if(ext==='.pdf'){checkPDF(buffer);mime='application/pdf'}
 else if(['.zip','.docx','.xlsx'].includes(ext)){checkZIP(buffer,ext);mime=ext==='.docx'?'application/vnd.openxmlformats-officedocument.wordprocessingml.document':ext==='.xlsx'?'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet':'application/zip'}
 else if(['.txt','.csv'].includes(ext)){try{const text=new TextDecoder('utf-8',{fatal:true}).decode(buffer);if(/[\u0000-\u0008\u000b\u000c\u000e-\u001f]/.test(text))throw Error();mime=ext==='.csv'?'text/csv':'text/plain'}catch{fail('စာသားဖိုင်ကို UTF-8 ပုံစံဖြင့်သာ ပို့နိုင်ပါသည်။')}}
 if(!mime)fail('ဤဖိုင်အမျိုးအစားကို မပို့နိုင်ပါ။ ပုံ၊ PDF၊ စာသား၊ CSV၊ DOCX၊ XLSX သို့မဟုတ် ZIP ဖိုင်ကို ရွေးပါ။',415);
 if(mime.startsWith('image/')){let size;try{size=imageSize(buffer)}catch{fail('ပုံဖိုင် ပျက်နေပါသည်။ အခြားပုံကို ရွေးပေးပါ။',415)}if(!size.width||!size.height||size.width*size.height>25000000)fail('ပုံအရွယ်အစား ကြီးနေပါသည်။ အရွယ်လျှော့ပြီး ပြန်ပို့ပေးပါ။',413)}
 return{original_name:name,mime_type:mime,size_bytes:buffer.length,sha256:createHash('sha256').update(buffer).digest('hex')};
}
export async function receiveChatFile(req,expectedUserId,{fieldSize=10000}={}){
 if(!req.isMultipart())fail('ဖိုင်ရွေးပြီး ပြန်ပို့ပေးပါ။',415);
 let buffer,filename;const body={text:'',client_id:''},seen=new Set();
 try{for await(const part of req.parts({limits:{files:1,fields:5,parts:6,fileSize:CHAT_FILE_LIMIT,fieldSize}})){
  if(part.type==='file'){if(part.fieldname!=='file'||buffer)fail('တစ်ကြိမ်လျှင် ဖိုင်တစ်ခုသာ ပို့နိုင်ပါသည်။');filename=part.filename;buffer=await part.toBuffer();if(part.file.truncated)fail('ဖိုင်တစ်ခုလျှင် 10 MB အောက်သာ ပို့နိုင်ပါသည်။',413)}
  else{if(!['text','client_id','owner_id','reply_to_id','album_id'].includes(part.fieldname)||seen.has(part.fieldname))fail('ဖိုင်ပို့အချက်အလက် မမှန်ပါ။');seen.add(part.fieldname);body[part.fieldname]=String(part.value)}
 }}catch(error){if(['FST_REQ_FILE_TOO_LARGE','FST_FILES_LIMIT','FST_FIELDS_LIMIT','FST_PARTS_LIMIT'].includes(error.code))fail('တစ်ကြိမ်လျှင် 10 MB အောက် ဖိုင်တစ်ခုသာ ပို့နိုင်ပါသည်။',413);throw error}
 if(expectedUserId&&body.owner_id!==undefined&&String(body.owner_id)!==String(expectedUserId))fail('အကောင့်ပြောင်းထားပါသည်။ စာမျက်နှာအသစ်မှ ပြန်ပို့ပေးပါ။',403);
 if(!buffer)fail('ပို့လိုသောဖိုင်ကို ရွေးပေးပါ။');const attachment={...checkedChatFile(filename,buffer),storage_key:randomUUID()};
 await mkdir(supportFileRoot(),{recursive:true,mode:0o700});await persistChatFile(supportFileRoot(),attachment.storage_key,buffer);return{body,attachment};
}
export const attachmentView=row=>({id:Number(row.id),name:row.original_name,mime:row.mime_type,bytes:Number(row.size_bytes)});
export async function decorateChatFiles(db,messages){if(!messages.length)return messages;const [rows]=await db.query('SELECT id,message_id,original_name,mime_type,size_bytes FROM support_attachments WHERE message_id IN (?)',[messages.map(m=>m.id)]),files=new Map(rows.map(r=>[Number(r.message_id),attachmentView(r)]));return messages.map(m=>({...m,attachment:files.get(Number(m.id))||null}))}
export async function discardUnreferencedFile(db,attachment){if(!attachment)return;try{const [[used]]=await db.query('SELECT id FROM support_attachments WHERE storage_key=?',[attachment.storage_key]);if(!used){const[[saved]]=await db.query('SELECT saved_id FROM support_saved_attachments WHERE storage_key=?',[attachment.storage_key]);if(!saved){const[[expense]]=await db.query('SELECT expense_id FROM owner_finance_documents WHERE storage_key=?',[attachment.storage_key]);if(!expense)await unlink(resolve(supportFileRoot(),attachment.storage_key)).catch(()=>{})}}}catch{/* Keep the file when commit outcome is uncertain; never remove a possibly committed attachment. */}}
export async function cloneChatAttachment(file){
 if(!/^[a-f0-9-]{36}$/.test(file.storage_key))fail('ဖိုင် မတွေ့ပါ။',404);const storage_key=randomUUID(),root=supportFileRoot();
 try{await copyFile(resolve(root,file.storage_key),resolve(root,storage_key),constants.COPYFILE_EXCL);await chmod(resolve(root,storage_key),0o600)}catch{await unlink(resolve(root,storage_key)).catch(()=>{});fail('ဖိုင်ကို ရွေးပို့မရသေးပါ။ ပြန်ကြိုးစားပေးပါ။',503)}
 return{...file,storage_key};
}
export async function downloadChatFile(app,req,reply,{userId,guestId}={}){
 const id=Number(req.params.id);if(!Number.isSafeInteger(id)||id<1)fail('ဖိုင် ရှာမတွေ့ပါ။',404);
 const [[file]]=await app.mysql.query(`SELECT a.* FROM support_attachments a JOIN support_conversations c ON c.id=a.conversation_id JOIN support_messages m ON m.id=a.message_id WHERE m.deleted_at IS NULL AND a.id=?${userId?' AND c.user_id=?':guestId?' AND c.guest_id=?':''}`,[id,...(userId?[userId]:guestId?[guestId]:[])]);
 return sendChatFile(file,reply);
}
export async function sendChatFile(file,reply){
 if(!file||!/^[a-f0-9-]{36}$/.test(file.storage_key))fail('ဖိုင် ရှာမတွေ့ပါ။',404);
 const path=resolve(supportFileRoot(),file.storage_key);try{await stat(path)}catch{fail('ဖိုင်ကို လောလောဆယ် ဖတ်၍မရပါ။',404)}
 reply.header('Cache-Control','private, no-store').header('X-Content-Type-Options','nosniff').header('Content-Security-Policy',"sandbox; default-src 'none'").header('Content-Disposition',`attachment; filename="attachment${extname(file.original_name).replace(/[^.a-z0-9]/gi,'')}"; filename*=UTF-8''${encodeURIComponent(file.original_name)}`).type(file.mime_type);return reply.send(createReadStream(path));
}

export async function persistChatFile(root,key,buffer,{write=writeFile}={}){
 const path=resolve(root,key);try{await write(path,buffer,{flag:'wx',mode:0o600})}
 catch(error){if(error.code!=='EEXIST')await unlink(path).catch(()=>{});throw error}
}
