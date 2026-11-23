export function youtubeEmbed(value){
 if(value === '')return '';
 if(typeof value!=='string')throw new Error('YouTube လင့်ခ် ထည့်ပေးပါ။');
 let u;try{u=new URL(value)}catch{throw new Error('YouTube လင့်ခ် မှန်ကန်စွာ ထည့်ပေးပါ။')}
 if(u.protocol!=='https:' || u.username || u.password || u.port)throw new Error('HTTPS YouTube လင့်ခ်သာ အသုံးပြုပါ။');
 const host=u.hostname.toLowerCase();let id;
 if(host==='youtu.be')id=u.pathname.slice(1);
 else if(['youtube.com','www.youtube.com','m.youtube.com','www.youtube-nocookie.com'].includes(host))id=u.pathname==='/watch'?u.searchParams.get('v'):u.pathname.match(/^\/(?:live|embed|shorts)\/([^/]+)\/?$/)?.[1];
 if(!id || id==='live_stream' || !/^[A-Za-z0-9_-]{11}$/.test(id))throw new Error('YouTube video/live လင့်ခ် မှန်ကန်စွာ ထည့်ပေးပါ။');
 return 'https://www.youtube.com/embed/'+id;
}
