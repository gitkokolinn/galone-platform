import {liveEmbedUrl as playerUrl} from '../../../shared/liveEmbed.js';
export {livePlayerOrigin} from '../../../shared/liveEmbed.js';
export function liveEmbedUrl(value:string){
 return playerUrl(value,window.location.origin);
}
