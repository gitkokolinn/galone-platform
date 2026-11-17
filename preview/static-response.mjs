import {readFile,stat} from 'node:fs/promises';
import {extname} from 'node:path';
const compressible=new Set(['.html','.js','.css','.svg','.json','.txt','.xml']);
function qualities(header){
 const values=new Map();
 for(const part of String(header||'').toLowerCase().split(',')){
  const [name,...parameters]=part.trim().split(';');if(!name)continue;
  const parameter=parameters.map(value=>value.trim()).find(value=>value.startsWith('q='));
  const quality=parameter===undefined?1:Number(parameter.slice(2));values.set(name,Number.isFinite(quality)&&quality>=0&&quality<=1?quality:0);
 }
 return values;
}
export async function staticResponse(file,acceptEncoding,head=false){
 const source=await stat(file),accepted=qualities(acceptEncoding);
 const quality=name=>accepted.get(name)??(name==='identity'?(accepted.get('*')===0?0:1):(accepted.get('*')??0));
 const choices=(compressible.has(extname(file))?[['br','.br'],['gzip','.gz'],['identity','']]:[['identity','']]).map(([name,suffix])=>({name,suffix,q:quality(name)})).filter(choice=>choice.q>0).sort((a,b)=>b.q-a.q);
 let selected;
 for(const choice of choices){
  if(!choice.suffix){selected={...choice,metadata:source};break}
  try{const metadata=await stat(file+choice.suffix);if(metadata.isFile()&&metadata.mtimeMs>=source.mtimeMs){selected={...choice,metadata};break}}catch(error){if(error.code!=='ENOENT')throw error}
 }
 if(!selected)return null;
 const immutable=/\/assets\/[^/]+-[A-Za-z0-9_-]{8,}\.(?:js|css)$/.test(file);
 const headers={'Content-Length':selected.metadata.size,'Cache-Control':extname(file)==='.html'?'no-store':immutable?'public, max-age=31536000, immutable':'public, max-age=3600'};
 if(compressible.has(extname(file)))headers.Vary='Accept-Encoding';
 if(selected.name!=='identity')headers['Content-Encoding']=selected.name;
 return {headers,body:head?undefined:await readFile(file+selected.suffix)};
}
