(() => {
 const panel = document.getElementById('support-startup');
 if (!panel) return;
 panel.querySelector('a').href = location.href;
 const show = () => {
  if (!panel.isConnected) return;
  const text = panel.querySelector('p');
  text.textContent = navigator.onLine === false
   ? 'အင်တာနက် ချိတ်ဆက်မှု ပြတ်နေပါသည်။ ပြန်ချိတ်ဆက်ပြီး ပြန်ဖွင့်မည်ကို နှိပ်ပေးပါ။'
   : 'စာမျက်နှာ မဖွင့်နိုင်သေးပါ။ ချိတ်ဆက်မှုကို စစ်ပြီး ပြန်ဖွင့်မည်ကို နှိပ်ပေးပါ။';
  text.setAttribute('role', 'alert');
 };
 const failed = event => {
  if (event.target instanceof HTMLScriptElement && event.target.type === 'module') show();
 };
 const timer = setTimeout(show, 10000);
 window.addEventListener('error', failed, true);
 window.addEventListener('offline', show);
 const observer = new MutationObserver(() => {
  if (panel.isConnected) return;
  clearTimeout(timer);
  window.removeEventListener('error', failed, true);
  window.removeEventListener('offline', show);
  observer.disconnect();
 });
 observer.observe(document.getElementById('root'), {childList:true});
})();
