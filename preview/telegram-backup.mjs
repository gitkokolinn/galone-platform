import {mkdir,readFile,writeFile,rename,stat,rm,readdir} from 'node:fs/promises'
import {resolve,basename,dirname} from 'node:path'
import {spawn} from 'node:child_process'
import {backupDatabase} from './backups.mjs'
import {sendActivityDocument} from '../api/src/services/activityFeed.js'
import {formatMmt,mmtDateStr,toMmt} from '../api/src/lib/time.js'

// Daily recovery copy: a compressed SQL dump posted to the private Telegram
// group at 17:25 Myanmar time. The activity bot token lives in activityFeed.js.
export const BACKUP_CHAT_ID='-1005991244930'
const RUN_MINUTE=17*60+25
const MAX_DOCUMENT_BYTES=45*1024*1024
const MARKER='.daily-telegram-backup.json'

export function backupDue(now,marker){
  const mmt=toMmt(now),minutes=mmt.getUTCHours()*60+mmt.getUTCMinutes()
  return minutes>=RUN_MINUTE&&marker?.date!==mmtDateStr(now)
}

function markerPath(root){return resolve(root,MARKER)}
export async function readBackupMarker(root){
  try{return JSON.parse(await readFile(markerPath(root),'utf8'))}
  catch(error){if(error.code==='ENOENT')return null;throw error}
}
async function writeMarker(root,value){
  await mkdir(root,{recursive:true,mode:0o700})
  const target=markerPath(root)
  await writeFile(target+'.part',JSON.stringify(value),{mode:0o600})
  await rename(target+'.part',target)
}

function captionFor({time,size,part,total,filename}){
  const lines=[
    part?`🗄️ <b>Daily Database Backup — Part ${part}/${total}</b>`:'🗄️ <b>Daily Database Backup</b>',
    `📅 <b>${time}</b> (MMT)`,
    `📄 <code>${filename}</code>`,
    `📦 <b>${(size/1024/1024).toFixed(2)} MB</b>`,
    part?'🧩 Concatenate all parts first: <code>cat *.part-* &gt; backup.sql.gz</code>':'♻️ Restore: <code>gunzip file.sql.gz</code> then import into MySQL 8.4.',
    '🔐 Keep this file private.'
  ]
  return lines.join('\n')
}

async function sendWithRetry(file,caption,filename){
  let last
  for(let attempt=0;attempt<3;attempt++){
    last=await sendActivityDocument({chatId:BACKUP_CHAT_ID,filePath:file,filename,caption})
    if(last.ok)return last
    if(attempt<2)await new Promise(resolve=>setTimeout(resolve,last.retryAfter?last.retryAfter*1000:(attempt+1)*5000))
  }
  throw Error(last?.error||'Telegram document send failed')
}

async function splitFile(file){
  const directory=dirname(file),prefix=file+'.part-'
  await new Promise((resolve,reject)=>{
    const child=spawn('split',['-b',String(MAX_DOCUMENT_BYTES),'-d','-a','3',file,prefix],{stdio:'ignore'})
    child.once('error',reject)
    child.once('exit',code=>code===0?resolve():reject(Error('Database backup split failed')))
  })
  const files=(await readdir(directory)).filter(name=>name.startsWith(basename(file)+'.part-')).sort()
  if(!files.length)throw Error('Database backup split produced no files')
  return files.map(name=>resolve(directory,name))
}

export async function runDailyBackup({root,now=new Date(),dump=backupDatabase,send=sendWithRetry}={}){
  if(!root)throw Error('Backup root is missing')
  const directory=resolve(root,'backups','telegram')
  const file=await dump({directory,password:process.env.DB_PASSWORD,port:Number(process.env.DB_PORT||3306),keep:3,now})
  let sent=false,parts=[file]
  try{
    const info=await stat(file)
    if(info.size>MAX_DOCUMENT_BYTES)parts=await splitFile(file)
    const total=parts.length,time=formatMmt(now)
    for(let index=0;index<total;index++){
      const part=parts[index],partInfo=await stat(part)
      await send(part,captionFor({time,size:partInfo.size,part:total>1?index+1:null,total,filename:basename(part)}),basename(part))
    }
    sent=true
    return {file,bytes:info.size,parts:total}
  }finally{
    if(sent)for(const part of parts)await rm(part,{force:true})
    else{for(const part of parts)if(part!==file)await rm(part,{force:true});console.error('DAILY_TELEGRAM_BACKUP_KEPT:',file)}
  }
}

export function startDailyTelegramBackup({root=process.env.TEST_DATA_ROOT||'/app',intervalMs=60000,now=()=>new Date(),run=runDailyBackup}={}){
  if(process.env.GALONE_TESTING==='true'){
    console.log('DAILY_TELEGRAM_BACKUP_SKIPPED: local testing')
    return null
  }
  let running=false
  const tick=async()=>{
    if(running)return
    const current=now()
    let marker
    try{marker=await readBackupMarker(root)}
    catch(error){console.error('DAILY_TELEGRAM_BACKUP_MARKER_FAILED:',error.message);return}
    if(!backupDue(current,marker))return
    running=true
    try{
      const result=await run({root,now:current})
      await writeMarker(root,{date:mmtDateStr(current),at:new Date().toISOString(),ok:true,bytes:result.bytes,parts:result.parts})
      console.log(`DAILY_TELEGRAM_BACKUP_OK: ${result.parts} part(s), ${result.bytes} bytes`)
    }catch(error){
      console.error('DAILY_TELEGRAM_BACKUP_FAILED:',error.message)
      await writeMarker(root,{date:mmtDateStr(current),at:new Date().toISOString(),ok:false,error:String(error.message).slice(0,300)}).catch(()=>{})
    }finally{running=false}
  }
  const timer=setInterval(()=>{void tick()},intervalMs)
  timer.unref?.()
  void tick()
  return timer
}
