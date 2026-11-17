import {createCipheriv,createDecipheriv,hkdfSync,randomBytes} from 'node:crypto';
import {readFile,writeFile,rename} from 'node:fs/promises';
import {resolve} from 'node:path';
import {pathToFileURL} from 'node:url';
const allowed=new Set(['OFFSITE_S3_ACCESS_KEY_ID','OFFSITE_S3_SECRET_ACCESS_KEY','OFFSITE_S3_ENDPOINT','OFFSITE_S3_BUCKET','OFFSITE_S3_REGION','OFFSITE_S3_URL_STYLE','OFFSITE_BACKUP_KEY','OFFSITE_BACKUP_PREFIX','BOT_TOKEN','GALONE_TELEGRAM_BOT_TOKEN','GALONE_TELEGRAM_BOT_USERNAME','TG_CONTROL_GROUP_ID','TG_DEPOSIT_GROUP_ID','TG_WITHDRAW_GROUP_ID','TG_ADMIN_GROUP_ID','TG_REPORT_GROUP_ID','TG_SYSTEM_GROUP_ID','TG_USER_CONTROL_GROUP_ID','TG_NEW_USER_CHAT_ID','TG_RECHARGE_CHAT_ID','TG_WITHDRAW_CHAT_ID','TG_RISK_CHAT_ID','TG_FEED_CHAT_ID','TG_ADMIN_CHAT_ID','TG_STAFF_ROUND_CHAT_ID','VAPID_PUBLIC_KEY','VAPID_PRIVATE_KEY','VAPID_SUBJECT','INTERNAL_API_SECRET']);
const key=(secret,salt)=>{if(typeof secret!=='string'||secret.length<32)throw Error('Bootstrap signing credential unavailable');return hkdfSync('sha256',secret,salt,'galone-private-runtime-bootstrap-v1',32)};
export function sealSettings(settings,secret){
 for(const [name,value]of Object.entries(settings))if(!allowed.has(name)||typeof value!=='string'||value.includes('\0'))throw Error('Invalid runtime setting');
 const salt=randomBytes(32),iv=randomBytes(12),cipher=createCipheriv('aes-256-gcm',key(secret,salt),iv),body=Buffer.concat([cipher.update(JSON.stringify({version:1,settings})),cipher.final()]);
 return{version:1,salt:salt.toString('base64'),iv:iv.toString('base64'),tag:cipher.getAuthTag().toString('base64'),body:body.toString('base64')};
}
export function openSettings(sealed,secret){
 if(sealed.version!==1)throw Error('Unknown runtime bootstrap format');
 const cipher=createDecipheriv('aes-256-gcm',key(secret,Buffer.from(sealed.salt,'base64')),Buffer.from(sealed.iv,'base64'));cipher.setAuthTag(Buffer.from(sealed.tag,'base64'));
 const value=JSON.parse(Buffer.concat([cipher.update(Buffer.from(sealed.body,'base64')),cipher.final()]));
 if(value.version!==1)throw Error('Unknown runtime settings version');
 for(const[name,item]of Object.entries(value.settings))if(!allowed.has(name)||typeof item!=='string'||item.includes('\0'))throw Error('Invalid runtime setting');
 return value.settings;
}
if(process.argv[1]&&import.meta.url===pathToFileURL(resolve(process.argv[1])).href){
 const file=new URL('./runtime-bootstrap.sealed.json',import.meta.url);let sealed;
 try{sealed=JSON.parse(await readFile(file,'utf8'))}catch(error){if(error.code==='ENOENT')process.exit(0);throw error}
 if(process.env.GALONE_SKIP_PRIVATE_BOOTSTRAP==='true'&&process.env.GALONE_TESTING==='true')process.exit(0);
 const settings=openSettings(sealed,process.env.STAFF_API_KEY),root=process.env.TEST_DATA_ROOT||'/app',filePath=resolve(root,'.application-runtime.env');
 let production=false;try{production=JSON.parse(await readFile(resolve(root,'.production-state.json'),'utf8')).enabled===true}catch(error){if(error.code!=='ENOENT')throw error}
 await writeFile(resolve(root,'.application-settings.json.part'),JSON.stringify(settings),{mode:0o600});await rename(resolve(root,'.application-settings.json.part'),resolve(root,'.application-settings.json'));
 const exported=Object.fromEntries(Object.entries(settings).filter(([name])=>production||name.startsWith('OFFSITE_')));
 const quote=value=>"'"+value.replaceAll("'","'\\''")+"'";
 await writeFile(filePath+'.part',Object.entries(exported).map(([name,value])=>'export '+name+'='+quote(value)).join('\n')+'\n',{mode:0o600});await rename(filePath+'.part',filePath);
 console.log('Private runtime settings loaded.');
}
