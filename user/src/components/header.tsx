import {useSupportUnread} from '../hooks/useSupportChat';
import {muteLivePlayers} from "../utils/liveAudio";
import VipBadge from "./vipBadge";
import NavigationMenu from "./navigationMenu";
import {HeaderHelpLinks} from "./headerTools";
import {useMenuTransition} from "../hooks/useMenuTransition";
import { useLanguage, translate } from '../i18n';

// import { useEffect, useState, useRef } from "react";
// import { useNavigate, useLocation } from "react-router-dom";
// import {
//   FaBell,
//   FaHeadset,
//   FaHome,
//   FaBars,
//   FaTimes,
//   FaUserCircle,
//   FaQuestionCircle,
//   FaUser,
//   FaWallet,
//   FaCreditCard,
//   FaCoins,
//   // FaSignOutAlt,
//   FaUserFriends,
//   FaVolumeUp,
//   FaVolumeMute,
//   FaSync,
//   FaVideo,
//   FaArrowUp,
//   FaGlobe,
// } from "react-icons/fa";
// import { useGame } from "../hooks/useGame";
// 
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
//   game: ReturnType<typeof useGame>;
// }

// interface VIPLevel {
//   level: number;
//   role: string;
//   name: string;
//   nameCn: string;
//   nameMy: string;
//   color: string;
//   gradient: string;
//   image: string;
//   minDeposit: number;
// }

// const getVIPConfig = (lang: Language): VIPLevel[] => {
//   if (lang === "ch") {
//     return [
//       { level: 1, role: "user", name: "VIP1", nameCn: "黄金会员", nameMy: "VIP1", color: "#C9A03D", gradient: "linear-gradient(135deg, #C9A03D, #A67C27)", image: "/vip/vip1.png", minDeposit: 0 },
//       { level: 2, role: "vip_2", name: "VIP2", nameCn: "紫金会员", nameMy: "VIP2", color: "#8B5F9E", gradient: "linear-gradient(135deg, #8B5F9E, #6B4B7A)", image: "/vip/vip2.png", minDeposit: 300000 },
//       { level: 3, role: "vip_3", name: "VIP3", nameCn: "蓝钻会员", nameMy: "VIP3", color: "#5B7FB3", gradient: "linear-gradient(135deg, #5B7FB3, #4A628A)", image: "/vip/vip3.png", minDeposit: 1500000 },
//       { level: 4, role: "vip_4", name: "VIP4", nameCn: "翡翠会员", nameMy: "VIP4", color: "#5B9E6B", gradient: "linear-gradient(135deg, #5B9E6B, #4A7A57)", image: "/vip/vip4.png", minDeposit: 7000000 },
//       { level: 5, role: "vip_5", name: "VIP5", nameCn: "血钻会员", nameMy: "VIP5", color: "#9E5B5B", gradient: "linear-gradient(135deg, #9E5B5B, #7A4747)", image: "/vip/vip5.png", minDeposit: 30000000 },
//     ];
//   } else {
//     return [
//       { level: 1, role: "user", name: "VIP1", nameCn: "VIP!", nameMy: "VIP1", color: "#C9A03D", gradient: "linear-gradient(135deg, #C9A03D, #A67C27)", image: "/vip/vip1.png", minDeposit: 0 },
//       { level: 2, role: "vip_2", name: "VIP2", nameCn: "VIP2", nameMy: "VIP2", color: "#8B5F9E", gradient: "linear-gradient(135deg, #8B5F9E, #6B4B7A)", image: "/vip/vip2.png", minDeposit: 300000 },
//       { level: 3, role: "vip_3", name: "VIP3", nameCn: "VIP3", nameMy: "VIP3", color: "#5B7FB3", gradient: "linear-gradient(135deg, #5B7FB3, #4A628A)", image: "/vip/vip3.png", minDeposit: 1500000 },
//       { level: 4, role: "vip_4", name: "VIP4", nameCn: "VIP4", nameMy: "VIP4", color: "#5B9E6B", gradient: "linear-gradient(135deg, #5B9E6B, #4A7A57)", image: "/vip/vip4.png", minDeposit: 7000000 },
//       { level: 5, role: "vip_5", name: "VIP5", nameCn: "VIP5", nameMy: "VIP5", color: "#9E5B5B", gradient: "linear-gradient(135deg, #9E5B5B, #7A4747)", image: "/vip/vip5.png", minDeposit: 30000000 },
//     ];
//   }
// };

// const Header = ({ isMuted, setIsMuted, game }: HeaderProps) => {
//   const { pathname } = useLocation();
//   const [menuOpen, setMenuOpen] = useState(false);
//   const [menuMounted, setMenuMounted] = useState(false);
// // // //   const [showLanguageMenu, setShowLanguageMenu] = useState(false);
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

//   const VIP_CONFIG = getVIPConfig(language);

//   const getVIPByRole = (role: string): VIPLevel => {
//     const found = VIP_CONFIG.find(vip => vip.role === role);
//     return found || VIP_CONFIG[0];
//   };

//   const getNextVIPLevel = (currentLevel: number): VIPLevel | null => {
//     for (let i = 0; i < VIP_CONFIG.length; i++) {
//       if (currentLevel < VIP_CONFIG[i].level) {
//         return VIP_CONFIG[i];
//       }
//     }
//     return null;
//   };

//   const unreadCount = game.unreadNotificationCount || 0;

//   useEffect(() => {
//     localStorage.setItem("language", language);
//   }, [language]);

//   useEffect(() => {
//     const fetchUserData = async () => {
//       if (game.user?.user_id) {
//         try {
//           const profile = await game.getFullProfile(game.user.user_id);
//           if (profile) {
//             if (profile.role) setCurrentRole(profile.role);
// //           }
//         } catch (error) {
//           if (game.user?.role) setCurrentRole(game.user.role);
//         }
//       }
//     };
//     fetchUserData();
//   }, [game.user?.user_id, game.user?.role]);

//   const currentVIP = getVIPByRole(currentRole);

//   const nextVIP = getNextVIPLevel(currentVIP.level);

//   const depositNeeded = nextVIP ? nextVIP.minDeposit - totalDeposit : 0;
//   const progressToNext = nextVIP
//     ? Math.min((totalDeposit / nextVIP.minDeposit) * 100, 100)
//     : 100;

//   const fmt = (n: number) => (n ?? 0).toLocaleString();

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

//   // Soft refresh: re-fetch live data in place (the stream, socket and page state stay untouched)
//   const [isRefreshing, setIsRefreshing] = useState(false);
//   const handleReloadPage = async () => {
//     if (isRefreshing) return;
//     setIsRefreshing(true);
//     const startedAt = Date.now();
//     try {
//       await Promise.allSettled([
//         game.refreshDrawing?.(),
//         game.refreshDrawingHistory?.(),
//         game.refreshBets?.(),
//         game.refreshCurrentDrawingBets?.(),
//         game.refreshPrivateNotifications?.(),
//       ]);
//       game.refreshBalance?.();
//     } finally {
//       // keep the spinner visible long enough to be noticed
//       window.setTimeout(() => setIsRefreshing(false), Math.max(0, 600 - (Date.now() - startedAt)));
//     }
//   };

//   useEffect(() => {
//     if (game.user) {
//       game.refreshPrivateNotifications();
//     }
//   }, [game.user]);

//   useEffect(() => {
//     if (game.user?.user_id) {
//       game.refreshPrivateNotifications();
//     }
//   }, [game.user?.user_id]);

//   useEffect(() => {
//     if (!game.user) return;
//     const interval = setInterval(() => {
//       if (game.user) {
//         game.refreshPrivateNotifications();
//       }
//     }, 30000);

//     return () => {
//       clearInterval(interval);
//     };
//   }, [game.user]);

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

//   useEffect(() => {
//     if (menuOpen && game.user) {
//       game.refreshPrivateNotifications();
//     }
//   }, [menuOpen, game.user]);

//   const openMenu = () => {
//     setMenuMounted(true);
//     requestAnimationFrame(() => requestAnimationFrame(() => setMenuOpen(true)));
//   };

//   const closeMenu = () => {
//     setMenuOpen(false);
//     window.setTimeout(() => setMenuMounted(false), 260);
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

//   // const handleLogout = async () => {
//   //   localStorage.removeItem("token");
//   //   localStorage.removeItem("user");
//   //   navigate("/preview");
//   // };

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

//   const getVIPName = (vip: VIPLevel) => {
//     return language === "ch" ? vip.nameCn : vip.nameMy;
//   };

//   return (
//     <>
//       <header className="sticky top-0 z-50 z-[9990] h-14 sm:h-16 w-full flex items-center justify-between gap-2 px-2 min-[361px]:px-3 sm:px-6 
// bg-gradient-to-r from-[#000000] via-[#000000] to-[#000000] 
// border-b border-[var(--gold)]/30 py-2 sm:py-3">
//         <div
//           className="flex items-center gap-2.5 sm:gap-4 cursor-pointer min-w-0"
//           onClick={() => handleMenuItemClick("/")}
//         >
//           <div className="relative h-10 w-10 sm:h-12 sm:w-12 shrink-0 border-2 border-[var(--gold)] flex items-center justify-center rounded-full overflow-hidden shadow-[0_0_8px_rgba(212,175,55,0.4)]">
//             <img loading="lazy" decoding="async"
//                 src={t("logo_src")}
//                 alt={t("brand_name")}
//               className="w-full h-full object-cover"
//             />
//           </div>

//           <div className="brand-copy flex flex-col min-w-0">
//             <h2 className="text-sm sm:text-lg font-black tracking-tighter text-white truncate">
//               {t("brand_name")}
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

//         <div className="relative flex shrink-0 items-center gap-1 sm:gap-3" ref={menuRef}>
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
//                   origin-top-right transition-[opacity,transform,translate,scale] duration-200 will-change-[opacity,transform,translate,scale]
//                   ${showLanguageMenu ? "opacity-100 scale-100 translate-y-0" : "opacity-0 scale-95 -translate-y-1 pointer-events-none"}
//                 `}
//                 style={{ transitionTimingFunction: "cubic-bezier(0.22, 1, 0.36, 1)" }}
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

//           {game.user && (
//             <div
//               onClick={() => handleMenuItemClick("/recharge")}
//               className="flex min-w-0 items-center gap-1 sm:gap-2 px-1.5 sm:px-3 py-1.5 border border-[var(--gold)]/40 bg-[var(--casino-green)] text-xs text-white rounded cursor-pointer hover:bg-[var(--casino-green)]/80 transition-colors"
//             >
//               <FaCoins className="text-[var(--gold)] text-sm" />
//               <span className="font-bold text-xs">
//                 {game.user.balance?.toLocaleString() || "0"}{" "}
//                 <span className="hidden sm:inline">Ks</span>
//               </span>
//             </div>
//           )}

//           <button
//             onClick={handleReloadPage}
//             className={`hit-area 
//               hidden sm:flex items-center justify-center w-8 h-8 rounded-full 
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
//               hidden sm:flex items-center justify-center sm:w-8 sm:h-8 rounded-full border transition-all duration-300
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

//           <div
//             onClick={toggleMenu}
//             className={`
//               relative flex shrink-0 items-center gap-1 sm:gap-2 p-1 pr-1.5 sm:pr-3 min-h-10 rounded-full cursor-pointer select-none
//               border transition-all duration-[350ms] ease-out overflow-hidden
//               ${menuOpen
//                 ? "border-[var(--gold)]"
//                 : "border-white/10 hover:border-[var(--gold)]/50"
//               }
//             `}
//           >
//             <div className="relative">
//               {!imageError && game.user ? (
//                 <img loading="lazy" decoding="async"
//                   src={currentVIP.image}
//                   alt={getVIPName(currentVIP)}
//                   onError={() => setImageError(true)}
//                   className="w-8 h-8 sm:w-7 sm:h-7 rounded-full object-cover border border-[var(--gold)]/50"
//                 />
//               ) : (
//                 <FaUserCircle
//                   className={`text-3xl sm:text-2xl transition-colors duration-300 ${
//                     menuOpen ? "text-white" : "text-[var(--gold)]"
//                   }`}
//                 />
//               )}
//               {unreadCount > 0 && game.user && (
//                 <>
//                   <span className="absolute -top-1 -right-1 h-3 w-3 bg-red-500 border border-gray-900 rounded-full animate-pulse" />
//                   <span className="absolute -top-1 -right-1 h-3 w-3 bg-red-500 border border-gray-900 rounded-full opacity-50 animate-ping" />
//                 </>
//               )}
//             </div>

//             <span className="hidden sm:block text-xs font-black uppercase tracking-tight text-white max-w-[100px] truncate">
//               {game.user ? game.user.username : t("guest")}
//             </span>

//             <div className="relative w-3 h-3 ml-0.5 sm:ml-1">
//               <FaBars
//                 size={12}
//                 className={`absolute inset-0 text-[var(--gold)] transition-all duration-300 ${
//                   menuOpen ? "opacity-0 scale-50 rotate-180" : "opacity-100 scale-100 rotate-0"
//                 }`}
//               />
//               <FaTimes
//                 size={12}
//                 className={`absolute inset-0 text-white transition-all duration-300 ${
//                   menuOpen ? "opacity-100 scale-100 rotate-0" : "opacity-0 scale-50 -rotate-180"
//                 }`}
//               />
//             </div>
//           </div>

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
//                 fixed top-[calc(var(--test-notice-height)+3.5rem)] bottom-0 right-0 w-[88vw] max-w-sm overflow-y-auto overscroll-contain pb-[max(1rem,env(safe-area-inset-bottom))] rounded-l-2xl sm:absolute sm:inset-x-auto sm:bottom-auto sm:top-full sm:mt-3 sm:w-60 sm:max-w-none sm:max-h-none sm:overflow-hidden sm:pb-0 sm:rounded-xl border border-[var(--gold)]/30 py-2 
//                 bg-[#0a0a0a] z-[9999] shadow-2xl
//                 origin-top-right transition-[opacity,transform,translate,scale] will-change-[opacity,transform,translate,scale]
//                 ${menuOpen ? "opacity-100 translate-x-0 sm:scale-100 sm:translate-y-0" : "opacity-0 translate-x-full sm:translate-x-0 sm:scale-95 sm:-translate-y-2 pointer-events-none"}
//               `}
//               style={{ transitionTimingFunction: "cubic-bezier(0.22, 1, 0.36, 1)", transitionDuration: "260ms" }}
//             >
//               <div className="px-4 py-3 border-b border-white/5 mb-1">
//                 {game.user ? (
//                   <div className="flex items-center gap-3">
//                     <div className="relative">
//                       {!imageError ? (
//                         <img loading="lazy" decoding="async"
//                           src={currentVIP.image}
//                           alt={getVIPName(currentVIP)}
//                           onError={() => setImageError(true)}
//                           className="w-12 h-12 rounded-full object-cover border-2"
//                           style={{ borderColor: currentVIP.color }}
//                         />
//                       ) : (
//                         <div
//                           className="w-12 h-12 rounded-full flex items-center justify-center"
//                           style={{ background: currentVIP.gradient }}
//                         >
//                           <FaDiamond className="text-white text-lg" />
//                         </div>
//                       )}
//                       <span className="absolute -bottom-1 -right-1 text-xs">
//                         💎
//                       </span>
//                     </div>
//                     <div className="flex-1">
//                       <p className="font-bold text-white text-sm truncate">
//                         {game.user.username}
//                       </p>
//                       <p className="text-xs" style={{ color: currentVIP.color }}>
//                         {getVIPName(currentVIP)}
//                       </p>
//                       <p className="text-[10px] text-gray-500 mt-1">
//                         {t("balance")}:{" "}
//                         <span className="text-white font-bold">
//                           {game.user.balance?.toLocaleString() || "0"} Ks
//                         </span>
//                       </p>
//                     </div>
//                   </div>
//                 ) : (
//                   <p className="text-xs text-gray-500">{t("not_logged_in")}</p>
//                 )}
//               </div>

//               {nextVIP && game.user && (
//                 <div className="px-4 py-2 border-b border-white/5">
//                   <div className="flex items-center justify-between mb-1">
//                     <div className="flex items-center gap-1">
//                       <FaArrowUp size={8} className="text-gray-400" />
//                       <span className="text-[9px] text-gray-400">{t("upgrade_to")} {getVIPName(nextVIP)}</span>
//                     </div>
//                     <span className="text-[9px]" style={{ color: nextVIP.color }}>
//                       {progressToNext.toFixed(0)}%
//                     </span>
//                   </div>
//                   <div className="h-1.5 bg-white/10 rounded-full overflow-hidden mb-1">
//                     <div
//                       className="h-full rounded-full transition-all duration-300"
//                       style={{
//                         width: `${progressToNext}%`,
//                         background: nextVIP.gradient,
//                       }}
//                     />
//                   </div>
//                   <div className="flex justify-between">
//                     <span className="text-[8px] text-gray-500">
//                       {fmt(totalDeposit)} / {fmt(nextVIP.minDeposit)}
//                     </span>
//                     <span className="text-[8px]" style={{ color: nextVIP.color }}>
//                       {t("need")} {fmt(depositNeeded)} Ks
//                     </span>
//                   </div>
//                 </div>
//               )}

//               {/* {game.user && (
//                 <div className="sm:hidden grid grid-cols-2 gap-2 px-3 py-3 border-b border-white/5">
//                 <button
//                   onClick={() => handleMenuItemClick("/recharge")}
//                   className="flex items-center gap-2 rounded-xl px-3 min-h-12 text-xs font-bold active:scale-95 transition-transform bg-gradient-to-b from-[var(--gold)] to-[var(--gold-dim)] text-[var(--casino-dark-red)]"
//                 >
//                   <span className=" shrink-0">{<PaymentIcon direction="in" />}</span>
//                   <span className="leading-tight text-left">{t("recharge")}</span>
//                 </button>
//                 <button
//                   onClick={() => handleMenuItemClick("/withdraw")}
//                   className="flex items-center gap-2 rounded-xl px-3 min-h-12 text-xs font-bold active:scale-95 transition-transform bg-white/5 border border-white/10 text-white"
//                 >
//                   <span className="text-[var(--gold)] shrink-0">{<PaymentIcon direction="out" />}</span>
//                   <span className="leading-tight text-left">{t("withdraw")}</span>
//                 </button>
//                 <button
//                   onClick={() => handleMenuItemClick("/profile")}
//                   className="flex items-center gap-2 rounded-xl px-3 min-h-12 text-xs font-bold active:scale-95 transition-transform bg-white/5 border border-white/10 text-white"
//                 >
//                   <span className="text-[var(--gold)] shrink-0">{<FaUser />}</span>
//                   <span className="leading-tight text-left">{t("profile")}</span>
//                 </button>
//                 <button
//                   onClick={() => handleMenuItemClick("/agent-center")}
//                   className="flex items-center gap-2 rounded-xl px-3 min-h-12 text-xs font-bold active:scale-95 transition-transform bg-white/5 border border-white/10 text-white"
//                 >
//                   <span className="text-[var(--gold)] shrink-0">{<FaUserFriends />}</span>
//                   <span className="leading-tight text-left">{t("agent_center")}</span>
//                 </button>
//                 </div>
//               )} */}
// {game.user && (
//   <div className="sm:hidden grid grid-cols-2 gap-2 px-3 py-3 border-b border-white/5">
//     {[
//       { path: "/recharge", icon: <PaymentIcon direction="in" />, label: t("recharge") },
//       { path: "/withdraw", icon: <PaymentIcon direction="out" />, label: t("withdraw") },
//       { path: "/profile", icon: <FaUser />, label: t("profile") },
//       { path: "/agent-center", icon: <FaUserFriends />, label: t("agent_center") },
//     ].map((item) => {
//       const active = pathname === item.path;
//       return (
//         <button
//           key={item.path}
//           onClick={() => handleMenuItemClick(item.path)}
//           className={`flex items-center gap-2 rounded-xl px-3 min-h-12 text-xs font-bold active:scale-95 transition-all ${
//             active
//               ? "bg-gradient-to-b from-[var(--gold)] to-[var(--gold-dim)] text-[var(--casino-dark-red)]"
//               : "bg-white/5 border border-white/10 text-white"
//           }`}
//         >
//           <span className={`shrink-0 ${active ? "" : "text-[var(--gold)]"}`}>{item.icon}</span>
//           <span className="leading-tight text-left">{item.label}</span>
//         </button>
//       );
//     })}
//   </div>
// )}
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
//                 onClick={() => handleMenuItemClick("/")}
//               />

//               {game.user ? (
//                 <>
//                   <div className="hidden sm:block">
//                   <MenuItem
//                     icon={<PaymentIcon direction="in" />}
//                     label={t("recharge")}
//                     onClick={() => handleMenuItemClick("/recharge")}
//                   />
//                   <MenuItem
//                     icon={<PaymentIcon direction="out" />}
//                     label={t("withdraw")}
//                     onClick={() => handleMenuItemClick("/withdraw")}
//                   />
//                   <MenuItem
//                     icon={<FaUser />}
//                     label={t("profile")}
//                     onClick={() => handleMenuItemClick("/profile")}
//                   />
//                   <MenuItem
//                     icon={<FaUserFriends />}
//                     label={t("agent_center")}
//                     onClick={() => handleMenuItemClick("/agent-center")}
//                   />
//                   </div>
//                   <MenuItem
//                     icon={<FaVideo />}
//                     label={t("replay")}
//                     onClick={() => handleMenuItemClick("/refundVideos")}
//                   />
//                   <div className="border-t border-white/5 my-1"></div>
//                   {/* <MenuItem
//                     icon={<FaSignOutAlt />}
//                     label={t("logout")}
//                     onClick={handleLogout}
//                     className="text-red-500 hover:text-red-400"
//                   /> */}
//                 </>
//               ) : (
//                 <>
//                   <MenuItem
//                     icon={<FaUser />}
//                     label={t("login")}
//                     onClick={() => handleMenuItemClick("/preview")}
//                   />
//                   <MenuItem
//                     icon={<FaUser />}
//                     label={t("register")}
//                     onClick={() => handleMenuItemClick("/preview")}
//                   />
//                   <MenuItem
//                     icon={<FaVideo />}
//                     label={t("replay")}
//                     onClick={() => handleMenuItemClick("/refundVideos")}
//                   />
//                 </>
//               )}

//               <div className="border-t border-white/5 my-1"></div>

//               <MenuItem
//                 icon={<FaBell />}
//                 label={t("notifications")}
//                 badge={unreadCount}
//                 onClick={() => handleMenuItemClick("/notifications")}
//               />
//               <MenuItem
//                 icon={<FaHeadset />}
//                 label={t("customer_service")}
//                 onClick={() => handleMenuItemClick("/customer-service")}
//               />
//               <MenuItem
//                 icon={<FaQuestionCircle />}
//                 label={t("how_to_play_header")}
//                 onClick={() => handleMenuItemClick("/how-to-play")}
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

// export default Header;
import { useEffect, useState, useRef } from "react";
import {
  FaBars,
  FaTimes,
  FaCoins,
  FaVolumeUp,
  FaVolumeMute,
  FaSync,
  FaGlobe,
} from "react-icons/fa";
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
    navigate(action);
    closeMenu();
  };

  const handleLanguageChange = (lang: Language) => { setLanguage(lang); closeLanguageMenu(); closeMenu(); };

  return (
    <>
      <header className="sticky top-0 z-50 h-14 sm:h-16 w-full flex items-center justify-between gap-2 px-2 min-[361px]:px-3 sm:px-6 
bg-gradient-to-r from-[#000000] via-[#000000] to-[#000000] 
border-b border-[var(--gold)]/30 py-2 sm:py-3">
        <div data-header-identity className="flex min-w-0 flex-1 items-center gap-1.5 sm:gap-3">
          <button type="button" aria-label={t('lobby')} onClick={()=>handleMenuItemClick('/')} className="relative flex h-10 w-10 shrink-0 items-center justify-center overflow-hidden rounded-full border-2 border-[var(--gold)] shadow-[0_0_8px_rgba(212,175,55,.3)] max-[360px]:h-8 max-[360px]:w-8 sm:h-12 sm:w-12"><img src={t('logo_src')} alt="" className="h-full w-full object-cover"/></button>
          {game.user&&<button data-header-balance type="button" onClick={()=>handleMenuItemClick('/recharge')} aria-label={`${t('balance')}: ${game.user.balance?.toLocaleString()||'0'} ${t('balance_unit')}`} title={`${game.user.balance?.toLocaleString()||'0'} ${t('balance_unit')}`} className="flex min-h-9 min-w-0 items-center gap-1 rounded-lg border border-[var(--gold)]/35 bg-[var(--casino-green)] px-1.5 py-1 text-[10px] text-white sm:px-3 sm:text-xs"><FaCoins aria-hidden="true" className="shrink-0 text-[var(--gold)] max-[360px]:hidden"/><span className="truncate font-bold"><span className="hidden md:inline">{t('balance')} : </span>{game.user.balance?.toLocaleString()||'0'} {t('balance_unit')}</span></button>}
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

          {game.user&&<VipBadge imageOnly level={game.user.vip_level}/>}
          <button type="button" aria-label={translate("ui_account_menu")} aria-expanded={menuOpen} aria-controls="account-navigation" onClick={toggleMenu} className={`relative flex h-11 w-11 shrink-0 items-center justify-center rounded-xl border transition-colors ${menuOpen?'border-[var(--gold)] bg-[var(--gold)]/15':'border-[var(--gold)]/30 bg-[var(--gold)]/5 hover:bg-[var(--gold)]/10'}`}>{menuOpen?<FaTimes aria-hidden="true" className="text-base text-[var(--gold)]"/>:<FaBars aria-hidden="true" className="text-base text-[var(--gold)]"/>}{(unreadCount+supportUnread)>0&&<span className="absolute -right-1 -top-1 h-2.5 w-2.5 rounded-full border-2 border-black bg-red-500"/>}</button>

          {menuMounted && <NavigationMenu id="account-navigation" open={menuOpen} language={language} account={game.user ? {name:game.user.username,userId:game.user.user_id,vipLevel:game.user.vip_level,balance:game.user.balance??0}:undefined} unread={unreadCount} supportUnread={supportUnread} vipTick={game.vipTick} walletTick={game.walletTick} muted={isMuted} onClose={closeMenu} onNavigate={handleMenuItemClick} onMute={handleMuteToggle} />}
        </div>
      </header>
      {!game.user && <HeaderHelpLinks />}
    </>
  );
};

export default Header;
