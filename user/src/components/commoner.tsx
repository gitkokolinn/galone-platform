import {PageLoading} from './pageRecovery';
import {loginUrl} from '../utils/loginDestination';
import { useLanguage, translate } from '../i18n';
import { useEffect, useState, useRef, Suspense } from "react";
import { useNavigate, useLocation, Outlet } from "react-router-dom";
import Header from "./header";
import BackHome from "./backHome";
import NotificationDrawer from "./notificationDrawer";
import NotificationToast from "./notificationToast";
import TickerBar from "./tickerBar";
import PushPrompt from "./pushPrompt";
import { useGame } from "../hooks/useGame";

interface GameResult {
  id: number;
  roundNumber: number;
  winningAnimals: number[];
  timestamp: number;
  totalPot: number;
}




// These values are passed through the Outlet context for compatibility but no page
// reads them (the old 1-second simulation re-rendered the whole app for nothing).
const EMPTY_HISTORY: GameResult[] = [];
const STATIC_COUNTDOWN = 7;
const STATIC_VIEWERS = 5234;

const Commoner = () => {
  const navigate = useNavigate();
  const location = useLocation();
  const panelOpen = new URLSearchParams(location.search).has("notice");
  const [isMuted, setIsMuted] = useState<boolean>(false);
  const [isFullscreen, setIsFullscreen] = useState<boolean>(false);
  const [authChecked, setAuthChecked] = useState<boolean>(false);
  const [showFreezeModal, setShowFreezeModal] = useState<boolean>(false);
  const [freezeReason, setFreezeReason] = useState<string>("");
  const [language] = useLanguage();
  const game = useGame();

  // Get translation function
  const t = (key: string): string => {
    return translate(key, language);
  };

  const bgMusicRef    = useRef<HTMLAudioElement | null>(null);
  const bgStarted     = useRef(false);
  const isMutedRef    = useRef(isMuted);

  useEffect(() => { isMutedRef.current = isMuted; }, [isMuted]);

  // Check freeze status
  useEffect(() => {
    if (game.user?.is_frozen) {
      setFreezeReason(game.user.freeze_reason || t("freeze_reason_default"));
      setShowFreezeModal(true);
    } else {
      setShowFreezeModal(false);
    }
  }, [game.user?.is_frozen, game.user?.freeze_reason]);

  useEffect(() => {
    if (game.isAuthenticated && !bgStarted.current) {
      bgStarted.current = true;
    }
    return () => {
      bgMusicRef.current?.pause();
    };
  }, [game.isAuthenticated]);

  useEffect(() => {
    if (bgMusicRef.current) {
      bgMusicRef.current.volume = isMuted ? 0 : 0.4;
    }
    game.setMuted(isMuted);
  }, [isMuted]);

  useEffect(() => {
    const handle = () => {
      if (!bgMusicRef.current || !bgStarted.current) return;
      if (document.hidden) {
        bgMusicRef.current.pause();
      } else if (!isMutedRef.current) {
        bgMusicRef.current.play().catch(() => {});
      }
    };
    document.addEventListener('visibilitychange', handle);
    return () => document.removeEventListener('visibilitychange', handle);
  }, []);

  useEffect(() => {
    let active = true;
    let timeoutId: number | undefined;
    
    const checkAuthAndProtect = async () => {
      const status = await game.checkAuth();
      if (!active) return;
      setAuthChecked(true);
      
      if (!status) {
        timeoutId = window.setTimeout(() => {
          navigate(location.pathname==="/"?"/preview":loginUrl(location));
        }, 100);
      }
    };
    
    checkAuthAndProtect();
    
    return () => {
      active = false;
      if (timeoutId) {
        clearTimeout(timeoutId);
      }
    };
  }, []);

  const handleLogout = async () => {
    await game.logout();
    navigate("/preview");
  };

  if (!authChecked || game.loading) {
    return (
      <div className="fixed inset-0 bg-black flex items-center justify-center">
        <div className="flex flex-col items-center gap-5">
          <div className="relative">
            {/* Outer ring */}
            <div className="w-20 h-20 rounded-full border-2 border-[var(--gold)]/20 animate-pulse"></div>
            
            {/* Middle spinning ring */}
            <div className="absolute top-0 left-0 w-20 h-20 rounded-full border-2 border-t-[var(--gold)] border-r-[var(--gold)]/40 border-b-[var(--gold)]/10 border-l-[var(--gold)]/40 animate-spin"></div>
            
            {/* Inner reverse spinning ring */}
            <div className="absolute top-1 left-1 w-[72px] h-[72px] rounded-full border border-[var(--gold)]/30 border-t-transparent border-r-[var(--gold)]/60 border-b-transparent border-l-[var(--gold)]/60 animate-spin" style={{ animationDirection: 'reverse', animationDuration: '1.5s' }}></div>
            
            {/* Center dot with glow */}
            <div className="absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 w-3 h-3 bg-[var(--gold)] rounded-full shadow-lg shadow-[var(--gold)]/50 animate-pulse"></div>
            
            {/* Orbiting particle */}
            <div className="absolute top-1/2 left-1/2 w-full h-full">
              <div className="absolute top-0 left-1/2 -translate-x-1/2 -translate-y-1/2 w-2 h-2 bg-[var(--gold)] rounded-full animate-spin" style={{ animationDuration: '2s' }}></div>
            </div>
          </div>
          
          <div className="flex flex-col items-center gap-2">
            <div className="text-[var(--gold)] text-xl font-semibold tracking-wider animate-pulse">
              {t("loading")}
            </div>
            <div className="flex gap-1.5">
              <div className="w-2 h-2 bg-[var(--gold)] rounded-full animate-bounce" style={{ animationDelay: '0s' }}></div>
              <div className="w-2 h-2 bg-[var(--gold)] rounded-full animate-bounce" style={{ animationDelay: '0.15s' }}></div>
              <div className="w-2 h-2 bg-[var(--gold)] rounded-full animate-bounce" style={{ animationDelay: '0.3s' }}></div>
            </div>
          </div>
        </div>
      </div>
    );
  }

  if (!game.isAuthenticated) return null;

  return (
    <>
      {/* Freeze Modal */}
      {showFreezeModal && location.pathname!=='/customer-service' && (
        <div className="fixed inset-0 z-50 flex items-center justify-center">
          {/* Blurred backdrop */}
          <div 
            className="absolute inset-0 bg-black/60 backdrop-blur-md"
            style={{ backdropFilter: 'blur(8px)' }}
          />
          
          {/* Modal */}
          <div className="relative z-10 w-[90%] max-w-md mx-auto animate-in zoom-in-95 duration-300">
            <div className="relative bg-gradient-to-br from-gray-900 via-gray-800 to-gray-900 rounded-2xl border border-gray-700 shadow-2xl overflow-hidden">
              {/* Decorative top bar - subtle orange/yellow accent */}
              <div className="absolute top-0 left-0 right-0 h-0.5 bg-gradient-to-r from-amber-500/80 via-orange-500/80 to-amber-500/80" />
              
              {/* Header */}
              <div className="flex flex-col items-center pt-8 pb-2 px-6">
                <div className="relative">
                  <div className="w-20 h-20 rounded-full bg-gradient-to-br from-amber-500/10 to-orange-500/10 border border-amber-500/30 flex items-center justify-center">
                    <svg className="w-10 h-10 text-amber-500" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.5} d="M12 9v3.75m9-.75a9 9 0 11-18 0 9 9 0 0118 0zm-9 3.75h.008v.008H12v-.008z" />
                    </svg>
                  </div>
                  <div className="absolute -top-1 -right-1 w-4 h-4">
                    <div className="absolute inset-0 bg-amber-500 rounded-full animate-ping opacity-60"></div>
                    <div className="absolute inset-0 bg-amber-600 rounded-full"></div>
                  </div>
                </div>
                
                <h2 className="mt-4 text-2xl font-bold text-amber-400 tracking-wider">
                  {t("account_frozen")}
                </h2>
              </div>
              
              {/* Content */}
              <div className="px-6 py-4 space-y-4">
                <div className="bg-gray-800/50 rounded-lg p-4 border border-gray-700">
                  <p className="text-center text-gray-300 leading-relaxed">
                    {freezeReason}
                  </p>
                </div>
                
                <div className="space-y-2 text-sm text-gray-400">
                  <div className="flex items-center justify-center gap-2">
                    <svg className="w-4 h-4 text-amber-500" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M18.364 18.364A9 9 0 005.636 5.636m12.728 12.728A9 9 0 015.636 5.636m12.728 12.728L5.636 5.636" />
                    </svg>
                    <span>{t("freeze_restrictions")}</span>
                  </div>
                </div>
              </div>
              
              {/* Footer with buttons */}
              <div className="px-6 pb-8 pt-2 space-y-3">
                {/* Logout Button */}
                <button
                  onClick={handleLogout}
                  className="w-full py-3 bg-gradient-to-r from-gray-700 to-gray-800 hover:from-gray-600 hover:to-gray-700 text-white font-semibold rounded-xl transition-all duration-200 border border-gray-600 flex items-center justify-center gap-2 group"
                >
                  <svg className="w-5 h-5 text-gray-400 group-hover:text-gray-300 transition-colors" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M17 16l4-4m0 0l-4-4m4 4H7m6 4v1a3 3 0 01-3 3H6a3 3 0 01-3-3V7a3 3 0 013-3h4a3 3 0 013 3v1" />
                  </svg>
                  {t("logout")}
                </button>
                
                {/* In-app customer service remains available for frozen accounts. */}
                <button
                  onClick={() => {
                    navigate('/customer-service');
                  }}
                  className="w-full py-3 bg-gradient-to-r from-[#0088cc] to-[#006699] hover:from-[#0099dd] hover:to-[#0077aa] text-white font-semibold rounded-xl transition-all duration-200 shadow-lg shadow-blue-500/20 flex items-center justify-center gap-2 group"
                >
                  <svg className="w-5 h-5" viewBox="0 0 24 24" fill="currentColor">
                    <path d="M12 2C6.48 2 2 6.48 2 12s4.48 10 10 10 10-4.48 10-10S17.52 2 12 2zm4.64 6.8c-.15 1.58-.8 5.42-1.13 7.19-.14.75-.42 1-.68 1.03-.58.05-1.02-.38-1.58-.75-.88-.58-1.38-.94-2.23-1.5-.99-.66-.35-1.02.22-1.61.15-.15 2.71-2.48 2.76-2.69.01-.03.01-.14-.07-.2-.08-.06-.19-.04-.27-.02-.12.02-2.01 1.28-2.84 1.81-.3.19-.57.28-.82.28-.27 0-.53-.1-.78-.19-.33-.13-.76-.29-1.1-.45-.45-.19-.4-.57.09-.84.87-.53 1.94-1.11 2.95-1.68 1.4-.8 2.84-1.5 4.27-2.21.41-.2.83-.34 1.24-.34.29 0 .58.06.82.19.24.13.4.33.44.6.04.27.01.58-.04.93z"/>
                  </svg>
                  {t("contact_customer_service")}
                </button>
                
                <p className="text-center text-xs text-gray-500 mt-3">
                  {t("freeze_contact_note")}
                </p>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Asked once, on the first login only (the server remembers the answer) */}
      <PushPrompt enabled={game.isAuthenticated && !!game.user && location.pathname!=='/customer-service'} userId={game.user?.user_id} t={t} />

      {/* Main content with blur when frozen */}
      <div inert={panelOpen} aria-hidden={panelOpen || undefined} className={`legacy-shell fixed inset-0 text-white transition-all duration-300 ${showFreezeModal && location.pathname!=='/customer-service' ? 'blur-sm pointer-events-none' : ''}`}>
        <div className="relative z-10 h-screen flex flex-col overflow-hidden bg-gradient-to-br from-[var(--bg-primary)] via-[var(--bg-secondary)] to-[var(--bg-tertiary)]">
          <TickerBar ticker={game.ticker} />
          <Header
            isMuted={isMuted}
            setIsMuted={setIsMuted}
            game={game}
          />
          {location.pathname !== "/" && <BackHome/>}
          <Suspense fallback={<PageLoading/>}>
          <main id="main-content" key={location.pathname} className="route-fade flex-1 min-h-0 flex flex-col" tabIndex={-1}>
          <Outlet context={{
            game,
            gameHistory: EMPTY_HISTORY,
            isMuted,
            isFullscreen,
            countdown: STATIC_COUNTDOWN,
            viewerCount: STATIC_VIEWERS,
            isSpinning: false,
            setIsFullscreen,
          }} />
          </main>
          </Suspense>
        </div>
      </div>
      {panelOpen && <NotificationDrawer game={game}/>}
      <NotificationToast userId={game.user?.user_id} panelOpen={panelOpen}/>
    </>
  );
};

export default Commoner;
