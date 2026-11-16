import {isIP} from 'node:net';
const normalize = value => value?.startsWith('::ffff:') ? value.slice(7) : value;
function privatePeer(value) {
  if(value==='::1')return true;
  if(isIP(value)!==4)return false;
  const [a,b]=value.split('.').map(Number);
  return a===127||a===10||(a===172&&b>=16&&b<=31)||(a===192&&b===168);
}
// Only the private, non-public gateway listener may trust Caddy's rewritten XFF.
// Caddy must keep its default policy of ignoring untrusted incoming XFF headers.
export function clientAddress(req,trustPrivateProxy=false) {
  const peer=normalize(req.socket.remoteAddress)||'unknown';
  if(!trustPrivateProxy||!privatePeer(peer))return peer;
  const chain=String(req.headers['x-forwarded-for']||'').split(',');
  const candidate=normalize(chain.at(-1).trim());
  return isIP(candidate)?candidate:peer;
}
