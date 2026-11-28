import AppImage from './appImage';
import {wholeKyat} from '../i18n';
import {useSupportUnread} from '../hooks/useSupportChat';
import {muteLivePlayers} from "../utils/liveAudio";
import VipBadge from "./vipBadge";
import NavigationMenu from "./navigationMenu";
import {HeaderHelpLinks} from "./headerTools";
import {useMenuTransition} from "../hooks/useMenuTransition";
import { useLanguage, translate } from '../i18n';

import { useEffect, useState, useRef } from "react";
import {
  FaBell,
  FaBars,
  FaTimes,
  FaCoins,
  FaVolumeUp,
  FaVolumeMute,
  FaSync,
  FaGlobe,
} from "react-icons/fa";
import {openNotifications} from "../utils/notificationNavigation";
import { useNavigate } from "react-router-dom";
import { useGame } from "../hooks/useGame";


const MUTE_STORAGE_KEY = "animal_draw_muted";


type Language = "ch" | "my";


interface HeaderProps {
  isMuted: boolean;
  setIsMuted: (value: boolean) => void;
  game: ReturnType<typeof useGame>;
}

const Header = ({ isMuted, setIsMuted, game }: HeaderProps) => {
  const{open:menuOpen,mounted:menuMounted,toggleMenu:toggleMainMenu,closeMenu}=useMenuTransition(240);
  
  const{open:showLanguageMenu,mounted:languageMenuMounted,toggleMenu:toggleLanguagePopover,closeMenu:closeLanguageMenu}=useMenuTransition(200);
  const isChangingLanguage = false;
  const menuRef = useRef<HTMLDivElement>(null);
  const languageMenuRef = useRef<HTMLDivElement>(null);
  const navigate = useNavigate();

  const [language, setLanguage] = useLanguage();

  const t = (key: string): string => {
    return translate(key, language);
  };

  const unreadCount = game.unreadNotificationCount || 0;
  const supportUnread=useSupportUnread(game.user?.user_id);

  useEffect(() => {
    localStorage.setItem("language", language);
  }, [language]);

  useEffect(() => {
    const saved = localStorage.getItem(MUTE_STORAGE_KEY);
    if (saved !== null) {
      const savedMuted = saved === "true";
      if (savedMuted !== isMuted) {
        setIsMuted(savedMuted);
      }
    }
  }, [isMuted, setIsMuted]);

  const handleMuteToggle = () => {
    const next = !isMuted;
    localStorage.setItem(MUTE_STORAGE_KEY, String(next));
    setIsMuted(next);
    muteLivePlayers(next);
  };

  // Soft refresh: re-fetch live data in place (the stream, socket and page state stay untouched)
  const [isRefreshing, setIsRefreshing] = useState(false);
  const handleReloadPage = async () => {
    if (isRefreshing) return;
    setIsRefreshing(true);
    const startedAt = Date.now();
    try {
      await Promise.allSettled([
        game.refreshDrawing?.(),
        game.refreshDrawingHistory?.(),
        game.refreshBets?.(),
        game.refreshCurrentDrawingBets?.(),
        game.refreshPrivateNotifications?.(),
      ]);
      game.refreshBalance?.();
    } finally {
      // keep the spinner visible long enough to be noticed
      window.setTimeout(() => setIsRefreshing(false), Math.max(0, 600 - (Date.now() - startedAt)));
    }
  };

  useEffect(() => {
    if (game.user) {
      game.refreshPrivateNotifications();
    }
  }, [game.user]);

  useEffect(() => {
    if (game.user?.user_id) {
      game.refreshPrivateNotifications();
    }
  }, [game.user?.user_id]);

  useEffect(() => {
    if (!game.user) return;
    const interval = setInterval(() => {
      if (game.user) {
        game.refreshPrivateNotifications();
      }
    }, 30000);

    return () => {
      clearInterval(interval);
    };
  }, [game.user]);

  useEffect(() => {
    const handleClickOutside = (event: MouseEvent) => {
      if (menuRef.current && !menuRef.current.contains(event.target as Node)) {
        closeMenu();
      }
    };
    document.addEventListener("mousedown", handleClickOutside);
    return () => document.removeEventListener("mousedown", handleClickOutside);
  }, []);

  useEffect(() => {
    const handleClickOutsideLanguage = (event: MouseEvent) => {
      if (languageMenuRef.current && !languageMenuRef.current.contains(event.target as Node)) {
        closeLanguageMenu();
      }
    };
    document.addEventListener("mousedown", handleClickOutsideLanguage);
    return () => document.removeEventListener("mousedown", handleClickOutsideLanguage);
  }, []);

  useEffect(() => {
    if (menuOpen && game.user) {
      game.refreshPrivateNotifications();
    }
  }, [menuOpen, game.user]);

  

  

  useEffect(() => {
    if (!menuMounted && !languageMenuMounted) return;
    const handleEscape = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        if(menuMounted){closeMenu();menuRef.current?.querySelector<HTMLButtonElement>('button[aria-controls="account-navigation"]')?.focus()}
        else{closeLanguageMenu();languageMenuRef.current?.querySelector<HTMLButtonElement>('button')?.focus()}
      }
    };
    document.addEventListener("keydown", handleEscape);
    return () => document.removeEventListener("keydown", handleEscape);
  }, [menuMounted,languageMenuMounted,closeMenu,closeLanguageMenu]);

  const toggleMenu = () => {closeLanguageMenu();toggleMainMenu()};
  const toggleLanguageMenu = () => {closeMenu();toggleLanguagePopover()};

  const handleMenuItemClick = (action: string) => {
    if (action === "/notifications") openNotifications();
    else navigate(action);
    closeMenu();
  };

  const handleLanguageChange = (lang: Language) => { setLanguage(lang); closeLanguageMenu(); closeMenu(); };

  return (
    <>
      <header className="sticky top-0 z-50 h-14 sm:h-16 w-full flex items-center justify-between gap-2 px-2 min-[361px]:px-3 sm:px-6 
bg-gradient-to-r from-[#000000] via-[#000000] to-[#000000] 
border-b border-[var(--gold)]/30 py-2 sm:py-3">
        <div data-header-identity className="flex min-w-0 flex-1 items-center gap-1.5 sm:gap-3">
          <button type="button" aria-label={t('lobby')} onClick={()=>handleMenuItemClick('/')} className="relative flex h-10 w-10 shrink-0 items-center justify-center overflow-hidden rounded-full max-[360px]:h-8 max-[360px]:w-8 sm:h-12 sm:w-12"><AppImage data-brand-logo loading="eager" decoding="async" src={t('logo_src').replace('.webp','-96.webp')} srcSet={`${t('logo_src').replace('.webp','-96.webp')} 96w, ${t('logo_src').replace('.webp','-192.webp')} 192w`} sizes="(min-width:640px) 48px, 40px" alt="" className="h-full w-full object-cover"/></button>
          {game.user&&<button data-header-balance type="button" onClick={()=>handleMenuItemClick('/recharge')} aria-label={`${t('balance')}: ${wholeKyat(game.user.balance)} ${t('balance_unit')}`} title={`${wholeKyat(game.user.balance)} ${t('balance_unit')}`} className="flex min-h-9 min-w-0 items-center gap-1 rounded-lg border border-[var(--gold)]/35 bg-[var(--casino-green)] px-1.5 py-1 text-[10px] text-white sm:px-3 sm:text-xs"><FaCoins aria-hidden="true" className="shrink-0 text-[var(--gold)] max-[360px]:hidden"/><span className="truncate font-bold"><span className="hidden md:inline">{t('balance')} : </span>{wholeKyat(game.user.balance)} {t('balance_unit')}</span></button>}
        </div>

        <div className="relative flex shrink-0 items-center gap-1 sm:gap-3" ref={menuRef}>
          <div data-header-language className="language-control relative shrink-0" ref={languageMenuRef}>
            <button
              onClick={toggleLanguageMenu}
              disabled={isChangingLanguage}
              className={`hit-area 
                flex items-center justify-center gap-1.5 px-2 py-1.5 rounded-full 
                backdrop-blur-sm bg-white/10
                border border-white/30
                shadow-lg shadow-black/30
                hover:bg-white/20 hover:border-white/50
                active:scale-95
                transition-all duration-200
                text-xs font-medium
                disabled:opacity-50 disabled:cursor-not-allowed
              `}
              title={t("select_language")} aria-label={t("select_language")} aria-expanded={showLanguageMenu} aria-haspopup="true"
            >
              {isChangingLanguage ? (
                <div className="w-3 h-3 border-2 border-[var(--gold)] border-t-transparent rounded-full animate-spin" />
              ) : (
                <FaGlobe size={11} className="text-[var(--gold)]" />
              )}
              <span className="text-white/80">{language === "ch" ? "中文" : "မြန်မာ"}</span>
            </button>

            {languageMenuMounted && (
              <div
                className={`
                  absolute right-0 top-full mt-2 w-36 rounded-xl bg-[#12110e] border border-[var(--gold)]/30 
                  backdrop-blur-sm overflow-hidden z-[100] shadow-xl
                  origin-top-right transition-[opacity,transform,translate,scale] duration-200 will-change-[opacity,transform,translate,scale]
                  ${showLanguageMenu ? "opacity-100 scale-100 translate-y-0" : "opacity-0 scale-95 -translate-y-1 pointer-events-none"}
                `}
                style={{ transitionTimingFunction: "cubic-bezier(0.22, 1, 0.36, 1)" }}
              >
                <button
                  onClick={() => handleLanguageChange("ch")}
                  className={`min-h-11 w-full px-3 py-2 text-left text-xs font-bold transition hover:bg-[var(--gold)]/15 ${language === "ch" ? "text-[var(--gold)]" : "text-white/70"}`}
                >
                  中文
                </button>
                <button
                  onClick={() => handleLanguageChange("my")}
                  className={`min-h-11 w-full px-3 py-2 text-left text-xs font-bold transition hover:bg-[var(--gold)]/15 ${language === "my" ? "text-[var(--gold)]" : "text-white/70"}`}
                >
                  မြန်မာ
                </button>
              </div>
            )}
          </div>

          <button
            onClick={handleReloadPage}
            className={`hit-area 
              hidden sm:flex items-center justify-center w-8 h-8 rounded-full 
              backdrop-blur-sm bg-white/10
              border border-white/30
              shadow-lg shadow-black/30
              hover:bg-white/20 hover:border-white/50
              hover:shadow-xl hover:shadow-black/40
              active:scale-95
              transition-all duration-200
            `}
            title={t("refresh")} aria-label={t("refresh")}
          >
            <FaSync size={12} className={`text-amber-400 ${isRefreshing ? "animate-spin" : ""}`} />
          </button>

          <button
            onClick={handleMuteToggle}
            className={`hit-area 
              hidden sm:flex items-center justify-center sm:w-8 sm:h-8 rounded-full border transition-all duration-300
              ${
                isMuted
                  ? "border-white/20 text-white/30 hover:border-white/40 hover:text-white/50"
                  : "border-[var(--gold)]/50 text-[var(--gold)] hover:border-[var(--gold)] hover:text-[var(--gold)]"
              }
            `}
            title={isMuted ? t("unmute") : t("mute")} aria-label={isMuted ? t("unmute") : t("mute")}
          >
            {isMuted ? <FaVolumeMute size={13} /> : <FaVolumeUp size={13} />}
          </button>

          {game.user&&<button type="button" data-notification-bell onClick={()=>{closeMenu();closeLanguageMenu();openNotifications();}} aria-label={`${t('notifications')}: ${game.totalUnreadCount || 0}`} className="relative flex h-11 w-11 shrink-0 items-center justify-center rounded-xl border border-[var(--gold)]/30 text-[var(--gold)] hover:bg-[var(--gold)]/10"><FaBell aria-hidden="true"/>{game.totalUnreadCount>0&&<span className="absolute -right-1 -top-1 flex h-5 min-w-5 items-center justify-center rounded-full bg-[var(--gold)] px-1 text-[10px] font-bold text-black">{game.totalUnreadCount>99?'99+':game.totalUnreadCount}</span>}</button>}
          {game.user&&<span className="hidden min-[400px]:inline-flex"><VipBadge imageOnly headerOnly level={game.user.vip_level}/></span>}
          <button type="button" aria-label={translate("ui_account_menu")} aria-expanded={menuOpen} aria-controls="account-navigation" onClick={toggleMenu} className={`relative flex h-11 w-11 shrink-0 items-center justify-center rounded-xl border transition-colors ${menuOpen?'border-[var(--gold)] bg-[var(--gold)]/15':'border-[var(--gold)]/30 bg-[var(--gold)]/5 hover:bg-[var(--gold)]/10'}`}>{menuOpen?<FaTimes aria-hidden="true" className="text-base text-[var(--gold)]"/>:<FaBars aria-hidden="true" className="text-base text-[var(--gold)]"/>}{(unreadCount+supportUnread)>0&&<span className="absolute -right-1 -top-1 h-2.5 w-2.5 rounded-full border-2 border-black bg-red-500"/>}</button>

          {menuMounted && <NavigationMenu id="account-navigation" open={menuOpen} language={language} account={game.user ? {name:game.user.username,userId:game.user.user_id,vipLevel:game.user.vip_level,balance:game.user.balance??0}:undefined} unread={unreadCount} supportUnread={supportUnread} vipTick={game.vipTick} walletTick={game.walletTick} muted={isMuted} onClose={closeMenu} onNavigate={handleMenuItemClick} onMute={handleMuteToggle} />}
        </div>
      </header>
      {!game.user && <HeaderHelpLinks />}
    </>
  );
};

export default Header;
