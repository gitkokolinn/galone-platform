import { translate,useLanguage } from '../i18n';
import { lazy, Suspense, useEffect, useRef, useState } from "react";
import { PageBoundary, PageLoading } from "../components/pageRecovery";
import { Outlet, useSearchParams } from "react-router-dom";
import BackHome from "../components/backHome";
import {useLocation} from "react-router-dom";
import HeaderPreview from "../components/headerPreview";
import ConnectionStatus from '../components/connectionStatus';
import { PublicTickerBar } from "../components/tickerBar";
import { PublicPaymentClosingBar } from "../components/paymentClosingBar";
import { FaTimes,FaGift,FaChevronRight } from "react-icons/fa";
import { useDialogFocus } from "../hooks/useDialogFocus";
import PersistentHome from '../components/persistentHome';
import '../components/signupGiftMessage.css';
import './previewLayout.css';
import {PreviewGameProvider,usePreviewGame} from '../hooks/previewUseGame';

// The build preloads this route in parallel with the entry on public home visits.
const Home = lazy(() => import('./AppPreview'));
// Account forms load only when opened.
const AuthForm = lazy(() => import('../components/authForm'));

type AuthView = "login" | "register" | null;

export interface PreviewOutletContext {
  openLogin: () => void;
  openRegister: () => void;
  game?:ReturnType<typeof usePreviewGame>;
}

export default function Preview(){return <PreviewGameProvider><PreviewContent/></PreviewGameProvider>}

function PreviewContent() {
  const game=usePreviewGame();
  useLanguage();
  const location = useLocation();
  const homeActive = location.pathname.replace(/\/+$/, '') === '/preview';
  const previousPath = useRef(location.pathname);
  const [isMuted,setIsMuted]=useState(false);
  const [searchParams] = useSearchParams();
  const [authView, setAuthView] = useState<AuthView>(null);
  const [modalMounted, setModalMounted] = useState(false);
  const [modalVisible, setModalVisible] = useState(false);

  const openLogin = () => setAuthView("login");
  const openRegister = () => setAuthView("register");
  const closeAuth = () => setAuthView(null);
  const dialogRef = useDialogFocus(modalMounted, closeAuth);
  useEffect(() => {
    if (previousPath.current !== location.pathname) {
      setAuthView(null);
      setModalVisible(false);
      setModalMounted(false);
    }
    previousPath.current = location.pathname;
  }, [location.pathname]);

  useEffect(() => {
    const invite = searchParams.get("ref") ?? searchParams.get("invite");
    if (invite && !location.state?.firstVisitPreview) {
      openRegister();
    }
  }, []);

  useEffect(() => {
    if (authView) {
      setModalMounted(true);
      requestAnimationFrame(() => requestAnimationFrame(() => setModalVisible(true)));
    } else if (modalMounted) {
      setModalVisible(false);
      const timeout = window.setTimeout(() => setModalMounted(false), window.matchMedia('(prefers-reduced-motion: reduce)').matches?0:200);
      return () => window.clearTimeout(timeout);
    }
  }, [authView]);

  useEffect(() => {
    if (!modalMounted) return;
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") closeAuth();
    };
    document.addEventListener("keydown", handleKey);
    document.body.style.overflow = "hidden";
    return () => {
      document.removeEventListener("keydown", handleKey);
      document.body.style.overflow = "";
    };
  }, [modalMounted]);

  return (
    <div data-guest-preview className="legacy-shell fixed inset-0 text-white transition-all duration-300">
      <div className="relative z-10 h-screen flex flex-col overflow-hidden bg-gradient-to-br from-[var(--bg-primary)] via-[var(--bg-secondary)] to-[var(--bg-tertiary)]">
        <PublicTickerBar />
        <PublicPaymentClosingBar />
        <HeaderPreview
          isMuted={isMuted}
          setIsMuted={setIsMuted}
          onOpenLogin={openLogin}
          onOpenRegister={openRegister}
        />
        <ConnectionStatus/>

        {homeActive&&<button type="button" className="preview-welcome-offer" data-preview-welcome onClick={openRegister} aria-label={translate('auth_preview_offer_action')}><FaGift aria-hidden="true"/><span className="signup-gift-copy preview-gift-claim">{translate('preview_gift_claim').split(/(2000|2,000 缅币)/).map((part,index)=>/^(2000|2,000 缅币)$/.test(part)?<strong key={index}>{part}</strong>:part)}</span><FaChevronRight aria-hidden="true"/></button>}

        {location.pathname !== "/preview" && <BackHome guest/>}
        <div className="route-stage">
          <PersistentHome active={homeActive} ownerKey="guest" homePath="/preview" context={{openLogin, openRegister}}>
            <Home routeActive={homeActive} actions={{openLogin, openRegister}}/>
          </PersistentHome>
          {!homeActive && <main id="main-content" key={location.pathname} tabIndex={-1} className="route-foreground preview-route flex min-h-0 flex-col">
            <PageBoundary><Suspense fallback={<PageLoading/>}><Outlet context={{ openLogin, openRegister, game } satisfies PreviewOutletContext}/></Suspense></PageBoundary>
          </main>}
        </div>
      </div>

      {modalMounted && (
        <div
          ref={dialogRef} role="dialog" aria-modal="true" aria-label={translate(authView === "login" ? "login_btn" : "register_btn")} data-auth-modal
          className={`fixed inset-0 z-[200] flex items-center justify-center p-4 transition-opacity duration-200 ${
            modalVisible ? "opacity-100" : "opacity-0"
          }`}
        >
          <div
            className="absolute inset-0 bg-black/80 backdrop-blur-sm"
            onClick={closeAuth}
          />
          <div
            className={`relative w-full max-w-md transition-all ${
              modalVisible ? "opacity-100 translate-y-0" : "opacity-0 translate-y-3"
            }`}
            style={{
              transitionDuration: "200ms",
              transitionTimingFunction: modalVisible
                ? "cubic-bezier(0.22, 1, 0.36, 1)"
                : "cubic-bezier(0.6, 0, 1, 1)",
              transformOrigin: "top center",
            }}
          >
            <button
              onClick={closeAuth}
              className="absolute top-3 right-3 h-11 w-11 rounded-xl flex items-center justify-center text-white/65 hover:text-[var(--gold)] hover:bg-white/5 transition z-10"
              title={translate("close")} aria-label={translate("close")}
            >
              <FaTimes size={14} />
            </button>

            <PageBoundary><Suspense fallback={<p role="status" className="rounded-2xl border border-[var(--gold)]/30 bg-[#100d10] p-8 text-center text-sm text-[var(--gold)]">{translate('page_loading_title')}</p>}>
              {authView && <AuthForm key={authView} mode={authView} embedded onSwitch={authView === 'login' ? openRegister : openLogin} onSuccess={closeAuth}/>}
            </Suspense></PageBoundary>
          </div>
        </div>
      )}
    </div>
  );
}
