import { useEffect } from 'react';
import { translate, useLanguage } from '../i18n';

export default function LanguageEffects() {
  const [language] = useLanguage();
  useEffect(() => {
    document.documentElement.lang = language === 'ch' ? 'zh-CN' : 'my';
    document.title = translate('brand_name', language);
    const notice = document.querySelector('.testing-notice');
    if (notice) notice.textContent = translate('testing_notice', language);
  }, [language]);
  return null;
}
