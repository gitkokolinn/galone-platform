export type WelcomeHints={platform:string;width:number;height:number;touch:number;zone:string};
// Coarse hints are only used for step-up checks, never as a hardware ID.
export function welcomeHints():WelcomeHints|undefined{
 try{
  const ua=navigator.userAgent,platform=/Android/i.test(ua)?'Android':/iPhone|iPad|iPod/i.test(ua)||navigator.platform==='MacIntel'&&navigator.maxTouchPoints>1?'iOS':/Windows/i.test(ua)?'Windows':/Mac/i.test(ua)?'macOS':/Linux/i.test(ua)?'Linux':'';
  if(!platform)return;
  return{platform,width:Math.round(screen.width),height:Math.round(screen.height),touch:navigator.maxTouchPoints||0,zone:Intl.DateTimeFormat().resolvedOptions().timeZone||''};
 }catch{return}
}
