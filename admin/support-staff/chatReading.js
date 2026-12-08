const memory=new Map(),keyFor=(staff,id)=>'support:reading:'+staff+':'+id;
export function readChatPosition(staff,id){const key=keyFor(staff,id);if(memory.has(key))return memory.get(key);try{const value=JSON.parse(sessionStorage.getItem(key));if(value&&typeof value.atEnd==='boolean'&&(value.atEnd||Number.isSafeInteger(value.messageId)&&value.messageId>0)&&Number.isFinite(value.offset||0)){memory.set(key,value);return value}}catch{}return null}
export function captureChatPosition(element,atEnd,lastSeen){
 if(!element?.querySelector('[data-support-message]'))return null;const top=element.getBoundingClientRect().top,rows=element.querySelectorAll('[data-support-message]'),anchor=[...rows].find(row=>row.getBoundingClientRect().bottom>top+5)||rows[rows.length-1];return{atEnd,messageId:Number(anchor.dataset.supportMessage),offset:anchor.getBoundingClientRect().top-top,lastSeen:Number(lastSeen)||0};
}
export function saveChatPosition(staff,id,value){if(!value)return;const key=keyFor(staff,id);memory.set(key,value);try{sessionStorage.setItem(key,JSON.stringify(value))}catch{}}
