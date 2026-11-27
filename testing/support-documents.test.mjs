import test from 'node:test';import assert from 'node:assert/strict';
import {checkedChatFile} from '../api/src/services/supportFiles.js';
import {validPDF,validZIP,officeEntries} from '../api/testing/support-file-fixtures.js';
test('support documents reject signature-only and truncated PDFs, ZIPs and Office files',()=>{
 for(const name of ['a.pdf','a.docx','a.xlsx','a.zip'])for(const bytes of [Buffer.from('%PDF-'),Buffer.from([80,75,3,4])])assert.throws(()=>checkedChatFile(name,bytes),{statusCode:415});
 assert.equal(checkedChatFile('စာ.pdf',validPDF()).mime_type,'application/pdf');assert.throws(()=>checkedChatFile('a.pdf',Buffer.from(validPDF().toString().replace(/startxref\n\d+/,'startxref\n999999'))),{statusCode:415});
 for(const ext of ['.docx','.xlsx'])for(const deflate of [false,true])for(const descriptor of [false,true]){const zip=validZIP(officeEntries(ext),{deflate,descriptor});assert(checkedChatFile('စာ'+ext,zip).mime_type.includes('openxmlformats'));assert.throws(()=>checkedChatFile('a'+ext,zip.subarray(0,-1)),{statusCode:415})}
 assert.equal(checkedChatFile('empty.zip',validZIP()).mime_type,'application/zip');assert.equal(checkedChatFile('စာ.zip',validZIP([['စာ.txt','မြန်မာစာ']] )).mime_type,'application/zip');
 for(const ext of ['.docx','.xlsx'])assert.throws(()=>checkedChatFile('a'+ext,validZIP([['other.txt','Not an office document']])),{statusCode:415});
 const bad=validZIP(officeEntries('.docx'));bad[40]^=255;assert.throws(()=>checkedChatFile('a.docx',bad),{statusCode:415});
 const bomb=validZIP([['a.txt','hello']]);const central=bomb.indexOf(Buffer.from([80,75,1,2]));bomb.writeUInt32LE(0x7fffffff,central+24);assert.throws(()=>checkedChatFile('a.zip',bomb),{statusCode:415});
});
