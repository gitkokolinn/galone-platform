export function supportContact(value=process.env.PUBLIC_SUPPORT_TELEGRAM||''){
 const username=String(value).trim().replace(/^@/,'');
 return /^[a-zA-Z][a-zA-Z0-9_]{4,31}$/.test(username)?{username,url:`https://t.me/${username}`}:null;
}
