// This fallback must run even when the application's module cannot be fetched.
(()=>{
 const panel=document.getElementById('live-startup');if(!panel)return;
 const show=()=>{if(!panel.isConnected)return;const text=panel.querySelector('p');text.textContent=navigator.onLine===false?'အင်တာနက်ချိတ်ဆက်မှု ပြတ်နေပါတယ်။ ပြန်ချိတ်ပြီး စာမျက်နှာကို ပြန်ဖွင့်ပေးပါ။':'ပွဲထိန်းချုပ်ရေး မဖွင့်နိုင်သေးပါ။ ချိတ်ဆက်မှုကို စစ်ပြီး ပြန်ဖွင့်ပေးပါ။';text.setAttribute('role','alert')};
 panel.querySelector('a').href=location.href;
 const timer=setTimeout(show,10000);
 window.addEventListener('error',event=>{if(event.target instanceof HTMLScriptElement&&event.target.type==='module')show()},true);
 window.addEventListener('offline',show);
 const observer=new MutationObserver(()=>{if(!panel.isConnected){clearTimeout(timer);window.removeEventListener('offline',show);observer.disconnect()}});
 observer.observe(document.getElementById('root'),{childList:true});
})();
