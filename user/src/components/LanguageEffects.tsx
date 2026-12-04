import { useEffect } from 'react';
import { translate, useLanguage, useHasSelectedLanguage } from '../i18n';

export default function LanguageEffects() {
  const [language] = useLanguage();
  const selected=useHasSelectedLanguage();
  useEffect(() => {
    if(!selected)return;
    document.documentElement.lang = language === 'ch' ? 'zh-CN' : 'my';
    document.title = translate('brand_name', language);
    if('serviceWorker' in navigator)void navigator.serviceWorker.ready.then(registration=>registration.active?.postMessage({type:'galone:push-language',language}));
    const notice = document.querySelector('.testing-notice');
    if (notice) notice.textContent = translate('testing_notice', language);
  }, [language,selected]);
  return null;
}
