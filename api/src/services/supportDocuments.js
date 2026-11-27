import {inflateRawSync} from 'node:zlib';
const damaged=()=>{throw Object.assign(Error('ဖိုင်ပျက်နေပါသည် သို့မဟုတ် ဖိုင်ပုံစံ မမှန်ပါ။ မှန်ကန်သောဖိုင်ကို ပြန်ရွေးပေးပါ။'),{statusCode:415})};
const crcTable=Array.from({length:256},(_,n)=>{for(let i=0;i<8;i++)n=n&1?0xedb88320^(n>>>1):n>>>1;return n>>>0});
export function documentCRC(bytes){let crc=0xffffffff;for(const byte of bytes)crc=crcTable[(crc^byte)&255]^(crc>>>8);return(crc^0xffffffff)>>>0}
export function checkPDF(bytes){
 const text=bytes.toString('latin1');
 if(!/^%PDF-(?:1\.[0-7]|2\.0)[\r\n]/.test(text))damaged();
 const end=/startxref\s+(\d+)\s+%%EOF\s*$/.exec(text.slice(-2048));if(!end)damaged();
 const offset=Number(end[1]);if(!Number.isSafeInteger(offset)||offset<8||offset>=bytes.length-10)damaged();
 const xref=text.slice(offset,offset+4096);
 if(!/^xref\s+\d+\s+\d+/.test(xref)&&!/^\d+\s+\d+\s+obj\s*<<[\s\S]*?\/Type\s*\/XRef\b[\s\S]*?stream\b/.test(xref))damaged();
 if(!/\/Root\s+\d+\s+\d+\s+R\b/.test(text))damaged();
}
// Read ZIP metadata without extracting paths. Reject truncated, encrypted,
// multi-disk and ZIP64 inputs rather than trusting a four-byte PK signature.
export function checkZIP(bytes,kind='.zip'){
 const n=bytes.length;let end=-1;
 for(let i=n-22;i>=Math.max(0,n-65557);i--)if(bytes.readUInt32LE(i)===0x06054b50&&i+22+bytes.readUInt16LE(i+20)===n){end=i;break}
 if(end<0||bytes.readUInt16LE(end+4)||bytes.readUInt16LE(end+6))damaged();
 const count=bytes.readUInt16LE(end+10),size=bytes.readUInt32LE(end+12),start=bytes.readUInt32LE(end+16);
 if(count!==bytes.readUInt16LE(end+8)||count>4096||start+size!==end||size===0xffffffff)damaged();
 const required=kind==='.docx'?['[Content_Types].xml','_rels/.rels','word/document.xml']:kind==='.xlsx'?['[Content_Types].xml','_rels/.rels','xl/workbook.xml']:[],xml=new Map();let p=start,total=0;
 for(let i=0;i<count;i++){
  if(p+46>end||bytes.readUInt32LE(p)!==0x02014b50)damaged();
  const flags=bytes.readUInt16LE(p+8),method=bytes.readUInt16LE(p+10),crc=bytes.readUInt32LE(p+16),packed=bytes.readUInt32LE(p+20),unpacked=bytes.readUInt32LE(p+24),nameLen=bytes.readUInt16LE(p+28),extra=bytes.readUInt16LE(p+30),comment=bytes.readUInt16LE(p+32),local=bytes.readUInt32LE(p+42);
  total+=unpacked;
  if(flags&1||![0,8].includes(method)||unpacked>25*1024*1024||total>100*1024*1024||p+46+nameLen+extra+comment>end||local+30>start||bytes.readUInt32LE(local)!==0x04034b50||bytes.readUInt16LE(p+34))damaged();
  const nameBytes=bytes.subarray(p+46,p+46+nameLen),name=nameBytes.toString('utf8'),localName=bytes.readUInt16LE(local+26),data=local+30+localName+bytes.readUInt16LE(local+28);
  if(bytes.readUInt16LE(local+8)!==method||bytes.readUInt16LE(local+6)!==flags||localName!==nameLen||!bytes.subarray(local+30,local+30+localName).equals(nameBytes)||data+packed>start)damaged();
  if(!(flags&8)&&(bytes.readUInt32LE(local+18)!==packed||bytes.readUInt32LE(local+22)!==unpacked||bytes.readUInt32LE(local+14)!==crc))damaged();
  if(required.includes(name)){
   if(xml.has(name)||unpacked>2*1024*1024)damaged();let content;
   try{content=method===0?bytes.subarray(data,data+packed):inflateRawSync(bytes.subarray(data,data+packed),{maxOutputLength:2*1024*1024})}catch{damaged()}
   if(content.length!==unpacked||documentCRC(content)!==crc)damaged();xml.set(name,content.toString('utf8'));
  }
  p+=46+nameLen+extra+comment;
 }
 if(p!==end||required.some(name=>!xml.has(name)))damaged();
 if(required.length){const type=kind==='.docx'?'wordprocessingml.document.main':'spreadsheetml.sheet.main';if(!xml.get('[Content_Types].xml').includes(type)||!/<(?:\w+:)?Relationships\b/.test(xml.get('_rels/.rels'))||!new RegExp('<(?:\\w+:)?'+(kind==='.docx'?'document':'workbook')+'\\b').test(xml.get(required[2])))damaged()}
}
