import {muteLivePlayers} from "../utils/liveAudio";
import NavigationMenu from "./navigationMenu";
import {HeaderHelpLinks} from "./headerTools";
import {useMenuTransition} from "../hooks/useMenuTransition";
import { useLanguage, translate } from '../i18n';

// import { useEffect, useState, useRef } from "react";
// import {
//   FaHeadset,
//   FaHome,
//   FaBars,
//   FaTimes,
//   FaVolumeUp,
//   FaVolumeMute,
//   FaSync,
//   FaGlobe,
//   FaGamepad,
// } from "react-icons/fa";
// import { useNavigate } from "react-router-dom";

// import chTranslations from "../locales/ch.json";
// import myTranslations from "../locales/my.json";

// const MUTE_STORAGE_KEY = "animal_draw_muted";
// const API_BASE_URL = TEST_API_BASE;

// type Language = "ch" | "my";

// const translations = {
//   ch: chTranslations,
//   my: myTranslations,
// };

// interface HeaderProps {
//   isMuted: boolean;
//   setIsMuted: (value: boolean) => void;
//   onOpenLogin?: () => void;
//   onOpenRegister?: () => void;
// }

// const HeaderPreview = ({ isMuted, setIsMuted, onOpenLogin, onOpenRegister }: HeaderProps) => {
//   const [menuOpen, setMenuOpen] = useState(false);
//   const [menuMounted, setMenuMounted] = useState(false);
//   const [showLanguageMenu, setShowLanguageMenu] = useState(false);
//   const [languageMenuMounted, setLanguageMenuMounted] = useState(false);
//   const isChangingLanguage = false;
//   const menuRef = useRef<HTMLDivElement>(null);
//   const languageMenuRef = useRef<HTMLDivElement>(null);
//   const navigate = useNavigate();
//   const [language, setLanguage] = useState<Language>(() => {
//     const saved = localStorage.getItem("language") as Language;
//     return saved === "ch" || saved === "my" ? saved : "my";
//   });

//   const t = (key: string): string => {
//     return translations[language][key as keyof typeof translations[typeof language]] || key;
//   };

//   useEffect(() => {
//     localStorage.setItem("language", language);
//   }, [language]);

//   useEffect(() => {
//     const saved = localStorage.getItem(MUTE_STORAGE_KEY);
//     if (saved !== null) {
//       const savedMuted = saved === "true";
//       if (savedMuted !== isMuted) {
//         setIsMuted(savedMuted);
//       }
//     }
//   }, [isMuted, setIsMuted]);

//   const handleMuteToggle = () => {
//     const next = !isMuted;
//     localStorage.setItem(MUTE_STORAGE_KEY, String(next));
//     setIsMuted(next);
//   };

//   const [isRefreshing, setIsRefreshing] = useState(false);
//   const handleReloadPage = async () => {
//     if (isRefreshing) return;
//     setIsRefreshing(true);
//     // Preview components own their data hooks, so tell them to re-fetch (no page reload)
//     window.dispatchEvent(new Event("app:soft-refresh"));
//     window.setTimeout(() => setIsRefreshing(false), 600);
//   };

//   useEffect(() => {
//     const handleClickOutside = (event: MouseEvent) => {
//       if (menuRef.current && !menuRef.current.contains(event.target as Node)) {
//         closeMenu();
//       }
//     };
//     document.addEventListener("mousedown", handleClickOutside);
//     return () => document.removeEventListener("mousedown", handleClickOutside);
//   }, []);

//   useEffect(() => {
//     const handleClickOutsideLanguage = (event: MouseEvent) => {
//       if (languageMenuRef.current && !languageMenuRef.current.contains(event.target as Node)) {
//         closeLanguageMenu();
//       }
//     };
//     document.addEventListener("mousedown", handleClickOutsideLanguage);
//     return () => document.removeEventListener("mousedown", handleClickOutsideLanguage);
//   }, []);

//   const openMenu = () => {
//     setMenuMounted(true);
//     requestAnimationFrame(() => requestAnimationFrame(() => setMenuOpen(true)));
//   };

//   const closeMenu = () => {
//     setMenuOpen(false);
//     window.setTimeout(() => setMenuMounted(false), 220);
//   };

//   const toggleMenu = () => {
//     if (menuOpen) {
//       closeMenu();
//     } else {
//       openMenu();
//     }
//   };

//   const toggleLanguageMenu = () => {
//     if (showLanguageMenu) {
//       closeLanguageMenu();
//     } else {
//       openLanguageMenu();
//     }
//   };

//   const handleMenuItemClick = (action: string) => {
//     navigate(action);
//     closeMenu();
//   };

//   const handleLanguageChange = async (lang: Language) => {
//     if (isChangingLanguage) return;
//     setIsChangingLanguage(true);

//     const token = localStorage.getItem("token");

//     if (token) {
//       try {
//         const response = await fetch(`${API_BASE_URL}/user/change-language`, {
//           method: "POST",
//           headers: {
//             "Content-Type": "application/json",
//             "Authorization": `Bearer ${token}`,
//           },
//           body: JSON.stringify({ language: lang }),
//           credentials: "include",
//         });

//         const data = await response.json();

//         if (data.success) {
//           if (data.token) {
//             localStorage.setItem("token", data.token);
//           }
//           setLanguage(lang);
//           localStorage.setItem("language", lang);
//           window.location.reload();
//         } else {
//           setLanguage(lang);
//           localStorage.setItem("language", lang);
//           window.location.reload();
//         }
//       } catch (error) {
//         console.error("Failed to change language on server:", error);
//         setLanguage(lang);
//         localStorage.setItem("language", lang);
//         // window.location.reload();
//       }
//     } else {
//       setLanguage(lang);
//       localStorage.setItem("language", lang);
//       // window.location.reload();
//     }

//     closeLanguageMenu();
//     setIsChangingLanguage(false);
//   };

//   return (
//     <>
//       <header className="app-header sticky top-0 z-50 shrink-0 h-14 sm:h-16 w-full flex items-center justify-between gap-2 px-3 sm:px-6 
// bg-gradient-to-r from-[#000000] via-[#000000] to-[#000000] 
// border-b border-[var(--gold)]/30 py-2 sm:py-3">
//         <div
//           className="flex items-center gap-2.5 sm:gap-4 cursor-pointer min-w-0"
//           onClick={() => handleMenuItemClick("/preview")}
//         >
//           <div className="relative h-10 w-10 sm:h-12 sm:w-12 shrink-0 border-2 border-[var(--gold)] flex items-center justify-center rounded-full overflow-hidden shadow-[0_0_8px_rgba(212,175,55,0.4)]">
//             <img data-brand-logo loading="lazy" decoding="async"
//      src={t("logo_src").replace(".webp","-96.webp")} srcSet={`${t("logo_src").replace(".webp","-96.webp")} 96w, ${t("logo_src").replace(".webp","-192.webp")} 192w`} sizes="56px"
//   alt={t("brand_name")}
//               className="w-full h-full object-contain p-1"
//             />
//           </div>

//           <div className="brand-copy flex flex-col min-w-0">
//             <h2 className="text-sm sm:text-lg font-black tracking-tighter text-white truncate">
//                       {t("brand_name")}
//               <span className="text-[var(--gold)]">{language === "ch" ? "" : t("brand_suffix")}</span>
//             </h2>
//             <div className="flex items-center gap-2">
//               <span className="flex h-2 w-2 relative">
//                 <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-green-500 opacity-75" />
//                 <span className="relative inline-flex rounded-full h-2 w-2 bg-green-600" />
//               </span>
//               <span className="text-[10px] text-gray-400 font-bold tracking-widest uppercase">
//                 {t("live")}
//               </span>
//             </div>
//           </div>
//         </div>

//         <div className="flex min-w-0 flex-1 items-center justify-end gap-1.5 sm:gap-3 relative" ref={menuRef}>
//           <button
//   onClick={() => {
//     onOpenLogin?.();
//   }}
//   className="
//     flex items-center justify-center px-3 py-2 sm:py-1 rounded-md sm:rounded-sm
//     bg-gradient-to-r from-[var(--gold)] to-[var(--gold-dim)]
//     text-[var(--casino-dark-red)] font-bold text-xs
//     border border-[var(--gold)]/30
//     shadow-lg shadow-black/30
//     hover:scale-105 hover:shadow-xl
//     active:scale-95
//     transition-all duration-200
//     whitespace-nowrap
//   "
// >
//   {t("login")}
// </button>
//           <div className="language-control relative" ref={languageMenuRef}>
//             <button
//               onClick={toggleLanguageMenu}
//               disabled={isChangingLanguage}
//               className={`hit-area 
//                 flex items-center justify-center gap-1.5 px-2 py-1.5 rounded-full 
//                 backdrop-blur-sm bg-white/10
//                 border border-white/30
//                 shadow-lg shadow-black/30
//                 hover:bg-white/20 hover:border-white/50
//                 active:scale-95
//                 transition-all duration-200
//                 text-xs font-medium
//                 disabled:opacity-50 disabled:cursor-not-allowed
//               `}
//               title={t("select_language")} aria-label={t("select_language")} aria-expanded={showLanguageMenu} aria-haspopup="true"
//             >
//               {isChangingLanguage ? (
//                 <div className="w-3 h-3 border-2 border-[var(--gold)] border-t-transparent rounded-full animate-spin" />
//               ) : (
//                 <FaGlobe size={11} className="text-[var(--gold)]" />
//               )}
//               <span className="text-white/80">{language === "ch" ? "中文" : "မြန်မာ"}</span>
//             </button>

//             {languageMenuMounted && (
//               <div
//                 className={`
//                   absolute right-0 top-full mt-2 w-36 rounded-xl bg-[#12110e] border border-[var(--gold)]/30 
//                   backdrop-blur-sm overflow-hidden z-[100] shadow-xl
//                   origin-top-right transition-all duration-200 ease-out
//                   ${showLanguageMenu ? "opacity-100 scale-100 translate-y-0" : "opacity-0 scale-95 -translate-y-1 pointer-events-none"}
//                 `}
//               >
//                 <button
//                   onClick={() => handleLanguageChange("ch")}
//                   className={`min-h-11 w-full px-3 py-2 text-left text-xs font-bold transition hover:bg-[var(--gold)]/15 ${language === "ch" ? "text-[var(--gold)]" : "text-white/70"}`}
//                 >
//                   中文
//                 </button>
//                 <button
//                   onClick={() => handleLanguageChange("my")}
//                   className={`min-h-11 w-full px-3 py-2 text-left text-xs font-bold transition hover:bg-[var(--gold)]/15 ${language === "my" ? "text-[var(--gold)]" : "text-white/70"}`}
//                 >
//                   မြန်မာ
//                 </button>
//               </div>
//             )}
//           </div>



//           <button
//             onClick={handleReloadPage}
//             className={`hit-area 
//               hidden sm:flex items-center justify-center w-8 h-8 sm:w-9 sm:h-9 rounded-full 
//               backdrop-blur-sm bg-white/10
//               border border-white/30
//               shadow-lg shadow-black/30
//               hover:bg-white/20 hover:border-white/50
//               hover:shadow-xl hover:shadow-black/40
//               active:scale-95
//               transition-all duration-200
//             `}
//             title={t("refresh")} aria-label={t("refresh")}
//           >
//             <FaSync size={12} className={`text-amber-400 ${isRefreshing ? "animate-spin" : ""}`} />
//           </button>

//           <button
//             onClick={handleMuteToggle}
//             className={`hit-area 
//               hidden sm:flex items-center justify-center sm:w-9 sm:h-9 rounded-full border transition-all duration-300
//               ${
//                 isMuted
//                   ? "border-white/20 text-white/30 hover:border-white/40 hover:text-white/50"
//                   : "border-[var(--gold)]/50 text-[var(--gold)] hover:border-[var(--gold)] hover:text-[var(--gold)]"
//               }
//             `}
//             title={isMuted ? t("unmute") : t("mute")} aria-label={isMuted ? t("unmute") : t("mute")}
//           >
//             {isMuted ? <FaVolumeMute size={13} /> : <FaVolumeUp size={13} />}
//           </button>

//           <button
//             aria-label="မီနူး" aria-expanded={menuOpen}
//             onClick={toggleMenu}
//             className={`
//               relative flex items-center justify-center w-10 h-10 sm:w-11 sm:h-11 rounded-full cursor-pointer select-none
//               border transition-all duration-300
//               ${menuOpen
//                 ? "border-[var(--gold)] bg-[var(--gold)]/10 rotate-90"
//                 : "border-white/10 hover:border-[var(--gold)]/50 bg-white/5 rotate-0"
//               }
//             `}
//           >
//             <FaBars
//               className={`absolute text-[var(--gold)] text-lg sm:text-xl transition-all duration-300 ${
//                 menuOpen ? "opacity-0 scale-50 rotate-180" : "opacity-100 scale-100 rotate-0"
//               }`}
//             />
//             <FaTimes
//               className={`absolute text-white text-lg sm:text-xl transition-all duration-300 ${
//                 menuOpen ? "opacity-100 scale-100 rotate-0" : "opacity-0 scale-50 -rotate-180"
//               }`}
//             />
//           </button>

//           {menuMounted && (
//             <div
//               className={`fixed inset-x-0 bottom-0 top-[calc(var(--test-notice-height)+3.5rem)] z-[9998] bg-black/60 sm:hidden transition-opacity duration-200 ${
//                 menuOpen ? "opacity-100" : "opacity-0 pointer-events-none"
//               }`}
//               onClick={closeMenu}
//               aria-hidden="true"
//             />
//           )}

//           {menuMounted && (
//             <div
//               className={`
//                 fixed top-[calc(var(--test-notice-height)+3.5rem)] bottom-0 right-0 w-[88vw] max-w-sm overflow-y-auto overscroll-contain pb-[max(1rem,env(safe-area-inset-bottom))] rounded-l-2xl sm:absolute sm:inset-x-auto sm:bottom-auto sm:top-full sm:mt-3 sm:w-72 sm:max-w-none sm:max-h-none sm:overflow-hidden sm:pb-0 sm:rounded-xl border border-[var(--gold)]/30 py-2 
//                 bg-[#0a0a0a] z-[9999] shadow-2xl
//                 origin-top-right transition-[opacity,transform,translate,scale] duration-200 ease-out
//                 ${menuOpen ? "opacity-100 translate-x-0 sm:scale-100 sm:translate-y-0" : "opacity-0 translate-x-full sm:translate-x-0 sm:scale-95 sm:-translate-y-2 pointer-events-none"}
//               `}
//             >
//               <div className="px-4 py-3 border-b border-[var(--gold)]/20 bg-[var(--gold)]/5">
//                 <div className="mt-2 flex gap-2">
//                   <button
//                     onClick={() => {
//                       closeMenu();
//                       onOpenRegister?.();
//                     }}
//                     className="flex-1 py-1.5 px-2 rounded bg-gradient-to-b from-[var(--gold)] to-[var(--gold-dim)] text-[var(--casino-dark-red)] font-black text-[10px] uppercase tracking-wider transition hover:scale-[1.02]"
//                   >
//                 {t("register_btn")}
//                   </button>
//                   <button
//                     onClick={() => {
//                       closeMenu();
//                       onOpenLogin?.();
//                     }}
//                     className="flex-1 py-1.5 px-2 rounded border border-[var(--gold)]/30 text-[var(--gold)] font-black text-[10px] uppercase tracking-wider transition hover:bg-[var(--gold)]/10"
//                   >
//                     {t("login")}
//                   </button>
//                 </div>
//               </div>

//               {/* Phones: settings card (sound, language, refresh) */}
//               <div className="sm:hidden px-3 py-3 border-b border-white/5">
//                 <div className="rounded-xl bg-white/[0.04] border border-white/10 divide-y divide-white/5 overflow-hidden">
//                   <button
//                     onClick={handleMuteToggle}
//                     role="switch"
//                     aria-checked={!isMuted}
//                     aria-label={isMuted ? t("unmute") : t("mute")}
//                     className="w-full flex items-center gap-3 px-3 min-h-14 text-left active:bg-white/5 transition-colors"
//                   >
//                     <span
//                       className={`w-9 h-9 shrink-0 flex items-center justify-center rounded-full border transition-colors ${
//                         isMuted ? "border-white/20 text-white/40" : "border-[var(--gold)]/60 text-[var(--gold)]"
//                       }`}
//                     >
//                       {isMuted ? <FaVolumeMute size={14} /> : <FaVolumeUp size={14} />}
//                     </span>
//                     <span className="flex-1 text-sm font-semibold text-gray-200">{isMuted ? t("unmute") : t("mute")}</span>
//                     <span
//                       className={`relative w-11 h-6 shrink-0 rounded-full transition-colors duration-200 ${
//                         isMuted ? "bg-white/15" : "bg-[var(--gold)]"
//                       }`}
//                       aria-hidden="true"
//                     >
//                       <span
//                         className={`absolute top-0.5 left-0.5 w-5 h-5 rounded-full bg-white shadow transition-transform duration-200 ${
//                           isMuted ? "translate-x-0" : "translate-x-5"
//                         }`}
//                       />
//                     </span>
//                   </button>

//                   <div className="flex items-center gap-3 px-3 py-2.5" role="group" aria-label={t("select_language")}>
//                     <span className="w-9 h-9 shrink-0 flex items-center justify-center rounded-full border border-white/20 text-[var(--gold)]">
//                       <FaGlobe size={14} />
//                     </span>
//                     <div className="flex-1 flex items-center rounded-lg bg-black/40 p-0.5">
//                       <button
//                         onClick={() => handleLanguageChange("ch")}
//                         disabled={isChangingLanguage}
//                         aria-pressed={language === "ch"}
//                         className={`flex-1 min-h-10 rounded-md text-xs font-bold transition-colors ${
//                           language === "ch" ? "bg-[var(--gold)] text-black" : "text-white/70 active:bg-white/10"
//                         }`}
//                       >
//                         中文
//                       </button>
//                       <button
//                         onClick={() => handleLanguageChange("my")}
//                         disabled={isChangingLanguage}
//                         aria-pressed={language === "my"}
//                         className={`flex-1 min-h-10 rounded-md text-xs font-bold transition-colors ${
//                           language === "my" ? "bg-[var(--gold)] text-black" : "text-white/70 active:bg-white/10"
//                         }`}
//                       >
//                         မြန်မာ
//                       </button>
//                     </div>
//                   </div>

//                   <button
//                     onClick={handleReloadPage}
//                     className="w-full flex items-center gap-3 px-3 min-h-14 text-left active:bg-white/5 transition-colors"
//                   >
//                     <span className="w-9 h-9 shrink-0 flex items-center justify-center rounded-full border border-white/20">
//                       <FaSync size={13} className={`text-amber-400 ${isRefreshing ? "animate-spin" : ""}`} />
//                     </span>
//                     <span className="flex-1 text-sm font-semibold text-gray-200">{t("refresh")}</span>
//                   </button>
//                 </div>
//               </div>

//               <MenuItem
//                 icon={<FaHome />}
//                 label={t("lobby")}
//                 onClick={() => handleMenuItemClick("/preview")}
//               />

//               <MenuItem
//                 icon={<FaGamepad />}
//                 label={t("how_to_play_header")}
//                 onClick={() => handleMenuItemClick("/preview/how-to-play-preview")}
//               />

//               <div className="border-t border-white/5 my-1"></div>

//               <MenuItem
//                 icon={<FaHeadset />}
//                 label={t("customer_service")}
//                 onClick={() => handleMenuItemClick("/preview/customer-service-preview")}
//               />
//             </div>
//           )}
//         </div>
//       </header>
//     </>
//   );
// };

// interface MenuItemProps {
//   icon: React.ReactNode;
//   label: string;
//   badge?: number;
//   onClick?: () => void;
//   className?: string;
// }

// const MenuItem = ({
//   icon,
//   label,
//   badge,
//   onClick,
//   className = "",
// }: MenuItemProps) => (
//   <button
//     onClick={onClick}
//     className={`w-full flex items-center gap-3 px-4 py-3 text-sm text-gray-300 hover:bg-[var(--casino-green-light)] hover:text-[var(--gold)] transition-all group ${className}`}
//   >
//     <span className="group-hover:text-[var(--gold)]">{icon}</span>
//     <span className="flex-1 text-left font-semibold">{label}</span>
//     {badge && badge > 0 && (
//       <span className="bg-red-500 text-white text-[10px] font-bold px-1.5 py-0.5 rounded-full min-w-[20px] text-center">
//         {badge > 99 ? "99+" : badge}
//       </span>
//     )}
//   </button>
// );

// export default HeaderPreview;
import { useEffect, useState, useRef } from "react";
import {
  FaBars,
  FaTimes,
  FaVolumeUp,
  FaVolumeMute,
  FaSync,
  FaGlobe,
} from "react-icons/fa";
import { useNavigate } from "react-router-dom";


const MUTE_STORAGE_KEY = "animal_draw_muted";


type Language = "ch" | "my";


interface HeaderProps {
  isMuted: boolean;
  setIsMuted: (value: boolean) => void;
  onOpenLogin?: () => void;
  onOpenRegister?: () => void;
}

const HeaderPreview = ({ isMuted, setIsMuted, onOpenLogin, onOpenRegister }: HeaderProps) => {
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

  const [isRefreshing, setIsRefreshing] = useState(false);
  const handleReloadPage = async () => {
    if (isRefreshing) return;
    setIsRefreshing(true);
    // Preview components own their data hooks, so tell them to re-fetch (no page reload)
    window.dispatchEvent(new Event("app:soft-refresh"));
    window.setTimeout(() => setIsRefreshing(false), 600);
  };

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
    if (!menuMounted && !languageMenuMounted) return;
    const handleEscape = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        if(menuMounted){closeMenu();menuRef.current?.querySelector<HTMLButtonElement>('button[aria-controls="guest-navigation"]')?.focus()}
        else{closeLanguageMenu();languageMenuRef.current?.querySelector<HTMLButtonElement>('button')?.focus()}
      }
    };
    document.addEventListener("keydown", handleEscape);
    return () => document.removeEventListener("keydown", handleEscape);
  }, [menuMounted,languageMenuMounted,closeMenu,closeLanguageMenu]);

  const toggleMenu = () => {closeLanguageMenu();toggleMainMenu()};
  const toggleLanguageMenu = () => {closeMenu();toggleLanguagePopover()};

  const handleMenuItemClick = (action: string) => {
    navigate(action);
    closeMenu();
  };

  const handleLanguageChange = (lang: Language) => { setLanguage(lang); closeLanguageMenu(); closeMenu(); };

  return (
    <>
      <header className="sticky top-0 z-50 h-14 sm:h-16 w-full flex items-center justify-between gap-2 px-3 sm:px-6 
bg-gradient-to-r from-[#000000] via-[#000000] to-[#000000] 
border-b border-[var(--gold)]/30 py-2 sm:py-3">
        <div
          className="flex items-center gap-2.5 sm:gap-4 cursor-pointer min-w-0"
          onClick={() => handleMenuItemClick("/preview")}
        >
          <div className="relative h-10 w-10 sm:h-12 sm:w-12 shrink-0 flex items-center justify-center rounded-full overflow-hidden">
            <img data-brand-logo loading="lazy" decoding="async"
     src={t("logo_src").replace(".webp","-96.webp")} srcSet={`${t("logo_src").replace(".webp","-96.webp")} 96w, ${t("logo_src").replace(".webp","-192.webp")} 192w`} sizes="56px"
  alt={t("brand_name")}
              className="w-full h-full object-cover"
            />
          </div>


        </div>

        <div className="flex min-w-0 flex-1 items-center justify-end gap-1.5 sm:gap-3 relative" ref={menuRef}>
          <button
  onClick={() => {
    onOpenLogin?.();
  }}
  className="
    flex items-center justify-center px-3 py-2 sm:py-1 rounded-md sm:rounded-sm
    bg-gradient-to-r from-[var(--gold)] to-[var(--gold-dim)]
    text-[var(--casino-dark-red)] font-bold text-xs
    border border-[var(--gold)]/30
    shadow-lg shadow-black/30
    hover:scale-105 hover:shadow-xl
    active:scale-95
    transition-all duration-200
    whitespace-nowrap
  "
>
  {t("login")}
</button>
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
                  origin-top-right transition-all duration-200 ease-out
                  ${showLanguageMenu ? "opacity-100 scale-100 translate-y-0" : "opacity-0 scale-95 -translate-y-1 pointer-events-none"}
                `}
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
              hidden sm:flex items-center justify-center w-8 h-8 sm:w-9 sm:h-9 rounded-full 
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
              hidden sm:flex items-center justify-center sm:w-9 sm:h-9 rounded-full border transition-all duration-300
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

          <button type="button" aria-label={translate("ui_navigation")} aria-expanded={menuOpen} aria-controls="guest-navigation" onClick={toggleMenu} className={`relative flex h-11 w-11 shrink-0 items-center justify-center rounded-xl border transition-colors ${menuOpen?'border-[var(--gold)] bg-[var(--gold)]/15':'border-[var(--gold)]/30 bg-[var(--gold)]/5 hover:bg-[var(--gold)]/10'}`}>{menuOpen?<FaTimes aria-hidden="true" className="text-base text-[var(--gold)]"/>:<FaBars aria-hidden="true" className="text-base text-[var(--gold)]"/>}</button>

          {menuMounted && <NavigationMenu id="guest-navigation" open={menuOpen} language={language} onLogin={onOpenLogin} onRegister={onOpenRegister} muted={isMuted} onClose={closeMenu} onNavigate={handleMenuItemClick} onMute={handleMuteToggle} />}
        </div>
      </header>
      <HeaderHelpLinks />
    </>
  );
};

export default HeaderPreview;
