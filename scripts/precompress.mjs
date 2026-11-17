import {readdir,readFile,writeFile,rm} from 'node:fs/promises';
import {resolve,extname} from 'node:path';
import {fileURLToPath,pathToFileURL} from 'node:url';
import {brotliCompressSync,gzipSync,constants} from 'node:zlib';
const extensions=new Set(['.html','.js','.css','.svg','.json','.txt','.xml']);
export async function precompress(directory){
 let entries;try{entries=await readdir(directory,{withFileTypes:true})}catch(error){if(error.code==='ENOENT')return 0;throw error}
 let count=0;
 for(const entry of entries){
  const file=resolve(directory,entry.name);
  if(entry.isDirectory()){count+=await precompress(file);continue}
  if(!entry.isFile()||!extensions.has(extname(file)))continue;
  const source=await readFile(file);
  for(const [suffix,encode]of [['br',data=>brotliCompressSync(data,{params:{[constants.BROTLI_PARAM_QUALITY]:6}})],['gz',data=>gzipSync(data,{level:9})]]){
   const compressed=source.length>=1024?encode(source):null;
   if(compressed&&compressed.length<source.length)await writeFile(file+'.'+suffix,compressed);
   else await rm(file+'.'+suffix,{force:true});
  }
  count++;
 }
 return count;
}
if(process.argv[1]&&import.meta.url===pathToFileURL(resolve(process.argv[1])).href){
 const root=fileURLToPath(new URL('../',import.meta.url));let count=0;
 for(const directory of ['user/dist','admin/dist','admin/dist-live-staff','admin/dist-finance-staff','admin/dist-support-staff'])count+=await precompress(resolve(root,directory));
 console.log(`Prepared compressed static assets (${count} source files).`);
}
