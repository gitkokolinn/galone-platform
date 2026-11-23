import { translate,useLanguage } from '../i18n';
import { lazy, Suspense, useEffect, useRef, useState } from "react";
import { PageBoundary, PageLoading } from "../components/pageRecovery";
import { Outlet, useSearchParams } from "react-router-dom";
import BackHome from "../components/backHome";
import {useLocation} from "react-router-dom";
import HeaderPreview from "../components/headerPreview";
import { PublicTickerBar } from "../components/tickerBar";
import { FaTimes } from "react-icons/fa";
import LoginCard from "../components/cards/loginCard";
import RegisterCard from "../components/cards/registerCard";
import { useDialogFocus } from "../hooks/useDialogFocus";
import PersistentHome from '../components/persistentHome';

const Home = lazy(() => import('./AppPreview'));

type AuthView = "login" | "register" | null;

export interface PreviewOutletContext {
  openLogin: () => void;
  openRegister: () => void;
}

export default function Preview() {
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
    if (invite) {
      openRegister();
    }
  }, []);

  useEffect(() => {
    if (authView) {
      setModalMounted(true);
      requestAnimationFrame(() => requestAnimationFrame(() => setModalVisible(true)));
    } else if (modalMounted) {
      setModalVisible(false);
      const timeout = window.setTimeout(() => setModalMounted(false), 300);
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
    <div className="legacy-shell fixed inset-0 text-white transition-all duration-300">
      <div className="relative z-10 h-screen flex flex-col overflow-hidden bg-gradient-to-br from-[var(--bg-primary)] via-[var(--bg-secondary)] to-[var(--bg-tertiary)]">
        <PublicTickerBar />
        <HeaderPreview
          isMuted={isMuted}
          setIsMuted={setIsMuted}
          onOpenLogin={openLogin}
          onOpenRegister={openRegister}
        />

        {location.pathname !== "/preview" && <BackHome guest/>}
        <div className="route-stage">
          <PersistentHome active={homeActive} ownerKey="guest" homePath="/preview" context={{openLogin, openRegister}}>
            <Home routeActive={homeActive} actions={{openLogin, openRegister}}/>
          </PersistentHome>
          {!homeActive && <main id="main-content" key={location.pathname} tabIndex={-1} className="route-foreground preview-route flex min-h-0 flex-col">
            <PageBoundary><Suspense fallback={<PageLoading/>}><Outlet context={{ openLogin, openRegister } satisfies PreviewOutletContext}/></Suspense></PageBoundary>
          </main>}
        </div>
      </div>

      {modalMounted && (
        <div
          ref={dialogRef} role="dialog" aria-modal="true" aria-label={translate(authView === "login" ? "login_btn" : "register_btn")}
          className={`fixed inset-0 z-[200] flex items-center justify-center p-4 transition-opacity duration-[400ms] ${
            modalVisible ? "opacity-100" : "opacity-0"
          }`}
        >
          <div
            className="absolute inset-0 bg-black/80 backdrop-blur-sm"
            onClick={closeAuth}
          />
          <div
            className={`relative w-full max-w-md transition-all ${
              modalVisible ? "opacity-100 translate-y-0" : "opacity-0 -translate-y-[120%]"
            }`}
            style={{
              transitionDuration: modalVisible ? "550ms" : "300ms",
              transitionTimingFunction: modalVisible
                ? "cubic-bezier(0.22, 1, 0.36, 1)"
                : "cubic-bezier(0.6, 0, 1, 1)",
              transformOrigin: "top center",
            }}
          >
            <button
              onClick={closeAuth}
              className="hit-area absolute -top-3 -right-3 w-8 h-8 rounded-full bg-black border border-[var(--gold)]/50 flex items-center justify-center text-white hover:text-[var(--gold)] hover:border-[var(--gold)] transition z-10 shadow-lg"
              title={translate("close")} aria-label={translate("close")}
            >
              <FaTimes size={14} />
            </button>

            {authView === "login" && (
              <LoginCard onSwitchToRegister={openRegister} onSuccess={closeAuth} />
            )}
            {authView === "register" && (
              <RegisterCard onSwitchToLogin={openLogin} onSuccess={closeAuth} />
            )}
          </div>
        </div>
      )}
    </div>
  );
}
