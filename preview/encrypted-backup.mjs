import {createCipheriv,createDecipheriv,createHash,randomBytes,hkdfSync,randomUUID} from 'node:crypto';
import {createReadStream,createWriteStream} from 'node:fs';
import {open,stat,unlink,link} from 'node:fs/promises';
import {pipeline} from 'node:stream/promises';
const magic=Buffer.from('GALONEB1'),key=(master,salt)=>{const k=Buffer.from(master||'','base64');if(k.length!==32)throw Error('A 32-byte private backup recovery key is required');return hkdfSync('sha256',k,salt,'galone-offsite-backup-v1',32)};
export async function encryptBackup(input,output,master){
 const salt=randomBytes(32),iv=randomBytes(12),header=Buffer.concat([magic,salt,iv]),cipher=createCipheriv('aes-256-gcm',key(master,salt),iv);cipher.setAAD(header);
 const handle=await open(output,'wx',0o600);await handle.write(header);await handle.close();
 try{await pipeline(createReadStream(input),cipher,createWriteStream(output,{flags:'a',mode:0o600}));const f=await open(output,'a');await f.write(cipher.getAuthTag());await f.close();}catch(error){await unlink(output).catch(()=>{});throw error}
 const digest=createHash('sha256');for await(const chunk of createReadStream(output))digest.update(chunk);return{bytes:(await stat(output)).size,sha256:digest.digest('hex')};
}
export async function decryptBackup(input,output,master){
 const size=(await stat(input)).size;if(size<68)throw Error('Incomplete encrypted backup');const f=await open(input,'r'),header=Buffer.alloc(52),tag=Buffer.alloc(16);try{await f.read(header,0,52,0);await f.read(tag,0,16,size-16)}finally{await f.close()}
 if(!header.subarray(0,8).equals(magic))throw Error('Unknown backup format');const cipher=createDecipheriv('aes-256-gcm',key(master,header.subarray(8,40)),header.subarray(40,52));cipher.setAAD(header);cipher.setAuthTag(tag);
 // Publish plaintext only after authentication, without replacing an existing file.
 const part=output+'.part-'+randomUUID(),handle=await open(part,'wx',0o600);
 try{await pipeline(createReadStream(input,{start:52,end:size-17}),cipher,handle.createWriteStream());await link(part,output)}
 finally{await handle.close().catch(()=>{});await unlink(part).catch(()=>{})}
}
