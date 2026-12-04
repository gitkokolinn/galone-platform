// Re-encode the existing 192px colour logo without changing its pixels, and
// rasterize the notification glyph from its vector source at Android's size.
const fs=require('node:fs'),path=require('node:path'),{chromium}=require('playwright');
const root=path.resolve(__dirname,'..');
(async()=>{
 const browser=await chromium.launch({...(process.env.USE_BUNDLED_CHROMIUM==='1'?{}:{executablePath:'/usr/bin/chromium'}),args:['--no-sandbox']});
 try{
  const page=await browser.newPage();
  for(const [name,source,type,size] of [
   ['notification-icon-v1.png','user/public/brand-myanmar-192.webp','image/webp',192],
   ['notification-badge-v1.png','shared/notification-badge.svg','image/svg+xml',96],
  ]){
   const url='data:'+type+';base64,'+fs.readFileSync(path.join(root,source)).toString('base64');
   const png=await page.evaluate(async({url,size})=>{const image=new Image();image.src=url;await image.decode();if(image.naturalWidth!==size||image.naturalHeight!==size)throw Error('Source size must match the output');const canvas=document.createElement('canvas');canvas.width=canvas.height=size;canvas.getContext('2d').drawImage(image,0,0);return canvas.toDataURL('image/png').split(',')[1]},{url,size});
   const bytes=Buffer.from(png,'base64');for(const folder of ['user/public','admin/public/support-staff'])fs.writeFileSync(path.join(root,folder,name),bytes);
   console.log(name+': '+size+'px, '+bytes.length+' bytes');
  }
 }finally{await browser.close()}
})().catch(error=>{console.error(error);process.exitCode=1});
