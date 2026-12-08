export function chatTextParts(text){
 const parts=[];let cursor=0;for(const match of text.matchAll(/https?:\/\/[^\s<>"']+/giu)){const raw=match[0],url=raw.replace(/[.,!?;:၊။，。！？；：)\]}）】]+$/gu,'');if(!url)continue;let parsed;try{parsed=new URL(url)}catch{continue}if(!['http:','https:'].includes(parsed.protocol)||!parsed.hostname)continue;if(match.index>cursor)parts.push({text:text.slice(cursor,match.index)});parts.push({text:url,href:parsed.href});cursor=match.index+url.length}if(cursor<text.length)parts.push({text:text.slice(cursor)});return parts.length?parts:[{text}];
}
