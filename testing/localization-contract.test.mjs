import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile,readdir} from 'node:fs/promises';
const root=new URL('../user/src/',import.meta.url),read=async lang=>JSON.parse(await readFile(new URL(`locales/${lang}.json`,root),'utf8'));
async function sources(dir){const out=[];for(const item of await readdir(dir,{withFileTypes:true})){const path=new URL(item.name+(item.isDirectory()?'/':''),dir);if(item.isDirectory())out.push(...await sources(path));else if(/\.(ts|tsx)$/.test(item.name))out.push(path)}return out}
test('Myanmar and Chinese cover the same labels and interpolation values, without broken or mixed-script copy',async()=>{
 const my=await read('my'),ch=await read('ch');assert.deepEqual(Object.keys(my).sort(),Object.keys(ch).sort());
 for(const key of Object.keys(my)){
  for(const [lang,dict]of[['my',my],['ch',ch]]){assert.equal(typeof dict[key],'string',`${lang}:${key}`);assert(!dict[key].includes('\uFFFD'),`${lang}:${key} replacement character`);if(!['brand_suffix','round_suffix'].includes(key))assert(dict[key].trim(),`${lang}:${key} empty`)}
  const vars=text=>[...text.matchAll(/\{\w+\}/g)].map(x=>x[0]).sort();assert.deepEqual(vars(my[key]),vars(ch[key]),key);
  assert(!/[\u4e00-\u9fff]/.test(my[key]),`Chinese in Myanmar ${key}`);assert(!/[\u1000-\u109f]/.test(ch[key].replaceAll('ဂလုံးဂလုံး','')),`Myanmar in Chinese ${key}`);
 }
 for(const file of await sources(root)){const text=await readFile(file,'utf8');for(const match of text.matchAll(/\bt\(['"]([^'"]+)['"]\s*\)/g))assert(match[1] in my,`${file.pathname}: missing ${match[1]}`)}
});
