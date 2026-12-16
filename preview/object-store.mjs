import {createHash,createHmac} from 'node:crypto';
import {createReadStream} from 'node:fs';
import {stat} from 'node:fs/promises';
const sha=value=>createHash('sha256').update(value).digest('hex'),mac=(key,value)=>createHmac('sha256',key).update(value).digest();
const encode=value=>encodeURIComponent(value).replace(/[!'()*]/g,c=>'%'+c.charCodeAt(0).toString(16).toUpperCase());
export function objectUrl(config,name){
 const url=new URL(config.endpoint);if(url.protocol!=='https:'||url.username||url.password)throw Error('Object storage requires a private HTTPS configuration');
 url.pathname=(config.urlStyle==='path'?'/'+encode(config.bucket):'')+'/'+name.split('/').map(encode).join('/');if(config.urlStyle!=='path')url.hostname=config.bucket+'.'+url.hostname;return url;
}
// command added
export function signObjectRequest(config,{method='GET',name,hash=sha(''),now=new Date()}){
 const url=objectUrl(config,name),date=now.toISOString().replace(/[:-]|\.\d{3}/g,''),day=date.slice(0,8),scope=day+'/'+config.region+'/s3/aws4_request';
 const values={'host':url.host,'x-amz-content-sha256':hash,'x-amz-date':date},names=Object.keys(values).sort(),headers=names.map(k=>k+':'+values[k]+'\n').join('');
 const query=[...url.searchParams].sort(([a],[b])=>a.localeCompare(b)).map(([k,v])=>encode(k)+'='+encode(v)).join('&');
 const canonical=[method,url.pathname,query,headers,names.join(';'),hash].join('\n'),toSign=['AWS4-HMAC-SHA256',date,scope,sha(canonical)].join('\n');
 const key=mac(mac(mac(mac('AWS4'+config.secretAccessKey,day),config.region),'s3'),'aws4_request'),signature=mac(key,toSign).toString('hex');
 return{url,headers:{...values,Authorization:'AWS4-HMAC-SHA256 Credential='+config.accessKeyId+'/'+scope+', SignedHeaders='+names.join(';')+', Signature='+signature}};
}
export async function putObject(config,name,file,transport=fetch){
 const hash=createHash('sha256');for await(const chunk of createReadStream(file))hash.update(chunk);const info=await stat(file),request=signObjectRequest(config,{method:'PUT',name,hash:hash.digest('hex')});
 const response=await transport(request.url,{method:'PUT',headers:{...request.headers,'content-type':'application/octet-stream','content-length':String(info.size)},body:createReadStream(file),duplex:'half',signal:AbortSignal.timeout(300000)});
 if(!response.ok)throw Error('Encrypted object upload failed: HTTP '+response.status);return{key:name,bytes:info.size};
}
export async function getObject(config,name,transport=fetch){const request=signObjectRequest(config,{name});const response=await transport(request.url,{headers:request.headers,signal:AbortSignal.timeout(300000)});if(!response.ok)throw Error('Encrypted object download failed: HTTP '+response.status);return response;}
export function offsiteConfig(env=process.env){
 const config={accessKeyId:env.OFFSITE_S3_ACCESS_KEY_ID,secretAccessKey:env.OFFSITE_S3_SECRET_ACCESS_KEY,endpoint:env.OFFSITE_S3_ENDPOINT,bucket:env.OFFSITE_S3_BUCKET,region:env.OFFSITE_S3_REGION||'auto',urlStyle:env.OFFSITE_S3_URL_STYLE||'virtual-host'};
 return Object.values(config).every(Boolean)?config:null;
}
