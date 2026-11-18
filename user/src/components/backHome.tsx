import {Link, useLocation} from 'react-router-dom';
import {FaArrowLeft, FaHome} from 'react-icons/fa';
import {translate, useLanguage} from '../i18n';

export default function BackHome({guest = false}: {guest?: boolean}) {
  const [language] = useLanguage();
  const {pathname} = useLocation();
  const home = guest ? '/preview' : '/';
  if ((pathname.replace(/\/+$/, '') || '/') === home) return null;
  return <div data-home-navigation className="shrink-0 border-b border-[var(--gold)]/15 bg-[#100f0c] px-3 py-1.5 sm:px-6">
    <Link to={home} className="inline-flex min-h-11 items-center gap-2 rounded-xl border border-[var(--gold)]/30 bg-[var(--gold)]/5 px-4 text-xs font-bold text-[var(--gold)] transition-colors hover:bg-[var(--gold)]/15 focus-visible:outline-2 focus-visible:outline-[var(--gold)]">
      <FaArrowLeft aria-hidden="true"/><FaHome aria-hidden="true"/>{translate('ui_back_home', language)}
    </Link>
  </div>;
}
