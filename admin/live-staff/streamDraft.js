import {youtubeWatchLink} from './youtubeLink.js';

export function syncStreamDraft(current,live,scope){
 const saved=youtubeWatchLink(live?.video),status=live?.video_status||'pause';
 if(current.scope!==scope)return{scope,value:saved,saved,status};
 const valueLink=youtubeWatchLink(current.value),clean=current.value.trim()===''?!current.saved:!!valueLink&&valueLink===current.saved;
 return{scope,saved,status,value:clean||valueLink&&valueLink===saved?saved:current.value};
}
export function acceptStreamDraft(current,response,body){
 const saved=response?.video!==undefined?youtubeWatchLink(response.video):body.url?youtubeWatchLink(body.url):current.saved;
 const valueLink=youtubeWatchLink(current.value),submitted=body.url?youtubeWatchLink(body.url):null;
 const clean=current.value.trim()===''?!current.saved:!!valueLink&&valueLink===current.saved;
 return{...current,saved,status:response?.status||body.status||current.status,value:clean||submitted&&valueLink===submitted?saved:current.value};
}
export function streamDraftView(draft){
 const canonical=youtubeWatchLink(draft.value),empty=!draft.value.trim();
 return{canonical,valid:!!canonical,dirty:empty?!!draft.saved:!canonical||canonical!==draft.saved,same:!!canonical&&canonical===draft.saved,videoId:canonical.slice(-11)};
}
