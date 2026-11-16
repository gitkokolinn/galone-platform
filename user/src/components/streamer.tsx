import TiltedReplayPanel from "./tiltedReplayPanel";
import LivePlayer from "./livePlayer";
import LiveToolbar from "./liveToolbar";
import RoundResultOverlay from "./roundResultOverlay";
import { PausedScreen } from './endedScreen';
import { translate } from '../i18n';
import { TEST_SERVER_ORIGIN } from "../config";
// import { FaEye, FaCaretRight, FaExpand, FaCompress, FaSync } from "react-icons/fa";
// import { useState, useEffect, useRef, useCallback } from "react";
// import { useOutletContext } from "react-router-dom";
// import { useGame } from "../hooks/useGame";
// import type { BetDetails } from "../hooks/useGame";

// import chTranslations from "../locales/ch.json";
// import myTranslations from "../locales/my.json";

// type Language = "ch" | "my";

// const translations = {
//   ch: chTranslations,
//   my: myTranslations,
// };

// const getLanguage = (): Language => {
//   const saved = localStorage.getItem("language") as Language;
//   return saved === "ch" || saved === "my" ? saved : "my";
// };

// const t = (key: string): string => {
//   const lang = getLanguage();
//   return translations[lang][key as keyof typeof translations[typeof lang]] || key;
// };

// interface Transaction {
//   id: string;
//   type: "bet" | "recharge" | "withdraw" | "notification";
//   username?: string;
//   message?: string;
//   amount: number;
//   timestamp: number;
// }

// const animalEmojis = ["🐔", "🐟", "🐯", "🐘", "🐢", "🦐"];

// const animalImages: Record<string, string> = {
//   Tiger:    "tiger.png",
//   Elephant: "elephant.png",
//   Fish:     "fish.png",
//   Tortoise: "tortoise.png",
//   Chicken:  "chicken.png",
//   Shrimp:   "shrimp.png",
//   "ကျား":   "tiger.png",
//   "ဆင်":    "elephant.png",
//   "ငါး":    "fish.png",
//   "လိပ်":   "tortoise.png",
//   "ကြက်":   "chicken.png",
//   "ပုဇွန်": "shrimp.png",
// };

// const animalNamesChinese: Record<string, string> = {
//   "ကျား":   "虎",
//   "ဆင်":    "象",
//   "ငါး":    "鱼",
//   "လိပ်":   "龟",
//   "ကြက်":   "鸡",
//   "ပုဇွန်": "虾",
//   Tiger:    "虎",
//   Elephant: "象",
//   Fish:     "鱼",
//   Tortoise: "龟",
//   Chicken:  "鸡",
//   Shrimp:   "虾",
// };

// const animalNamesMyanmar: Record<string, string> = {
//   "ကျား":   "ကျား",
//   "ဆင်":    "ဆင်",
//   "ငါး":    "ငါး",
//   "လိပ်":   "လိပ်",
//   "ကြက်":   "ကြက်",
//   "ပုဇွန်": "ပုဇွန်",
//   Tiger:    "ကျား",
//   Elephant: "ဆင်",
//   Fish:     "ငါး",
//   Tortoise: "လိပ်",
//   Chicken:  "ကြက်",
//   Shrimp:   "ပုဇွန်",
// };

// // Animal name in the selected language (Chinese or Myanmar)
// const getAnimalName = (animal: string): string =>
//   getLanguage() === "my"
//     ? (animalNamesMyanmar[animal] ?? animal)
//     : (animalNamesChinese[animal] ?? animal);

// const KEYFRAMES = `
// @keyframes fadeUp {
//   from { opacity: 0; transform: translateY(10px); }
//   to   { opacity: 1; transform: translateY(0); }
// }
// @keyframes scaleIn {
//   from { opacity: 0; transform: scale(0.85); }
//   to   { opacity: 1; transform: scale(1); }
// }
// @keyframes barShrink {
//   from { transform: scaleX(1); }
//   to   { transform: scaleX(0); }
// }
// @keyframes softPulse {
//   0%,100% { opacity: 1; }
//   50%     { opacity: 0.5; }
// }
// @keyframes closedFadeIn {
//   from { opacity: 0; }
//   to   { opacity: 1; }
// }
// @keyframes closedFloat {
//   0%,100% { transform: translateY(0px); }
//   50%     { transform: translateY(-6px); }
// }
// @keyframes starTwinkle {
//   0%,100% { opacity: 0.15; transform: scale(1); }
//   50%     { opacity: 0.5;  transform: scale(1.2); }
// }
// @keyframes goldShimmer {
//   0%   { background-position: -200% center; }
//   100% { background-position: 200% center; }
// }
// @keyframes winGlow {
//   0%,100% { box-shadow: 0 0 12px rgba(74,222,128,0.15), 0 0 24px rgba(74,222,128,0.05); }
//   50%     { box-shadow: 0 0 20px rgba(74,222,128,0.3),  0 0 40px rgba(74,222,128,0.1); }
// }
// @keyframes coinSpin {
//   0%   { transform: rotateY(0deg); }
//   100% { transform: rotateY(360deg); }
// }
// @keyframes loseShake {
//   0%,100% { transform: translateX(0); }
//   20%     { transform: translateX(-3px); }
//   40%     { transform: translateX(3px); }
//   60%     { transform: translateX(-2px); }
//   80%     { transform: translateX(2px); }
// }
// @keyframes resumePulse {
//   0%,100% { transform: scale(1); opacity: 1; }
//   50%     { transform: scale(1.08); opacity: 0.85; }
// }
// @keyframes curtainOpenLeft {
//   0% { transform: translateX(0%); }
//   100% { transform: translateX(-100%); }
// }
// @keyframes curtainOpenRight {
//   0% { transform: translateX(0%); }
//   100% { transform: translateX(100%); }
// }
// @keyframes curtainReveal {
//   0% { opacity: 0; transform: scale(0.95); }
//   100% { opacity: 1; transform: scale(1); }
// }
// @keyframes preparingPulse {
//   0%,100% { opacity: 0.6; transform: scale(1); }
//   50% { opacity: 1; transform: scale(1.1); }
// }
// @keyframes preparingSpin {
//   0% { transform: rotate(0deg); }
//   100% { transform: rotate(360deg); }
// }
// @keyframes loadingPulse {
//   0%,100% { transform: scale(1); opacity: 0.5; }
//   50% { transform: scale(1.2); opacity: 1; }
// }
// @keyframes loadingSpin {
//   0% { transform: rotate(0deg); }
//   100% { transform: rotate(360deg); }
// }
// @keyframes loadingFade {
//   0% { opacity: 0; transform: scale(0.9); }
//   100% { opacity: 1; transform: scale(1); }
// }
// @keyframes dotBounce {
//   0%,80%,100% { transform: scale(0); opacity: 0.3; }
//   40% { transform: scale(1); opacity: 1; }
// }
// /* Phones: box-shadow / background-position animations repaint every frame -> keep them static */
// @media (hover: none) and (pointer: coarse) {
//   @keyframes winGlow {
//     0%,100% { box-shadow: 0 0 14px rgba(74,222,128,0.2); }
//     50%     { box-shadow: 0 0 14px rgba(74,222,128,0.2); }
//   }
//   @keyframes goldShimmer {
//     0%,100% { background-position: 0% center; }
//   }
// }

// `;

// let _injected = false;
// function injectKeyframes() {
//   if (_injected || typeof document === "undefined") return;
//   _injected = true;
//   const el = document.createElement("style");
//   el.textContent = KEYFRAMES;
//   document.head.appendChild(el);
// }

// export const OnlineCount = () => {
//   const { game } = useOutletContext<{ game: ReturnType<typeof useGame> }>();
//   const realCount = game?.onlineUsersCount ?? 0;
//   const fallbackRef = useRef(Math.floor(Math.random() * 11) + 30);
//   const count = realCount >= 20 ? realCount : fallbackRef.current;

//   return (
//     <span className="text-[0.42rem] font-bold text-green-400 flex items-center gap-1">
//       <span
//         className="w-1.5 h-1.5 rounded-full bg-green-400 inline-block"
//         style={{ animation: "softPulse 2s ease-in-out infinite" }}
//       />
//       {count} {t("online")}
//     </span>
//   );
// };

// const Streamer = ({isRegistered}: { isRegistered: boolean }) => {
//   useEffect(() => { injectKeyframes(); }, []);

//   const { game } = useOutletContext<{ game: ReturnType<typeof useGame> }>();
//   const {
//     currentDrawing, drawingResults, statusMessage,
//     canBet, drawingStatus, clearPersonalResult,
//     notifications, personalResult,
//     settings,
//     onlineUsersCount,
//   } = game;

//   const streamUrl = settings?.video ?? "";
//   const videoStatus = settings?.video_status ?? "resume";
//   const isStreamPaused = streamUrl === "paused" || videoStatus === "pause";

//   const [transactions, setTransactions]     = useState<Transaction[]>([]);
//   const [isCollapsed, setIsCollapsed]       = useState(true);
//   const [showResults, setShowResults]       = useState(false);
//   const [showCancelled, setShowCancelled]   = useState(false);
//   const [showClosed, setShowClosed]         = useState(false);
//   const [results, setResults]               = useState<string[]>([]);
//   const [drawingId, setDrawingId]           = useState<number | null>(null);
//   const [countdown, setCountdown]           = useState(10);
//   const [snapshot, setSnapshot]             = useState<{
//     has_won: boolean;
//     total_won: number;
//     bets: { one_number: BetDetails[]; two_number: BetDetails[] };
//   } | null>(null);
//   const [bettingCountdown, setBettingCountdown] = useState<number | null>(null);
//   const [isFullscreen, setIsFullscreen] = useState(false);
//   const [showCurtain, setShowCurtain] = useState(false);
//   const [animateCurtain, setAnimateCurtain] = useState(false);
//   const [blockControls, setBlockControls] = useState(false);
//   const [videoReady, setVideoReady] = useState(false);
//   const [isLoading, setIsLoading] = useState(true);

//   const scrollRef             = useRef<HTMLDivElement>(null);
//   const iframeRef             = useRef<HTMLIFrameElement>(null);
//   const containerRef          = useRef<HTMLDivElement>(null);
//   const resultsTimerRef       = useRef<ReturnType<typeof setTimeout> | null>(null);
//   const countdownIntervalRef  = useRef<ReturnType<typeof setInterval> | null>(null);
//   const cancelledTimerRef     = useRef<ReturnType<typeof setTimeout> | null>(null);
//   const closedTimerRef        = useRef<ReturnType<typeof setTimeout> | null>(null);
//   const processedDrawingIdRef = useRef<number | null>(null);
//   const clearResultRef        = useRef(clearPersonalResult);
//   const personalResultRef     = useRef(personalResult);
//   const bettingIntervalRef    = useRef<ReturnType<typeof setInterval> | null>(null);
//   const lastNotificationCountRef = useRef<number>(0);
//   const previousShowResultsRef = useRef(showResults);
//   const prevPausedRef         = useRef(isStreamPaused);
//   const BASE_URL = TEST_SERVER_ORIGIN;

//   const displayCount = onlineUsersCount;

//   const toggleFullscreen = useCallback(() => {
//     setIsCollapsed(true)
//     if (!containerRef.current) return;
    
//     if (!isFullscreen) {
//       if (containerRef.current.requestFullscreen) {
//         containerRef.current.requestFullscreen();
//       }
//     } else {
//       if (document.exitFullscreen) {
//         document.exitFullscreen();
//       }
//     }
//   }, [isFullscreen]);

//   const reloadVideo = useCallback(() => {
//     if (iframeRef.current && streamUrl && !isStreamPaused) {
//       setVideoReady(false);
//       setIsLoading(true);
//       setBlockControls(true);
      
//       iframeRef.current.src = 'about:blank';
//       setTimeout(() => {
//         if (iframeRef.current) {
//           iframeRef.current.src = `${streamUrl}?autoplay=1&mute=1&enablejsapi=1&playsinline=1`;
//         }
//       }, 50);
//     }
//   }, [streamUrl, isStreamPaused]);

//   useEffect(() => {
//     const handleFullscreenChange = () => {
//       setIsFullscreen(!!document.fullscreenElement);
//     };
    
//     document.addEventListener('fullscreenchange', handleFullscreenChange);
//     return () => document.removeEventListener('fullscreenchange', handleFullscreenChange);
//   }, []);

//   const fetchRemainingTime = useCallback(async () => {
//     try {
//       if (document.hidden) return null; // no polling while the app is in the background
//       const response = await fetch(`${BASE_URL}/api/time`);
//       const data = await response.json();
//       return data.remaining_sec;
//     } catch (error) {
//       console.error('Failed to fetch remaining time:', error);
//       return null;
//     }
//   }, []);

//   useEffect(() => {
//     if (!canBet || drawingStatus === "closed_for_today") return;
    
//     const updateCountdown = async () => {
//       const remaining = await fetchRemainingTime();
      
//       if (remaining !== null && remaining > 0) {
//         setBettingCountdown(remaining);
        
//         if (bettingIntervalRef.current) clearInterval(bettingIntervalRef.current);
        
//         bettingIntervalRef.current = setInterval(() => {
//           setBettingCountdown((prev) => {
//             if (prev === null || prev <= 1) {
//               if (bettingIntervalRef.current) clearInterval(bettingIntervalRef.current);
//               return null;
//             }
//             return prev - 1;
//           });
//         }, 1000);
//       } else if (remaining !== null && remaining <= 0) {
//         setBettingCountdown(null);
//       }
//     };
    
//     updateCountdown();
    
//     const intervalId = setInterval(updateCountdown, 5000);
    
//     return () => {
//       if (bettingIntervalRef.current) clearInterval(bettingIntervalRef.current);
//       clearInterval(intervalId);
//     };
//   }, [canBet, drawingStatus, fetchRemainingTime]);

//   useEffect(() => { clearResultRef.current = clearPersonalResult; }, [clearPersonalResult]);
//   useEffect(() => { personalResultRef.current = personalResult; }, [personalResult]);

//   useEffect(() => {
//     if (streamUrl && !showResults && !showCancelled && !showClosed && !videoReady) {
//       setBlockControls(true);
//       setIsLoading(true);
//     }
//   }, [streamUrl, showResults, showCancelled, showClosed, videoReady]);

//   useEffect(() => {
//     const handleBonusModalClose = () => {
//       if (streamUrl && !isStreamPaused && !showResults && !showCancelled && !showClosed) {
//         setBlockControls(true);
//         setIsLoading(true);
//         setTimeout(() => {
//           setBlockControls(false);
//           setIsLoading(false);
//         }, 6000);
//       }
//     };

//     window.addEventListener('bonusModalClosed', handleBonusModalClose);
    
//     return () => {
//       window.removeEventListener('bonusModalClosed', handleBonusModalClose);
//     };
//   }, [streamUrl, isStreamPaused, showResults, showCancelled, showClosed]);

//   const handleIframeLoad = useCallback(() => {
//     if (streamUrl && !showResults && !showCancelled && !showClosed) {
//       setVideoReady(true);
//       setIsLoading(false);
      
//       setTimeout(() => {
//         setBlockControls(false);
//       }, 2500);
//     }
//   }, [streamUrl, showResults, showCancelled, showClosed]);

//   // Pause -> close the curtain immediately. Resume -> remove it.
//   useEffect(() => {
//     if (isStreamPaused) {
//       setShowCurtain(true);
//       setAnimateCurtain(true);
//       const timer = setTimeout(() => {
//         setAnimateCurtain(false);
//       }, 800);
//       return () => clearTimeout(timer);
//     } else {
//       setShowCurtain(false);
//       setAnimateCurtain(false);
//     }
//   }, [isStreamPaused]);

//   // On resume the iframe remounts, so show the loading overlay until it loads.
//   useEffect(() => {
//     if (prevPausedRef.current && !isStreamPaused) {
//       setIsLoading(true);
//       setBlockControls(true);
//     }
//     prevPausedRef.current = isStreamPaused;
//   }, [isStreamPaused]);

//   useEffect(() => {
//     if (!streamUrl || isStreamPaused) return;

//     if (iframeRef.current && !videoReady) {
//       iframeRef.current.src = `${streamUrl}?autoplay=1&mute=1&enablejsapi=1&playsinline=1`;
//     }
//   }, [streamUrl, isStreamPaused, videoReady]);
   
//   // Returning from another app: nudge the player to resume instead of reloading anything.
//   useEffect(() => {
//     const resumeStream = () => {
//       if (document.visibilityState !== "visible") return;
//       iframeRef.current?.contentWindow?.postMessage(
//         JSON.stringify({ event: "command", func: "playVideo", args: [] }),
//         "*"
//       );
//     };
//     document.addEventListener("visibilitychange", resumeStream);
//     window.addEventListener("pageshow", resumeStream);
//     return () => {
//       document.removeEventListener("visibilitychange", resumeStream);
//       window.removeEventListener("pageshow", resumeStream);
//     };
//   }, []);

//   useEffect(() => {
//     if (notifications && notifications.length > 0) {
//       const currentCount = notifications.length;
//       if (currentCount > lastNotificationCountRef.current) {
//         const newNotifications = notifications.slice(lastNotificationCountRef.current);
        
//         setTransactions((prev) => {
//           const newItems = newNotifications.map((notif, index) => ({
//             id: `notif_${Date.now()}_${index}_${Math.random()}`,
//             type: "notification" as const,
//             message: notif.message,
//             amount: 0,
//             timestamp: new Date(notif.timestamp).getTime(),
//           }));
//           const combined = [...prev, ...newItems].slice(-20);
//           setTimeout(() => {
//             scrollRef.current?.scrollTo({ top: scrollRef.current.scrollHeight, behavior: "smooth" });
//           }, 100);
//           return combined;
//         });
        
//         lastNotificationCountRef.current = currentCount;
//       }
//     }
//   }, [notifications]);

//   useEffect(() => {
//     if ((drawingStatus === "cancelled_refund" || drawingStatus === "game_paused") && !showResults) {
//       setShowCancelled(true);
//       if (cancelledTimerRef.current) clearTimeout(cancelledTimerRef.current);
//       cancelledTimerRef.current = setTimeout(() => {
//         setShowCancelled(false);
//       }, 5000);
//     } else if (drawingStatus !== "cancelled_refund") {
//       setShowCancelled(false);
//       if (cancelledTimerRef.current) clearTimeout(cancelledTimerRef.current);
//     }
//   }, [drawingStatus, showResults]);

//   useEffect(() => () => {
//     if (cancelledTimerRef.current) clearTimeout(cancelledTimerRef.current);
//   }, []);

//   const prevDrawingStatusRef = useRef<string | undefined>(undefined);

//   useEffect(() => {
//     const prev = prevDrawingStatusRef.current;
//     const curr = drawingStatus;
//     prevDrawingStatusRef.current = curr;

//     if (curr === "closed_for_today") {
//       if (prev === undefined) {
//         setShowClosed(true);
//       } else if (prev !== "closed_for_today") {
//         if (closedTimerRef.current) clearTimeout(closedTimerRef.current);
//         closedTimerRef.current = setTimeout(() => {
//           setShowClosed(true);
//         }, 10000);
//       }
//     } else {
//       if (closedTimerRef.current) clearTimeout(closedTimerRef.current);
//       setShowClosed(false);
//     }

//     return () => {
//       if (closedTimerRef.current) clearTimeout(closedTimerRef.current);
//     };
//   }, [drawingStatus]);

//   useEffect(() => {
//     if (drawingStatus === "closed_for_today") return;

//     const valid = drawingResults?.length > 0 && drawingResults.every((r) => r !== "none");
//     const isNew = currentDrawing?.id && processedDrawingIdRef.current !== currentDrawing.id;
//     if (!valid || !isNew) return;

//     processedDrawingIdRef.current = currentDrawing!.id;

//     if (resultsTimerRef.current) clearTimeout(resultsTimerRef.current);
//     if (countdownIntervalRef.current) clearInterval(countdownIntervalRef.current);

//     const hasWon = Boolean(personalResult?.has_won && Number(personalResult.drawing_id) === currentDrawing?.id);

//     setSnapshot(hasWon && personalResult ? {
//       has_won: true,
//       total_won: personalResult.total_won,
//       bets: {
//         one_number: personalResult.bets.one_number,
//         two_number: personalResult.bets.two_number,
//       },
//     } : null);

//     setResults(drawingResults);
//     setDrawingId(currentDrawing!.id);
//     setShowResults(true);
//     setShowCancelled(false);
//     setCountdown(10);

//     countdownIntervalRef.current = setInterval(() => {
//       setCountdown((p) => (p <= 1 ? 0 : p - 1));
//     }, 1000);

//     resultsTimerRef.current = setTimeout(() => {
//       setShowResults(false);
//       setResults([]);
//       setSnapshot(null);
//       clearResultRef.current?.();
//       if (countdownIntervalRef.current) {
//         clearInterval(countdownIntervalRef.current);
//         countdownIntervalRef.current = null;
//       }
// 
//     }, 10000);
//   }, [personalResult, drawingResults, currentDrawing?.id]);

//   useEffect(() => {
//     if (previousShowResultsRef.current === true && showResults === false && !showCancelled && streamUrl && !isStreamPaused && iframeRef.current) {
//       if (RELOAD_STREAM_AFTER_RESULTS) {
//         setVideoReady(false);
//         setIsLoading(true);
//         iframeRef.current.src = 'about:blank';
//         setTimeout(() => {
//           if (iframeRef.current) {
//             iframeRef.current.src = `${streamUrl}?autoplay=1&mute=1&enablejsapi=1&playsinline=1`;
//           }
//         }, 50);
//       } else {
//         iframeRef.current.contentWindow?.postMessage(
//           JSON.stringify({ event: "command", func: "playVideo", args: [] }),
//           "*"
//         );
//       }
//     }
//     previousShowResultsRef.current = showResults;
//   }, [showResults, showCancelled, streamUrl, isStreamPaused]);

//   useEffect(() => {
//     if (!showClosed && streamUrl && !isStreamPaused && iframeRef.current && !videoReady) {
//       iframeRef.current.src = `${streamUrl}?autoplay=1&mute=1&enablejsapi=1&playsinline=1`;
//     }
//   }, [showClosed, streamUrl, isStreamPaused, videoReady]);

//   useEffect(() => () => {
//     if (resultsTimerRef.current) clearTimeout(resultsTimerRef.current);
//     if (countdownIntervalRef.current) clearInterval(countdownIntervalRef.current);
//   }, []);

//   const formatId = (id?: number) => (id ? id.toString().padStart(3, "0") : "000");

//   const statusBg = useCallback(() => {
//     if (canBet) return "bg-green-700";
//     if (drawingStatus === "results_announced") return "bg-amber-700";
//     if (drawingStatus === "cancelled_refund") return "bg-gray-600";
//     if (drawingStatus === "closed_for_today") return "bg-purple-900";
//     return "bg-red-800";
//   }, [canBet, drawingStatus]);

//   const isRefund = results.some((r) => r === "refund");
//   const hasWon = snapshot?.has_won ?? false;

//   const outcomeColor = hasWon ? "#4ade80" : isRefund ? "#fbbf24" : "#f87171";
//   const outcomeBg = hasWon ? "#052e16" : isRefund ? "#1c1008" : "#1a0505";
//   const outcomeBorder = hasWon ? "#166534" : isRefund ? "#92400e" : "#7f1d1d";

//   const getStatusDisplay = () => {
//     if (canBet) {
//       if (bettingCountdown !== null && bettingCountdown > 0) {
//         const mins = Math.floor(bettingCountdown / 60);
//         const secs = bettingCountdown % 60;
//         const timeString = `${mins.toString().padStart(2, '0')}:${secs.toString().padStart(2, '0')}`;
//         return t("betting_closing_soon").replace("{time}", timeString);
//       }
//       return t("betting_open");
//     }
//     if (drawingStatus === "results_announced") return t("results_announced");
//     if (drawingStatus === "cancelled_refund") return t("round_cancelled");
//     if (drawingStatus === "closed_for_today") return t("closed_for_today");

//     return statusMessage == "Betting Closed" || statusMessage == "投注已关闭，等待开奖结果。" ? t("betting_closed") : (statusMessage || t("betting_closed"));
//   };

//   const videoId = streamUrl.split("/embed/")[1]?.split("?")[0] ?? "";
//   const watchUrl = `https://www.youtube.com/watch?v=${videoId}`;

//   if (showClosed) {
//     return (
//       <div
//         className="game-stream flex h-[40vh] lg:h-full w-full lg:w-[45vw] relative overflow-hidden"
//         style={{
//           background: "linear-gradient(160deg, #0d0518 0%, #080612 40%, #060510 70%, #04040b 100%)",
//           animation: "closedFadeIn 1s ease both",
//         }}
//       >
//         <div className="relative z-10 flex flex-col items-center justify-center w-full h-full gap-3 px-5">
          
//           <div
//             className="flex flex-col items-center gap-1"
//             style={{ animation: "fadeUp 0.45s 0.05s cubic-bezier(0.22,1,0.36,1) both" }}
//           >
//             <div
//               style={{
//                 fontSize: "2.6rem",
//                 lineHeight: 1,
//                 filter: "drop-shadow(0 0 16px rgba(167,139,250,0.35))",
//                 animation: "closedFloat 6s ease-in-out infinite",
//               }}
//             >
//               🌙
//             </div>
//           </div>

//           <div
//             className="flex flex-col items-center gap-2 text-center"
//             style={{ animation: "fadeUp 0.4s 0.12s cubic-bezier(0.22,1,0.36,1) both" }}
//           >
//             <p
//               className="text-white/80 font-black"
//               style={{ fontSize: "0.75rem", letterSpacing: "0.22em" }}
//             >
//               {t("today_betting_closed")}
//             </p>
//             <p
//               style={{
//                 fontSize: "0.38rem",
//                 letterSpacing: "0.28em",
//                 color: "rgba(167,139,250,0.35)",
//                 fontWeight: 500,
//               }}
//             >
//               {t("betting_ended_rest")}
//             </p>
//           </div>

//           <div
//             className="mt-2 w-full flex flex-col items-center gap-2.5 rounded-2xl px-4 py-3 text-center"
//             style={{
//               maxWidth: 210,
//               background: "rgba(255,255,255,0.03)",
//               border: "1px solid rgba(167,139,250,0.12)",
//               boxShadow: "0 0 24px rgba(79,50,180,0.06) inset",
//               animation: "fadeUp 0.7s 0.4s ease both",
//             }}
//           >
//             <p
//               className="text-amber-400/90 font-black"
//               style={{ fontSize: "0.52rem", letterSpacing: "0.04em" }}
//             >
//               {t("good_luck_tomorrow")}
//             </p>

//             <div
//               style={{
//                 width: "70%",
//                 height: 1,
//                 background: "rgba(255,255,255,0.06)",
//               }}
//             />

//             <div className="flex flex-col items-center gap-1">
//               <p
//                 style={{
//                   fontSize: "0.38rem",
//                   color: "rgba(255,255,255,0.35)",
//                   letterSpacing: "0.12em",
//                 }}
//               >
//                 {t("daily_betting_hours")}
//               </p>

//               <div className="flex items-center gap-2">
//                 <div className="flex flex-col items-center">
//                   <p
//                     className="text-white/80 font-black"
//                     style={{ fontSize: "0.6rem", letterSpacing: "0.06em" }}
//                   >
//                     12:00 PM
//                   </p>
//                   <p
//                     style={{
//                       fontSize: "0.34rem",
//                       color: "rgba(255,255,255,0.25)",
//                     }}
//                   >
//                     {t("start")}
//                   </p>
//                 </div>

//                 <div
//                   style={{
//                     width: 18,
//                     height: 1,
//                     background: "rgba(167,139,250,0.35)",
//                   }}
//                 />

//                 <div className="flex flex-col items-center">
//                   <p
//                     className="text-white/80 font-black"
//                     style={{ fontSize: "0.6rem", letterSpacing: "0.06em" }}
//                   >
//                     12:00 AM
//                   </p>
//                   <p
//                     style={{
//                       fontSize: "0.34rem",
//                       color: "rgba(255,255,255,0.25)",
//                     }}
//                   >
//                     {t("end")}
//                   </p>
//                 </div>
//               </div>
//             </div>

//             <div
//               style={{
//                 width: "70%",
//                 height: 1,
//                 background: "rgba(255,255,255,0.06)",
//               }}
//             />

//             <p
//               style={{
//                 fontSize: "0.4rem",
//                 color: "rgba(167,139,250,0.6)",
//                 letterSpacing: "0.06em",
//                 fontWeight: 600,
//               }}
//             >
//               {t("dont_miss_tomorrow")}
//             </p>
//           </div>
//         </div>
//       </div>
//     );
//   }

//   return (
//     <div
//       ref={containerRef}
//       className="game-stream flex h-[40vh] lg:h-full w-full lg:w-[45vw] overflow-hidden relative bg-[#0a0a0c]"
//     >
//       <div className="flex-1 flex flex-col relative overflow-hidden">
//         <div className={`${statusBg()} px-3 py-1 text-center shrink-0`}>
//           <div className="flex items-center justify-center gap-2">
//             <span className="text-[0.55rem] font-medium tracking-widest uppercase text-white/90">
//               {waitView ? <DrawWaitFlag state={waitView} t={t} /> : getStatusDisplay()}
//             </span>
//           </div>
//         </div>

//         <div className="relative bg-[#0f0f12] border-b border-white/5 py-1 text-center shrink-0">
//           <span className="text-amber-400/70 text-[0.6rem] tracking-widest font-mono">
//             {t("round_prefix")} {formatId(currentDrawing?.id)} {t("round_suffix")}
//           </span>

//           <a
//             href={watchUrl}
//             target="_blank"
//             rel="noopener noreferrer"
//             aria-label={t("youtubeLive")}
//             title={t("youtubeLive")}
//             className="absolute right-1.5 top-1/2 -translate-y-1/2 flex items-center justify-center w-6 h-6 md:w-7 md:h-7 rounded-full hover:scale-110 active:scale-90 transition-transform duration-200"
//             style={{
//               background: "linear-gradient(135deg, #dc2626, #991b1b)",
//               border: "1px solid rgba(255,255,255,0.2)",
//               boxShadow: "0 0 6px rgba(220,38,38,0.45), 0 1px 3px rgba(0,0,0,0.5)",
//               textDecoration: "none",
//             }}
//           >
//             <svg viewBox="0 0 24 24" fill="white" className="w-2.5 h-2.5 md:w-3 md:h-3">
//               <path d="M23.498 6.186a3.016 3.016 0 0 0-2.122-2.136C19.505 3.545 12 3.545 12 3.545s-7.505 0-9.377.505A3.017 3.017 0 0 0 .502 6.186C0 8.07 0 12 0 12s0 3.93.502 5.814a3.016 3.016 0 0 0 2.122 2.136c1.871.505 9.376.505 9.376.505s7.505 0 9.377-.505a3.015 3.015 0 0 0 2.122-2.136C24 15.93 24 12 24 12s0-3.93-.502-5.814zM9.545 15.568V8.432L15.818 12l-6.273 3.568z"/>
//             </svg>
//           </a>
//         </div>

//         <div className="flex-1 relative bg-[#080a08] overflow-hidden">
//           {showCurtain && (
//             <div className="absolute inset-0 z-50 overflow-hidden">
//               <div
//                 className="absolute top-0 left-0 w-1/2 h-full"
//                 style={{
//                   background: "linear-gradient(110deg, #1a0a2e 0%, #2d1b4e 30%, #1a0a2e 70%, #0d0518 100%)",
//                   animation: animateCurtain ? "curtainOpenLeft 0.8s cubic-bezier(0.4, 0, 0.2, 1) forwards" : "none",
//                   transform: animateCurtain ? "translateX(-100%)" : "translateX(0%)",
//                   boxShadow: "5px 0 25px rgba(0,0,0,0.5), inset -2px 0 5px rgba(255,215,0,0.15)",
//                 }}
//               >
//                 <div className="absolute inset-0" style={{ 
//                   background: "repeating-linear-gradient(90deg, transparent, transparent 25px, rgba(0,0,0,0.25) 25px, rgba(0,0,0,0.35) 28px)",
//                 }} />
//                 <div className="absolute right-0 top-0 bottom-0 w-px bg-gradient-to-b from-amber-500/60 via-amber-400/30 to-amber-500/60" />
//               </div>
              
//               <div
//                 className="absolute top-0 right-0 w-1/2 h-full"
//                 style={{
//                   background: "linear-gradient(250deg, #1a0a2e 0%, #2d1b4e 30%, #1a0a2e 70%, #0d0518 100%)",
//                   animation: animateCurtain ? "curtainOpenRight 0.8s cubic-bezier(0.4, 0, 0.2, 1) forwards" : "none",
//                   transform: animateCurtain ? "translateX(100%)" : "translateX(0%)",
//                   boxShadow: "-5px 0 25px rgba(0,0,0,0.5), inset 2px 0 5px rgba(255,215,0,0.1)",
//                 }}
//               >
//                 <div className="absolute inset-0" style={{ 
//                   background: "repeating-linear-gradient(90deg, transparent, transparent 25px, rgba(0,0,0,0.25) 25px, rgba(0,0,0,0.35) 28px)",
//                 }} />
//                 <div className="absolute left-0 top-0 bottom-0 w-px bg-gradient-to-b from-amber-500/60 via-amber-400/30 to-amber-500/60" />
//               </div>

//               <div className="absolute top-0 left-0 right-0 h-3 bg-gradient-to-b from-[#d4af37] via-[#b8942e] to-[#8b6914]" />
//               <div className="absolute top-3 left-0 right-0 h-0.5 bg-gradient-to-r from-transparent via-amber-500/60 to-transparent" />
              
//               <div className="absolute top-0 left-[15%] w-2 h-4 rounded-full bg-gradient-to-b from-amber-400 to-amber-700 shadow-md" />
//               <div className="absolute top-0 left-[30%] w-2 h-4 rounded-full bg-gradient-to-b from-amber-400 to-amber-700 shadow-md" />
//               <div className="absolute top-0 left-[50%] w-2 h-4 rounded-full bg-gradient-to-b from-amber-400 to-amber-700 shadow-md" />
//               <div className="absolute top-0 left-[70%] w-2 h-4 rounded-full bg-gradient-to-b from-amber-400 to-amber-700 shadow-md" />
//               <div className="absolute top-0 left-[85%] w-2 h-4 rounded-full bg-gradient-to-b from-amber-400 to-amber-700 shadow-md" />

//               <div
//                 className="absolute inset-0 flex flex-col items-center justify-center gap-3"
//                 style={{
//                   background: "radial-gradient(ellipse at center, #0f0a1a 0%, #050308 100%)",
//                   animation: "curtainReveal 0.5s ease-out 0.4s both",
//                 }}
//               >
//                 <div className="absolute inset-6 pointer-events-none">
//                   <div className="absolute top-0 left-0 w-12 h-12 border-t-2 border-l-2 border-amber-500/40 rounded-tl-lg" />
//                   <div className="absolute top-0 right-0 w-12 h-12 border-t-2 border-r-2 border-amber-500/40 rounded-tr-lg" />
//                   <div className="absolute bottom-0 left-0 w-12 h-12 border-b-2 border-l-2 border-amber-500/40 rounded-bl-lg" />
//                   <div className="absolute bottom-0 right-0 w-12 h-12 border-b-2 border-r-2 border-amber-500/40 rounded-br-lg" />
//                 </div>

//                 <div className="absolute top-0 left-1/4 w-32 h-32 rounded-full bg-amber-500/5 blur-3xl" />
//                 <div className="absolute top-0 right-1/4 w-32 h-32 rounded-full bg-amber-500/5 blur-3xl" />

//                 <div
//                   style={{
//                     fontSize: "2rem",
//                     filter: "drop-shadow(0 0 15px rgba(212,175,55,0.4))",
//                     animation: "closedFloat 4s ease-in-out infinite",
//                   }}
//                 >
//                   🎭
//                 </div>
                
//                 <div className="flex flex-col items-center gap-2 text-center">
//                   <p
//                     className="font-black tracking-widest"
//                     style={{
//                       fontSize: "0.8rem",
//                       background: "linear-gradient(135deg, #d4af37, #f5e6a3, #d4af37)",
//                       backgroundSize: "200% auto",
//                       WebkitBackgroundClip: "text",
//                       WebkitTextFillColor: "transparent",
//                       animation: "goldShimmer 2s linear infinite",
//                     }}
//                   >
//                     {t("stream_offline")}
//                   </p>
//                   <p                    className="text-amber-400/50 text-[0.55rem] tracking-wide"
//                     style={{ letterSpacing: "0.12em" }}
//                   >
//                     {t("please_wait")}
//                   </p>
//                 </div>

//                 <div className="flex gap-2 mt-1">
//                   {[0, 1, 2, 3, 4].map((i) => (
//                     <div
//                       key={i}
//                       className="rounded-full bg-amber-500/40"
//                       style={{
//                         width: 3,
//                         height: 3,
//                         animation: `softPulse 1.5s ease-in-out ${i * 0.2}s infinite`,
//                       }}
//                     />
//                   ))}
//                 </div>

//                 <div className="absolute bottom-8 left-1/3 right-1/3 h-px bg-gradient-to-r from-transparent via-amber-500/40 to-transparent" />
//               </div>
//             </div>
//           )}

//           <div className="portrait-live-stage relative w-full h-full flex items-center justify-center">
//   {!isStreamPaused && (
//     <iframe
//       ref={iframeRef}
//       className="w-auto h-full aspect-[9/16] mx-auto"
//       src={`${streamUrl}?autoplay=1&mute=1&enablejsapi=1&playsinline=1`}
//       allow="accelerometer; gyroscope; autoplay; encrypted-media; picture-in-picture; fullscreen"
//       allowFullScreen
//       onLoad={handleIframeLoad}
//     />
//   )}
// </div>

//           {isLoading && !isStreamPaused && (
//             <div
//               className="absolute inset-0 z-45 flex flex-col items-center justify-center gap-4"
//               style={{
//                 background: "linear-gradient(160deg, #0d0518 0%, #080612 40%, #060510 70%, #04040b 100%)",
//                 animation: "loadingFade 0.5s ease both",
//               }}
//             >
//               <div className="relative flex flex-col items-center gap-3">
//                 <div
//                   className="relative"
//                   style={{
//                     width: "60px",
//                     height: "60px",
//                   }}
//                 >
//                   <div
//                     style={{
//                       position: "absolute",
//                       inset: 0,
//                       border: "2px solid rgba(251,191,36,0.08)",
//                       borderRadius: "50%",
//                     }}
//                   />
                  
//                   <div
//                     style={{
//                       position: "absolute",
//                       inset: 0,
//                       borderRadius: "50%",
//                       border: "3px solid transparent",
//                       borderTop: "3px solid #fbbf24",
//                       borderRight: "3px solid #f59e0b",
//                       borderBottom: "3px solid rgba(251,191,36,0.3)",
//                       animation: "loadingSpin 0.8s linear infinite",
//                       boxShadow: "0 0 30px rgba(251,191,36,0.1)",
//                     }}
//                   />
                  
//                   <div
//                     style={{
//                       position: "absolute",
//                       inset: "40%",
//                       borderRadius: "50%",
//                       background: "radial-gradient(circle, #fbbf24, #f59e0b)",
//                       animation: "loadingPulse 1.5s ease-in-out infinite",
//                       boxShadow: "0 0 20px rgba(251,191,36,0.2)",
//                     }}
//                   />
//                 </div>

//                 <div className="flex flex-col items-center gap-2 text-center">
//                   <p
//                     className="font-black tracking-widest"
//                     style={{
//                       fontSize: "0.65rem",
//                       background: "linear-gradient(135deg, #fbbf24, #f59e0b, #fbbf24)",
//                       backgroundSize: "200% auto",
//                       WebkitBackgroundClip: "text",
//                       WebkitTextFillColor: "transparent",
//                       animation: "goldShimmer 2s linear infinite",
//                       letterSpacing: "0.15em",
//                     }}
//                   >
//                     {t("prepare")}
//                   </p>
//                   <p
//                     className="text-white/30 text-[0.42rem] tracking-wider"
//                     style={{ letterSpacing: "0.12em" }}
//                   >
//                     {t('wait')}
//                   </p>
//                 </div>

//                 <div className="flex gap-2 mt-1">
//                   {[0, 1, 2, 3, 4].map((i) => (
//                     <div
//                       key={i}
//                       className="rounded-full"
//                       style={{
//                         width: "4px",
//                         height: "4px",
//                         background: i % 2 === 0 ? "#fbbf24" : "#f59e0b",
//                         animation: `dotBounce 1.4s ease-in-out ${i * 0.15}s infinite`,
//                         boxShadow: `0 0 8px rgba(251,191,36,${0.1 + i * 0.05})`,
//                       }}
//                     />
//                   ))}
//                 </div>

//                 <div className="absolute bottom-6 left-1/4 right-1/4 h-px bg-gradient-to-r from-transparent via-amber-500/20 to-transparent" />
//               </div>
//             </div>
//           )}

//           {blockControls && !isStreamPaused && !isLoading && (
//             <div
//               className="absolute inset-0 z-30"
//               style={{
//                 pointerEvents: "auto",
//                 background: "transparent",
//                 cursor: "default",
//               }}
//               onClick={(e) => {
//                 e.preventDefault();
//                 e.stopPropagation();
//               }}
//               onMouseMove={(e) => {
//                 e.preventDefault();
//                 e.stopPropagation();
//               }}
//               onMouseOver={(e) => {
//                 e.preventDefault();
//                 e.stopPropagation();
//               }}
//             />
//           )}

//           <div
//             className="absolute inset-0 z-10"
//             style={{
//               pointerEvents: "auto",
//               cursor: "default",
//               background: "transparent",
//               boxShadow: "none",
//             }}
//             onClick={(e) => {
//               e.preventDefault();
//               e.stopPropagation();
//             }}
//             onContextMenu={(e) => {
//               e.preventDefault();
//               e.stopPropagation();
//             }}
//           />

//           <div className="absolute top-2 left-2 z-50 flex flex-col items-start gap-0.5">
//             <div
//               className="flex items-center gap-1 px-1.5 py-0.5 rounded-md"
//               style={{
//                 background: "linear-gradient(135deg, rgba(220,38,38,0.85) 0%, rgba(185,28,28,0.9) 100%)",
//                 border: "1px solid rgba(255,100,100,0.35)",
//                 backdropFilter: "blur(6px)",
//                 boxShadow: "0 0 8px rgba(220,38,38,0.4), 0 1px 4px rgba(0,0,0,0.5)",
//                 pointerEvents: "auto",
//               }}
//             >
//               <span
//                 className="w-1.5 h-1.5 rounded-full bg-white shrink-0"
//                 style={{
//                   boxShadow: "0 0 4px rgba(255,255,255,0.8)",
//                   animation: "softPulse 1.5s ease-in-out infinite",
//                 }}
//               />
//               <span
//                 className="font-black text-white tracking-widest"
//                 style={{ fontSize: "0.35rem", letterSpacing: "0.1em", textShadow: "0 1px 2px rgba(0,0,0,0.4)" }}
//               >
//                 {t("live")}
//               </span>
//             </div>
            
//             <div
//               className="flex items-center gap-1 mt-3 px-1.5 py-0.5 rounded-b-sm"
//               style={{
//                 background: "rgba(255,255,210,0.08)",
//                 backdropFilter: "blur(8px)",
//                 border: "1px solid rgba(255,255,255,0.2)",
//                 borderRadius: "6px",
//                 boxShadow: "0 2px 6px rgba(0,0,0,0.2)",
//                 pointerEvents: "auto",
//               }}
//             >
//               <span
//                 className="w-1 h-1 rounded-full bg-green-400 shrink-0"
//                 style={{ 
//                   animation: "softPulse 2s ease-in-out infinite",
//                   boxShadow: "0 0 4px rgba(74,222,128,0.8)",
//                 }}
//               />
//               <span
//                 className="text-white font-medium"
//                 style={{ fontSize: "0.4rem", letterSpacing: "0.05em" }}
//               >
//                 {displayCount} {t("online")}
//               </span>
//             </div>
//           </div>

//           {!isStreamPaused && !isLoading && (
//             <button
//               onClick={reloadVideo}
//               className="portrait-video-action absolute top-2 right-2 z-20 flex items-center gap-1 px-1.5 py-0.5 rounded-md"
//               style={{
//                 background: "linear-gradient(135deg, rgba(59,130,246,0.85) 0%, rgba(37,99,235,0.9) 100%)",
//                 border: "1px solid rgba(96,165,250,0.35)",
//                 backdropFilter: "blur(6px)",
//                 boxShadow: "0 0 8px rgba(59,130,246,0.3), 0 1px 4px rgba(0,0,0,0.5)",
//                 pointerEvents: "auto",
//                 cursor: "pointer",
//               }}
//               title={t("refresh_video")} aria-label={t("refresh_video")}
//             >
//               <FaSync size={8} className="text-white/90" />
//               <span className="text-[0.4rem] font-medium text-white/90 tracking-wide">{t("refresh_video")}</span>
//             </button>
//           )}

//           <button
//             onClick={toggleFullscreen}
//             className="portrait-video-action hit-area absolute bottom-2 right-2 z-20 flex items-center gap-1.5 px-2.5 py-1.5 rounded-md bg-black/60 hover:bg-black/80 backdrop-blur-sm border border-white/20 transition-all duration-200"
//             style={{
//               pointerEvents: "auto",
//               cursor: "pointer",
//             }}
//           >
//             {isFullscreen ? (
//               <>
//                 <FaCompress size={12} className="text-white/80" />
//                 <span className="text-[0.45rem] font-medium text-white/80 tracking-wide">{t("exit_fullscreen")}</span>
//               </>
//             ) : (
//               <>
//                 <FaExpand size={12} className="text-white/80" />
//                 <span className="text-[0.45rem] font-medium text-white/80 tracking-wide">{t("fullscreen")}</span>
//               </>
//             )}
//           </button>

//           {showResults && (
//             <div
//               className="absolute inset-0 z-30 flex flex-col items-center justify-center gap-3 px-4"
//               style={{
//                 background: `linear-gradient(to bottom, #0a0a0c, ${outcomeBg})`,
//                 animation: "fadeUp 0.3s cubic-bezier(0.22,1,0.36,1) both",
//               }}
//             >
//               <p className="text-white/30 text-[0.5rem] tracking-[0.25em] uppercase font-medium">
//                 {t("round_prefix")} {formatId(drawingId || 0)} {t("round_suffix")} · {t("drawing_results_title")}
//               </p>

//               {!isRefund && (
//                 <div className="flex gap-3">
//                   {results.map((animal, i) => (
//                     <div
//                       key={i}
//                       className="flex flex-col items-center gap-1.5"
//                       style={{ animation: `scaleIn 0.3s ${0.05 + i * 0.05}s cubic-bezier(0.22,1,0.36,1) both` }}
//                     >
//                       <div
//                         className="w-12 h-12 rounded-lg overflow-hidden"
//                         style={{ border: `1.5px solid ${outcomeColor}50` }}
//                       >
//                         <img loading="lazy" decoding="async" src={animalImages[animal]} alt={getAnimalName(animal)} className="w-full h-full object-cover" />
//                       </div>
//                       <span className="text-[0.48rem] font-medium" style={{ color: `${outcomeColor}cc` }}>
//                         {getAnimalName(animal)}
//                       </span>
//                     </div>
//                   ))}
//                 </div>
//               )}

//               <div className="w-full max-w-[200px] h-px" style={{ background: `${outcomeColor}25` }} />

//               {!isRefund && snapshot && hasWon && (
//                 <div
//                   className="w-full max-w-[240px] rounded-xl px-3 py-3"
//                   style={{
//                     background: "linear-gradient(135deg, #031a0e 0%, #052e16 60%, #041f10 100%)",
//                     border: "1px solid #166534",
//                     animation: "fadeUp 0.35s 0.15s cubic-bezier(0.22,1,0.36,1) both, winGlow 2.5s ease-in-out 0.5s infinite",
//                   }}
//                 >
//                   <div className="flex items-center justify-between mb-2">
//                     <div className="flex flex-col gap-0.5">
//                       <span
//                         className="font-black tracking-wider"
//                         style={{
//                           fontSize: "0.6rem",
//                           background: "linear-gradient(90deg, #4ade80, #86efac, #4ade80)",
//                           backgroundSize: "200% auto",
//                           WebkitBackgroundClip: "text",
//                           WebkitTextFillColor: "transparent",
//                           animation: "goldShimmer 2.5s linear infinite",
//                         }}
//                       >
//                         {t("congrats_winner")}
//                       </span>
//                       <span style={{ fontSize: "0.36rem", color: "rgba(134,239,172,0.5)", letterSpacing: "0.1em" }}>
//                         {t("good_fortune")}
//                       </span>
//                     </div>
//                     <div className="flex flex-col items-end">
//                       <span
//                         className="font-black"
//                         style={{
//                           fontSize: "0.72rem",
//                           background: "linear-gradient(135deg, #4ade80, #86efac)",
//                           WebkitBackgroundClip: "text",
//                           WebkitTextFillColor: "transparent",
//                         }}
//                       >
//                         +{snapshot.total_won.toLocaleString()}
//                       </span>
//                       <span style={{ fontSize: "0.32rem", color: "rgba(74,222,128,0.5)" }}>{t("credited")}</span>
//                     </div>
//                   </div>

//                   <div style={{ height: 1, background: "rgba(74,222,128,0.12)", marginBottom: 6 }} />

//                   <div className="space-y-1.5">
//                     {snapshot.bets.one_number.map((bet: BetDetails, i: number) => (
//                       <div key={i} className="flex justify-between items-center text-[0.44rem]">
//                         <div className="flex items-center gap-1">
//                           <div className="w-5 h-5 rounded overflow-hidden shrink-0" style={{ border: "1px solid rgba(74,222,128,0.4)" }}>
//                             <img loading="lazy" decoding="async" src={animalImages[bet.animal ?? ""]} alt={getAnimalName(bet.animal ?? "")} className="w-full h-full object-cover" />
//                           </div>
//                           <span style={{ color: "rgba(134,239,172,0.6)" }}>{getAnimalName(bet.animal ?? "")}</span>
//                         </div>
//                         <div className="flex items-center gap-1.5">
//                           <span style={{ color: "rgba(255,255,255,0.2)" }}>{bet.amount.toLocaleString()}</span>
//                           <span style={{ color: "rgba(74,222,128,0.5)" }}>×{bet.multiplier}</span>
//                           <span className="font-bold" style={{ color: "#4ade80" }}>{bet.win_amount.toLocaleString()} Ks</span>
//                         </div>
//                       </div>
//                     ))}
//                     {snapshot.bets.two_number.map((bet: BetDetails, i: number) => (
//                       <div key={i} className="flex justify-between items-center text-[0.44rem]">
//                         <div className="flex items-center gap-1">
//                           <div className="w-5 h-5 rounded overflow-hidden shrink-0" style={{ border: "1px solid rgba(74,222,128,0.4)" }}>
//                             <img loading="lazy" decoding="async" src={animalImages[bet.animal1 ?? ""]} alt={getAnimalName(bet.animal1 ?? "")} className="w-full h-full object-cover" />
//                           </div>
//                           <div className="w-5 h-5 rounded overflow-hidden shrink-0" style={{ border: "1px solid rgba(74,222,128,0.4)" }}>
//                             <img loading="lazy" decoding="async" src={animalImages[bet.animal2 ?? ""]} alt={getAnimalName(bet.animal2 ?? "")} className="w-full h-full object-cover" />
//                           </div>
//                           <span style={{ color: "rgba(134,239,172,0.6)" }}>
//                             {getAnimalName(bet.animal1 ?? "")} · {getAnimalName(bet.animal2 ?? "")}
//                           </span>
//                         </div>
//                         <div className="flex items-center gap-1.5">
//                           <span style={{ color: "rgba(255,255,255,0.2)" }}>{bet.amount.toLocaleString()}</span>
//                           <span style={{ color: "rgba(74,222,128,0.5)" }}>×{bet.multiplier}</span>
//                           <span className="font-bold" style={{ color: "#4ade80" }}>{bet.win_amount.toLocaleString()} Ks</span>
//                         </div>
//                       </div>
//                     ))}
//                   </div>
//                 </div>
//               )}

//               {!isRefund && !hasWon && (
//                 <div
//                   className="flex flex-col items-center gap-1.5 rounded-xl px-5 py-3"
//                   style={{
//                     background: "linear-gradient(135deg, #120505 0%, #1a0505 60%, #0f0404 100%)",
//                     border: "1px solid rgba(248,113,113,0.2)",
//                     animation: "fadeUp 0.35s 0.15s cubic-bezier(0.22,1,0.36,1) both, loseShake 0.5s 0.4s ease both",
//                     minWidth: 160,
//                   }}
//                 >
//                   <span style={{ fontSize: "1.4rem", lineHeight: 1 }}>😔</span>
//                   <div className="flex flex-col items-center gap-0.5 text-center">
//                     <span
//                       className="font-black tracking-wide"
//                       style={{ fontSize: "0.6rem", color: "#f87171" }}
//                     >
//                       {t("no_win")}
//                     </span>
//                     <span style={{ fontSize: "0.38rem", color: "rgba(248,113,113,0.45)", letterSpacing: "0.08em" }}>
//                       {t("win_loss_normal")}
//                     </span>
//                   </div>
//                   <div style={{ width: "60%", height: 1, background: "rgba(248,113,113,0.1)" }} />
//                   <span
//                     style={{
//                       fontSize: "0.36rem",
//                       color: "rgba(255,255,255,0.2)",
//                       letterSpacing: "0.12em",
//                       textAlign: "center",
//                     }}
//                   >
//                     {t("comeback_next")}
//                   </span>
//                 </div>
//               )}

//               {isRefund && (
//                 <div
//                   className="text-center rounded-lg px-6 py-4"
//                   style={{
//                     background: outcomeBg,
//                     border: `1px solid ${outcomeBorder}`,
//                     animation: "fadeUp 0.35s 0.15s cubic-bezier(0.22,1,0.36,1) both",
//                   }}
//                 >
//                   <p className="text-amber-400 font-bold text-sm tracking-wide mb-1">{t("round_cancelled_full")}</p>
//                   <p className="text-amber-300/60 text-xs mb-0.5">{t("all_bets_refunded")}</p>
//                   <p className="text-white/20 text-[0.48rem] mb-2">{t("round_cancelled_refund")}</p>
//                   <p className="text-white/50 text-[0.46rem] mb-1.5">{t("refund_video_available")}</p>
//                   <a
//                     href="#testing-support-disabled"
//                     target="_blank"
//                     rel="noopener noreferrer"
//                     className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md font-bold"
//                     style={{
//                       fontSize: "0.48rem",
//                       background: "linear-gradient(135deg, #0088cc, #0066aa)",
//                       color: "#ffffff",
//                       textDecoration: "none",
//                       border: "1px solid rgba(0,136,204,0.5)",
//                       boxShadow: "0 0 10px rgba(0,136,204,0.3)",
//                     }}
//                   >
//                     <svg width="10" height="10" viewBox="0 0 24 24" fill="currentColor">
//                       <path d="M12 0C5.373 0 0 5.373 0 12s5.373 12 12 12 12-5.373 12-12S18.627 0 12 0zm5.562 8.248l-2.04 9.613c-.148.658-.537.818-1.084.508l-3-2.21-1.447 1.394c-.16.16-.295.295-.605.295l.213-3.053 5.56-5.023c.242-.213-.054-.333-.373-.12L7.19 14.053l-2.948-.924c-.64-.203-.654-.64.136-.948l11.527-4.444c.537-.194 1.006.131.657.511z"/>
//                     </svg>
//                     {t("view_refund_proof")}
//                   </a>
//                 </div>
//               )}

//               <div className="absolute bottom-0 left-0 right-0">
//                 <div className="text-center py-1">
//                   <span className="text-white/15 text-[0.38rem] font-mono tracking-widest">
//                     {t("countdown_to_next")} {countdown}{t("seconds")}
//                   </span>
//                 </div>
//                 <div
//                   className="h-[2px]"
//                   style={{
//                     background: outcomeColor,
//                     opacity: 0.6,
//                     transformOrigin: "left center",
//                     animation: "barShrink 10s linear forwards",
//                   }}
//                 />
//               </div>
//             </div>
//           )}

//           {showCancelled && !showResults && (
//             <div
//               className="absolute inset-0 z-30 flex flex-col items-center justify-center gap-3 px-4"
//               style={{
//                 background: "linear-gradient(to bottom, #0a0a0c, #130f08)",
//                 animation: "fadeUp 0.3s cubic-bezier(0.22,1,0.36,1) both",
//               }}
//             >
//               <div style={{ fontSize: "1.6rem", animation: "fadeUp 0.25s cubic-bezier(0.22,1,0.36,1) both" }}>⚠️</div>

//               <div className="flex flex-col items-center gap-1 text-center">
//                 <p
//                   className="text-amber-400 font-black text-xs tracking-widest uppercase"
//                   style={{ animation: "fadeUp 0.35s 0.05s cubic-bezier(0.22,1,0.36,1) both" }}
//                 >
//                   {t("betting_cancelled")}
//                 </p>
//                 <p
//                   className="text-amber-300/50 text-[0.48rem] tracking-wide"
//                   style={{ animation: "fadeUp 0.35s 0.1s cubic-bezier(0.22,1,0.36,1) both" }}
//                 >
//                   {t("this_round_cancelled")}
//                 </p>
//               </div>

//               <div
//                 className="w-full max-w-[160px] h-px"
//                 style={{
//                   background: "rgba(251,191,36,0.2)",
//                   animation: "fadeUp 0.35s 0.12s cubic-bezier(0.22,1,0.36,1) both",
//                 }}
//               />

//               <div
//                 className="rounded-lg px-5 py-3 text-center"
//                 style={{
//                   background: "rgba(251,191,36,0.06)",
//                   border: "1px solid rgba(251,191,36,0.15)",
//                   animation: "fadeUp 0.35s 0.15s cubic-bezier(0.22,1,0.36,1) both",
//                 }}
//               >
//                 <p className="text-amber-300/80 text-[0.52rem] font-bold mb-0.5">{t("all_bets_refunded")}</p>
//                 <p className="text-white/25 text-[0.42rem] mb-2">{t("round_cancelled_refund")}</p>
//                 <p className="text-white/50 text-[0.42rem] mb-1.5">{t("refund_video_available")}</p>
//                 <a
//                   href="#testing-support-disabled"
//                   target="_blank"
//                   rel="noopener noreferrer"
//                   className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md font-bold"
//                   style={{
//                     fontSize: "0.46rem",
//                     background: "linear-gradient(135deg, #0088cc, #0066aa)",
//                     color: "#ffffff",
//                     textDecoration: "none",
//                     border: "1px solid rgba(0,136,204,0.5)",
//                     boxShadow: "0 0 10px rgba(0,136,204,0.3)",
//                   }}
//                 >
//                   <svg width="10" height="10" viewBox="0 0 24 24" fill="currentColor">
//                     <path d="M12 0C5.373 0 0 5.373 0 12s5.373 12 12 12 12-5.373 12-12S18.627 0 12 0zm5.562 8.248l-2.04 9.613c-.148.658-.537.818-1.084.508l-3-2.21-1.447 1.394c-.16.16-.295.295-.605.295l.213-3.053 5.56-5.023c.242-.213-.054-.333-.373-.12L7.19 14.053l-2.948-.924c-.64-.203-.654-.64.136-.948l11.527-4.444c.537-.194 1.006.131.657.511z"/>
//                   </svg>
//                   {t("view_refund_proof")}
//                 </a>
//               </div>
//             </div>
//           )}
//         </div>


//       </div>

//       <div
//         className={`flex flex-col shrink-0 relative transition-all duration-400 ${
//           isCollapsed
//             ? "w-0 opacity-0 pointer-events-none"
//             : "w-[42%] md:w-[220px] lg:w-[240px] opacity-100"
//         } border-l border-white/5`}
//         style={{ background: "#0d0d10" }}
//       >
//         <div className="flex items-center justify-between px-2.5 py-2 border-b border-white/5 shrink-0">
//           <div className="flex items-center gap-1.5">
//             <div
//               className="w-1.5 h-1.5 rounded-full bg-green-500"
//               style={{ animation: "softPulse 2s ease-in-out infinite" }}
//             />
//             <span className="text-[0.42rem] uppercase tracking-[0.2em] text-white/35 font-medium">
//               {t("real_time_updates")}
//             </span>
//           </div>
//           <button
//             onClick={() => setIsCollapsed(true)}
//             className="hit-area flex items-center gap-1 px-2 py-1 rounded-md bg-white/8 hover:bg-white/15 border border-white/10 hover:border-white/25 text-white/50 hover:text-white/90 transition-all duration-150"
//           >
//             <FaCaretRight size={10} />
//             <span className="text-[0.45rem] font-bold uppercase tracking-wide">{t("hide")}</span>
//           </button>
//         </div>

//         <div
//           ref={scrollRef}
//           className={`flex-1 overflow-y-auto py-1.5 px-2 space-y-1 scrollbar-hide transition-opacity duration-400 ${
//             showResults || showCancelled ? "opacity-20" : "opacity-100"
//           }`}
//         >
//           {transactions.map((tx, i) => (
//             <div
//               key={tx.id}
//               className="px-2 py-1.5 rounded"
//               style={{ background: "rgba(255,255,255,0.03)" }}
//             >
//               {tx.type === "notification" ? (
//                 <p className="text-[0.45rem] leading-relaxed text-amber-400/80 break-words whitespace-normal">
//                   {tx.message}
//                 </p>
//               ) : (
//                 <p className="text-[0.45rem] leading-relaxed text-white/40 break-words whitespace-normal">
//                   <span className="text-white/70 font-medium">{tx.username}</span>{" "}
//                   {tx.type === "bet" && <span className="text-blue-400/70">{t("bet")} {animalEmojis[i % animalEmojis.length]}</span>}
//                   {tx.type === "recharge" && <span className="text-green-400/70">{t("recharge")}</span>}
//                   {tx.type === "withdraw" && <span className="text-red-400/70">{t("withdraw")}</span>}
//                   {tx.amount > 0 && (
//                     <span className="text-amber-400/60 font-mono ml-1">{tx.amount.toLocaleString()}</span>
//                   )}
//                 </p>
//               )}
//             </div>
//           ))}
//         </div>

//         {showResults && (
//           <div
//             className="absolute inset-x-0 z-30 flex flex-col items-center justify-center gap-2 px-3 py-4"
//             style={{
//               top: "29px", bottom: "26px",
//               background: `linear-gradient(to bottom, #0d0d10, ${outcomeBg})`,
//               borderTop: `1px solid ${outcomeBorder}50`,
//               borderBottom: `1px solid ${outcomeBorder}50`,
//               animation: "fadeUp 0.3s cubic-bezier(0.22,1,0.36,1) both",
//             }}
//           >
//             {!isRefund && (
//               <div className="flex gap-1.5">
//                 {results.map((animal, i) => (
//                   <div
//                     key={i}
//                     className="w-8 h-8 rounded-md overflow-hidden"
//                     style={{
//                       border: `1.5px solid ${outcomeColor}40`,
//                       animation: `scaleIn 0.3s ${i * 0.05}s cubic-bezier(0.22,1,0.36,1) both`,
//                     }}
//                   >
//                     <img loading="lazy" decoding="async" src={animalImages[animal]} alt={getAnimalName(animal)} className="w-full h-full object-cover" />
//                   </div>
//                 ))}
//               </div>
//             )}
//             {!isRefund && snapshot && hasWon && (
//               <div className="text-center">
//                 <p
//                   className="font-black mb-0.5"
//                   style={{
//                     fontSize: "0.55rem",
//                     background: "linear-gradient(90deg, #4ade80, #86efac, #4ade80)",
//                     backgroundSize: "200% auto",
//                     WebkitBackgroundClip: "text",
//                     WebkitTextFillColor: "transparent",
//                     animation: "goldShimmer 2s linear infinite",
//                   }}
//                 >
//                   {t("congrats_winner")}
//                 </p>
//                 <p className="text-green-300 font-semibold text-sm">+{snapshot.total_won.toLocaleString()} Ks</p>
//                 <p style={{ fontSize: "0.34rem", color: "rgba(134,239,172,0.4)", marginTop: 2 }}>{t("good_fortune")}</p>
//               </div>
//             )}
//             {!isRefund && !hasWon && (
//               <div className="text-center">
//                 <p style={{ fontSize: "1rem", lineHeight: 1, marginBottom: 4 }}>😔</p>
//                 <p className="font-bold" style={{ fontSize: "0.5rem", color: "#f87171", marginBottom: 2 }}>{t("no_win")}</p>
//                 <p style={{ fontSize: "0.36rem", color: "rgba(248,113,113,0.4)" }}>{t("comeback_next")}</p>
//               </div>
//             )}
//             {isRefund && (
//               <div className="text-center px-2">
//                 <p className="text-amber-400 font-bold text-xs mb-1">{t("betting_cancelled")}</p>
//                 <p className="text-amber-300/50 text-[0.44rem] leading-relaxed mb-1.5">{t("all_bets_refunded_short")}</p>
//                 <a
//                   href="#testing-support-disabled"
//                   target="_blank"
//                   rel="noopener noreferrer"
//                   className="inline-flex items-center gap-1 px-2 py-1 rounded font-bold"
//                   style={{
//                     fontSize: "0.4rem",
//                     background: "linear-gradient(135deg, #0088cc, #0066aa)",
//                     color: "#ffffff",
//                     textDecoration: "none",
//                     border: "1px solid rgba(0,136,204,0.4)",
//                   }}
//                 >
//                   <svg width="8" height="8" viewBox="0 0 24 24" fill="currentColor">
//                     <path d="M12 0C5.373 0 0 5.373 0 12s5.373 12 12 12 12-5.373 12-12S18.627 0 12 0zm5.562 8.248l-2.04 9.613c-.148.658-.537.818-1.084.508l-3-2.21-1.447 1.394c-.16.16-.295.295-.605.295l.213-3.053 5.56-5.023c.242-.213-.054-.333-.373-.12L7.19 14.053l-2.948-.924c-.64-.203-.654-.64.136-.948l11.527-4.444c.537-.194 1.006.131.657.511z"/>
//                   </svg>
//                   {t("view_refund_proof")}
//                 </a>
//               </div>
//             )}
//             <div className="flex gap-1 mt-1">
//               {[...Array(10)].map((_, i) => (
//                 <div
//                   key={i}
//                   className="w-1 h-1 rounded-full transition-all duration-500"
//                   style={{ background: i < (10 - countdown) ? "rgba(255,255,255,0.08)" : outcomeColor }}
//                 />
//               ))}
//             </div>
//           </div>
//         )}

//         {showCancelled && !showResults && (
//           <div
//             className="absolute inset-x-0 z-30 flex flex-col items-center justify-center gap-2 px-3"
//             style={{
//               top: "29px", bottom: "26px",
//               background: "linear-gradient(to bottom, #0d0d10, #130f08)",
//               borderTop: "1px solid rgba(251,191,36,0.15)",
//               borderBottom: "1px solid rgba(251,191,36,0.15)",
//               animation: "fadeUp 0.3s cubic-bezier(0.22,1,0.36,1) both",
//             }}
//           >
//             <span style={{ fontSize: "1.1rem" }}>⚠️</span>
//             <p className="text-amber-400 font-bold text-[0.44rem] tracking-widest uppercase text-center">
//               {t("betting_cancelled")}
//             </p>
//             <p className="text-amber-300/40 text-[0.38rem] text-center mb-1">{t("all_bets_refunded_text")}</p>
//             <a
//               href="#testing-support-disabled"
//               target="_blank"
//               rel="noopener noreferrer"
//               className="inline-flex items-center gap-1 px-2 py-1 rounded font-bold"
//               style={{
//                 fontSize: "0.4rem",
//                 background: "linear-gradient(135deg, #0088cc, #0066aa)",
//                 color: "#ffffff",
//                 textDecoration: "none",
//                 border: "1px solid rgba(0,136,204,0.4)",
//               }}
//             >
//               <svg width="8" height="8" viewBox="0 0 24 24" fill="currentColor">
//                 <path d="M12 0C5.373 0 0 5.373 0 12s5.373 12 12 12 12-5.373 12-12S18.627 0 12 0zm5.562 8.248l-2.04 9.613c-.148.658-.537.818-1.084.508l-3-2.21-1.447 1.394c-.16.16-.295.295-.605.295l.213-3.053 5.56-5.023c.242-.213-.054-.333-.373-.12L7.19 14.053l-2.948-.924c-.64-.203-.654-.64.136-.948l11.527-4.444c.537-.194 1.006.131.657.511z"/>
//               </svg>
//               {t("view_refund_proof")}
//             </a>
//           </div>
//         )}

//         <div className="px-2.5 py-1.5 border-t border-white/5 flex justify-between shrink-0">
//         </div>
//       </div>

 
//       {isCollapsed && isRegistered && (
//         <button
//           onClick={() => setIsCollapsed(false)}
//           className="absolute right-0 top-1/2 -translate-y-1/2 z-30 flex items-center gap-2 px-3 py-2 bg-[#1a1a1f] hover:bg-[#252530] border-l border-t border-b border-white/10 hover:border-white/20 text-white/40 hover:text-white/80 transition-all duration-150 rounded-l-lg"
//         >
//           <FaEye size={11} />
//           <span className="text-[0.4rem] font-bold uppercase tracking-widest whitespace-nowrap">
//             {t("real_time_updates")}
//           </span>
//         </button>
//       )}
//     </div>
//   );
// };

// // Set to false to keep the YouTube player mounted after each result screen
// // (saves several MB per round) and just tell it to keep playing.
// const RELOAD_STREAM_AFTER_RESULTS = true;

// export default Streamer;
import { FaEye, FaCaretRight, FaExpand, FaCompress, FaSync } from "react-icons/fa";
import { useState, useEffect, useRef, useCallback } from "react";
import { useOutletContext } from "react-router-dom";
import { useGame } from "../hooks/useGame";
import { DrawWaitFlag, RefundNotice } from "./drawWait";
import PlayerNotice from "./livePlayerNotice";
import { EndedScreen } from "./endedScreen";
import { injectKeyframes, animalEmojis } from "./streamerShared";
import type { Transaction } from "./streamerShared";
import { useDrawWaitView } from "../hooks/useDrawWait";
import type { BetDetails } from "../hooks/useGame";


type Language = "ch" | "my";


const getLanguage = (): Language => {
  const saved = localStorage.getItem("language") as Language;
  return saved === "ch" || saved === "my" ? saved : "my";
};

const t = (key: string): string => {
  const lang = getLanguage();
  return translate(key, lang);
};



const animalImages: Record<string, string> = {
  Tiger:    "tiger.png",
  Elephant: "elephant.png",
  Fish:     "fish.png",
  Tortoise: "tortoise.png",
  Chicken:  "chicken.png",
  Shrimp:   "shrimp.png",
  "ကျား":   "tiger.png",
  "ဆင်":    "elephant.png",
  "ငါး":    "fish.png",
  "လိပ်":   "tortoise.png",
  "ကြက်":   "chicken.png",
  "ပုဇွန်": "shrimp.png",
};

const animalNamesChinese: Record<string, string> = {
  "ကျား":   "虎",
  "ဆင်":    "象",
  "ငါး":    "鱼",
  "လိပ်":   "龟",
  "ကြက်":   "鸡",
  "ပုဇွန်": "虾",
  Tiger:    "虎",
  Elephant: "象",
  Fish:     "鱼",
  Tortoise: "龟",
  Chicken:  "鸡",
  Shrimp:   "虾",
};

const animalNamesMyanmar: Record<string, string> = {
  "ကျား":   "ကျား",
  "ဆင်":    "ဆင်",
  "ငါး":    "ငါး",
  "လိပ်":   "လိပ်",
  "ကြက်":   "ကြက်",
  "ပုဇွန်": "ပုဇွန်",
  Tiger:    "ကျား",
  Elephant: "ဆင်",
  Fish:     "ငါး",
  Tortoise: "လိပ်",
  Chicken:  "ကြက်",
  Shrimp:   "ပုဇွန်",
};

// Animal name in the selected language (Chinese or Myanmar)
const getAnimalName = (animal: string): string =>
  getLanguage() === "my"
    ? (animalNamesMyanmar[animal] ?? animal)
    : (animalNamesChinese[animal] ?? animal);


export const OnlineCount = () => {
  const { game } = useOutletContext<{ game: ReturnType<typeof useGame> }>();
  const realCount = game?.onlineUsersCount ?? 0;
  const count = realCount;

  return (
    <span className="text-[0.42rem] font-bold text-green-400 flex items-center gap-1">
      <span
        className="w-1.5 h-1.5 rounded-full bg-green-400 inline-block"
        style={{ animation: "softPulse 2s ease-in-out infinite" }}
      />
      {count} {t("online")}
    </span>
  );
};

const Streamer = ({isRegistered}: { isRegistered: boolean }) => {
  useEffect(() => { injectKeyframes(); }, []);

  const { game } = useOutletContext<{ game: ReturnType<typeof useGame> }>();
  const {
    currentDrawing, drawingResults, statusMessage,
    canBet, drawingStatus, clearPersonalResult,
    notifications, personalResult,
    settings,
    onlineUsersCount,
    drawWait,
  } = game;

  // waiting-for-the-draw flag (shown in the stream flag stack, not in the top bar)
  const waitView = useDrawWaitView(drawWait, drawingStatus, currentDrawing?.id);

  const streamUrl = settings?.video ?? "";
  const videoStatus = settings?.video_status ?? "pause";
  // Live area is server-controlled (GET /live-display + `live_display_changed`):
  //  custom announcement -> card in the player area; live ended -> "live stopped" text in the player area.
  // Both are independent from Game Status and never change game/payment open-close.
  const liveDisplay = (game as any).liveDisplay as import("../utils/api").LiveDisplay | null | undefined;
  const customMode = liveDisplay?.mode === "custom";
  const liveEnded = !customMode && !!liveDisplay?.live_ended;
  const isStreamPaused = streamUrl === "paused" || videoStatus === "pause" || customMode || liveEnded;

  const [transactions, setTransactions]     = useState<Transaction[]>([]);
  const [isCollapsed, setIsCollapsed]       = useState(true);
  const [showResults, setShowResults]       = useState(false);
  const [showCancelled, setShowCancelled]   = useState(false);
  const [showClosed, setShowClosed]         = useState(false);
  const [results, setResults]               = useState<string[]>([]);
  const [drawingId, setDrawingId]           = useState<number | null>(null);
  const [countdown, setCountdown]           = useState(10);
  const [snapshot, setSnapshot]             = useState<{
    has_won: boolean;
    total_won: number;
    bets: { one_number: BetDetails[]; two_number: BetDetails[] };
  } | null>(null);
  const [bettingCountdown, setBettingCountdown] = useState<number | null>(null);
  const [isFullscreen, setIsFullscreen] = useState(false);
  const [showCurtain, setShowCurtain] = useState(false);
  const [animateCurtain, setAnimateCurtain] = useState(false);
  const [blockControls, setBlockControls] = useState(false);
  const [videoReady, setVideoReady] = useState(false);
  const [isLoading, setIsLoading] = useState(true);

  const scrollRef             = useRef<HTMLDivElement>(null);
  const iframeRef             = useRef<HTMLIFrameElement>(null);
  const [playerReloadToken,setPlayerReloadToken]=useState(0);
  const containerRef          = useRef<HTMLDivElement>(null);
  const resultsTimerRef       = useRef<ReturnType<typeof setTimeout> | null>(null);
  const countdownIntervalRef  = useRef<ReturnType<typeof setInterval> | null>(null);
  const cancelledTimerRef     = useRef<ReturnType<typeof setTimeout> | null>(null);
  const processedDrawingIdRef = useRef<number | null>(null);
  const clearResultRef        = useRef(clearPersonalResult);
  const personalResultRef     = useRef(personalResult);
  const bettingIntervalRef    = useRef<ReturnType<typeof setInterval> | null>(null);
  const previousShowResultsRef = useRef(showResults);
  const prevPausedRef         = useRef(isStreamPaused);
  const BASE_URL = TEST_SERVER_ORIGIN;

  const displayCount = onlineUsersCount;

  const toggleFullscreen = useCallback(() => {
    setIsCollapsed(true)
    if (!containerRef.current) return;
    
    if (!isFullscreen) {
      if (containerRef.current.requestFullscreen) {
        containerRef.current.requestFullscreen();
      }
    } else {
      if (document.exitFullscreen) {
        document.exitFullscreen();
      }
    }
  }, [isFullscreen]);

  const reloadVideo = useCallback(() => {
    if(streamUrl&&!isStreamPaused){setVideoReady(false);setIsLoading(true);setBlockControls(true);setPlayerReloadToken(value=>value+1)}
  },[streamUrl,isStreamPaused]);

  useEffect(() => {
    const handleFullscreenChange = () => {
      setIsFullscreen(!!document.fullscreenElement);
    };
    
    document.addEventListener('fullscreenchange', handleFullscreenChange);
    return () => document.removeEventListener('fullscreenchange', handleFullscreenChange);
  }, []);

  const fetchRemainingTime = useCallback(async () => {
    try {
      if (document.hidden) return null; // no polling while the app is in the background
      const response = await fetch(`${BASE_URL}/api/time`);
      const data = await response.json();
      return data.remaining_sec;
    } catch (error) {
      console.error('Failed to fetch remaining time:', error);
      return null;
    }
  }, []);

  useEffect(() => {
    if (!canBet || drawingStatus === "closed_for_today") return;
    
    const updateCountdown = async () => {
      const remaining = await fetchRemainingTime();
      
      if (remaining !== null && remaining > 0) {
        setBettingCountdown(remaining);
        
        if (bettingIntervalRef.current) clearInterval(bettingIntervalRef.current);
        
        bettingIntervalRef.current = setInterval(() => {
          setBettingCountdown((prev) => {
            if (prev === null || prev <= 1) {
              if (bettingIntervalRef.current) clearInterval(bettingIntervalRef.current);
              return null;
            }
            return prev - 1;
          });
        }, 1000);
      } else if (remaining !== null && remaining <= 0) {
        setBettingCountdown(null);
      }
    };
    
    updateCountdown();
    
    const intervalId = setInterval(updateCountdown, 5000);
    
    return () => {
      if (bettingIntervalRef.current) clearInterval(bettingIntervalRef.current);
      clearInterval(intervalId);
    };
  }, [canBet, drawingStatus, fetchRemainingTime]);

  useEffect(() => { clearResultRef.current = clearPersonalResult; }, [clearPersonalResult]);
  useEffect(() => { personalResultRef.current = personalResult; }, [personalResult]);

  useEffect(() => {
    if (streamUrl && !showResults && !showCancelled && !showClosed && !videoReady) {
      setBlockControls(true);
      setIsLoading(true);
    }
  }, [streamUrl, showResults, showCancelled, showClosed, videoReady]);

  useEffect(() => {
    const handleBonusModalClose = () => {
      if (streamUrl && !isStreamPaused && !showResults && !showCancelled && !showClosed) {
        setBlockControls(true);
        setIsLoading(true);
        setTimeout(() => {
          setBlockControls(false);
          setIsLoading(false);
        }, 6000);
      }
    };

    window.addEventListener('bonusModalClosed', handleBonusModalClose);
    
    return () => {
      window.removeEventListener('bonusModalClosed', handleBonusModalClose);
    };
  }, [streamUrl, isStreamPaused, showResults, showCancelled, showClosed]);

  const handleIframeLoad = useCallback(() => {
    if (streamUrl) {
      setVideoReady(true);
      setIsLoading(false);
      
      setTimeout(() => {
        setBlockControls(false);
      }, 2500);
    }
  }, [streamUrl]);

  // Pause -> close the curtain immediately. Resume -> remove it.
  useEffect(() => {
    if (isStreamPaused) {
      setShowCurtain(true);
      setAnimateCurtain(true);
      const timer = setTimeout(() => {
        setAnimateCurtain(false);
      }, 800);
      return () => clearTimeout(timer);
    } else {
      setShowCurtain(false);
      setAnimateCurtain(false);
    }
  }, [isStreamPaused]);

  // On resume the iframe remounts, so show the loading overlay until it loads.
  useEffect(() => {
    if (prevPausedRef.current && !isStreamPaused) {
      setIsLoading(true);
      setBlockControls(true);
    }
    prevPausedRef.current = isStreamPaused;
  }, [isStreamPaused]);


   
  // Returning from another app: nudge the player to resume instead of reloading anything.
  useEffect(() => {
    const resumeStream = () => {
      if (document.visibilityState !== "visible") return;
      iframeRef.current?.contentWindow?.postMessage(
        JSON.stringify({ event: "command", func: "playVideo", args: [] }),
        "*"
      );
    };
    document.addEventListener("visibilitychange", resumeStream);
    window.addEventListener("pageshow", resumeStream);
    return () => {
      document.removeEventListener("visibilitychange", resumeStream);
      window.removeEventListener("pageshow", resumeStream);
    };
  }, []);

  useEffect(() => {
    setTransactions(previous => [...previous.filter(item => item.type !== "notification"),
      ...notifications.map((notification, index) => ({
        id: 'notification_' + index, type: "notification" as const,
        message: notification.message, amount: 0,
        timestamp: new Date(notification.timestamp).getTime(),
      }))].slice(-20));
  }, [notifications]);

  useEffect(() => {
    if ((drawingStatus === "cancelled_refund" || drawingStatus === "game_paused") && !showResults) {
      setShowCancelled(true);
      if (cancelledTimerRef.current) clearTimeout(cancelledTimerRef.current);
      cancelledTimerRef.current = setTimeout(() => {
        setShowCancelled(false);
      }, 10000);
    } else if (drawingStatus !== "cancelled_refund" && drawingStatus !== "game_paused") {
      setShowCancelled(false);
      if (cancelledTimerRef.current) clearTimeout(cancelledTimerRef.current);
    }
  }, [drawingStatus, showResults]);

  useEffect(() => () => {
    if (cancelledTimerRef.current) clearTimeout(cancelledTimerRef.current);
  }, []);


  useEffect(() => { setShowClosed(drawingStatus === 'closed_for_today' && !showResults); }, [drawingStatus, showResults]);

  useEffect(() => {
    if (drawingStatus === "closed_for_today") return;

    const valid = drawingResults?.length > 0 && drawingResults.every((r) => r !== "none");
    const isNew = currentDrawing?.id && processedDrawingIdRef.current !== currentDrawing.id;
    if (!valid || !isNew) return;

    processedDrawingIdRef.current = currentDrawing!.id;

    if (resultsTimerRef.current) clearTimeout(resultsTimerRef.current);
    if (countdownIntervalRef.current) clearInterval(countdownIntervalRef.current);

    const hasWon = Boolean(personalResult?.has_won && Number(personalResult.drawing_id) === currentDrawing?.id);

    setSnapshot(hasWon && personalResult ? {
      has_won: true,
      total_won: personalResult.total_won,
      bets: {
        one_number: personalResult.bets.one_number,
        two_number: personalResult.bets.two_number,
      },
    } : null);

    setResults(drawingResults);
    setDrawingId(currentDrawing!.id);
    setShowResults(true);
    setShowCancelled(false);
    setCountdown(10);

    countdownIntervalRef.current = setInterval(() => {
      setCountdown((p) => (p <= 1 ? 0 : p - 1));
    }, 1000);

    resultsTimerRef.current = setTimeout(() => {
      setShowResults(false);
      setResults([]);
      setSnapshot(null);
      clearResultRef.current?.();
      if (countdownIntervalRef.current) {
        clearInterval(countdownIntervalRef.current);
        countdownIntervalRef.current = null;
      }

    }, 10000);
  }, [personalResult, drawingResults, currentDrawing?.id]);

  useEffect(() => {
    if (previousShowResultsRef.current === true && showResults === false && !showCancelled && streamUrl && !isStreamPaused && iframeRef.current) {
      if (RELOAD_STREAM_AFTER_RESULTS) {
        setVideoReady(false);
        setIsLoading(true);
        setPlayerReloadToken(value=>value+1);
      } else {
        iframeRef.current.contentWindow?.postMessage(
          JSON.stringify({ event: "command", func: "playVideo", args: [] }),
          "*"
        );
      }
    }
    previousShowResultsRef.current = showResults;
  }, [showResults, showCancelled, streamUrl, isStreamPaused]);



  useEffect(() => () => {
    if (resultsTimerRef.current) clearTimeout(resultsTimerRef.current);
    if (countdownIntervalRef.current) clearInterval(countdownIntervalRef.current);
  }, []);

  useEffect(() => {
    if(currentDrawing?.status !== 'active' || currentDrawing.resultOne !== 'none' || !results.includes('refund'))return;
    if(resultsTimerRef.current)clearTimeout(resultsTimerRef.current);
    if(countdownIntervalRef.current)clearInterval(countdownIntervalRef.current);
    setShowResults(false);setResults([]);setShowCancelled(false);
  }, [currentDrawing?.id, results]);

  useEffect(() => {
    if(!showResults || !personalResult?.has_won || Number(personalResult.drawing_id)!==drawingId)return;
    setSnapshot({has_won:true,total_won:personalResult.total_won,bets:personalResult.bets});
  }, [personalResult, drawingId, showResults]);

  const formatId = (id?: number) => (id ? id.toString() : "—");

  const statusBg = useCallback(() => {
    if (canBet) return "bg-green-700";
    if (drawingStatus === "results_announced") return "bg-amber-700";
    if (drawingStatus === "cancelled_refund") return "bg-gray-600";
    if (drawingStatus === "closed_for_today") return "bg-purple-900";
    return "bg-red-800";
  }, [canBet, drawingStatus]);

  const isRefund = results.some((r) => r === "refund");
  const hasWon = snapshot?.has_won ?? false;

  const outcomeColor = hasWon ? "#4ade80" : isRefund ? "#fbbf24" : "#f87171";
  const outcomeBg = hasWon ? "#052e16" : isRefund ? "#1c1008" : "#1a0505";
  const outcomeBorder = hasWon ? "#166534" : isRefund ? "#92400e" : "#7f1d1d";

  const getStatusDisplay = () => {
    if (canBet) {
      if (bettingCountdown !== null && bettingCountdown > 0) {
        const mins = Math.floor(bettingCountdown / 60);
        const secs = bettingCountdown % 60;
        const timeString = `${mins.toString().padStart(2, '0')}:${secs.toString().padStart(2, '0')}`;
        return t("betting_closing_soon").replace("{time}", timeString);
      }
      return t("betting_open");
    }
    if (drawingStatus === "results_announced") return t("results_announced");
    if (drawingStatus === "cancelled_refund") return t("round_cancelled");
    if (drawingStatus === "closed_for_today") return t("closed_for_today");

    return statusMessage == "Betting Closed" || statusMessage == translate("betting_closed") ? t("betting_closed") : (statusMessage || t("betting_closed"));
  };

  const videoId = streamUrl.split("/embed/")[1]?.split("?")[0] ?? "";
  const watchUrl = `https://www.youtube.com/watch?v=${videoId}`;

  if(currentDrawing?.tilted_video&&currentDrawing.tilted_video.status!=="complete")return <TiltedReplayPanel key={currentDrawing.id} round={currentDrawing.id} evidence={currentDrawing.tilted_video}/>;





  if (currentDrawing?.game_paused && !showResults && !showCancelled) return <PausedScreen />;
  if (showClosed) return <EndedScreen t={t} />;

  return (
    <div
      ref={containerRef}
      className="flex h-[40vh] lg:h-full w-full lg:w-[45vw] overflow-hidden relative isolate bg-[#0a0a0c]"
    >
      <div className="flex-1 flex flex-col relative overflow-hidden">
        <LiveToolbar round={`${t('round_prefix')} ${formatId(currentDrawing?.id)}`} status={waitView ? <DrawWaitFlag state={waitView} t={t} /> : getStatusDisplay()} tone={statusBg()} url={watchUrl} label={t('youtubeLive')} />

        <div className="flex-1 relative bg-[#080a08] overflow-hidden">
          {showCurtain && !isStreamPaused && (
            <div className="absolute inset-0 z-50 overflow-hidden">
              <div
                className="absolute top-0 left-0 w-1/2 h-full"
                style={{
                  background: "linear-gradient(110deg, #1a0a2e 0%, #2d1b4e 30%, #1a0a2e 70%, #0d0518 100%)",
                  animation: animateCurtain ? "curtainOpenLeft 0.8s cubic-bezier(0.4, 0, 0.2, 1) forwards" : "none",
                  transform: animateCurtain ? "translateX(-100%)" : "translateX(0%)",
                  boxShadow: "5px 0 25px rgba(0,0,0,0.5), inset -2px 0 5px rgba(255,215,0,0.15)",
                }}
              >
                <div className="absolute inset-0" style={{ 
                  background: "repeating-linear-gradient(90deg, transparent, transparent 25px, rgba(0,0,0,0.25) 25px, rgba(0,0,0,0.35) 28px)",
                }} />
                <div className="absolute right-0 top-0 bottom-0 w-px bg-gradient-to-b from-amber-500/60 via-amber-400/30 to-amber-500/60" />
              </div>
              
              <div
                className="absolute top-0 right-0 w-1/2 h-full"
                style={{
                  background: "linear-gradient(250deg, #1a0a2e 0%, #2d1b4e 30%, #1a0a2e 70%, #0d0518 100%)",
                  animation: animateCurtain ? "curtainOpenRight 0.8s cubic-bezier(0.4, 0, 0.2, 1) forwards" : "none",
                  transform: animateCurtain ? "translateX(100%)" : "translateX(0%)",
                  boxShadow: "-5px 0 25px rgba(0,0,0,0.5), inset 2px 0 5px rgba(255,215,0,0.1)",
                }}
              >
                <div className="absolute inset-0" style={{ 
                  background: "repeating-linear-gradient(90deg, transparent, transparent 25px, rgba(0,0,0,0.25) 25px, rgba(0,0,0,0.35) 28px)",
                }} />
                <div className="absolute left-0 top-0 bottom-0 w-px bg-gradient-to-b from-amber-500/60 via-amber-400/30 to-amber-500/60" />
              </div>

              <div className="absolute top-0 left-0 right-0 h-3 bg-gradient-to-b from-[#d4af37] via-[#b8942e] to-[#8b6914]" />
              <div className="absolute top-3 left-0 right-0 h-0.5 bg-gradient-to-r from-transparent via-amber-500/60 to-transparent" />
              
              <div className="absolute top-0 left-[15%] w-2 h-4 rounded-full bg-gradient-to-b from-amber-400 to-amber-700 shadow-md" />
              <div className="absolute top-0 left-[30%] w-2 h-4 rounded-full bg-gradient-to-b from-amber-400 to-amber-700 shadow-md" />
              <div className="absolute top-0 left-[50%] w-2 h-4 rounded-full bg-gradient-to-b from-amber-400 to-amber-700 shadow-md" />
              <div className="absolute top-0 left-[70%] w-2 h-4 rounded-full bg-gradient-to-b from-amber-400 to-amber-700 shadow-md" />
              <div className="absolute top-0 left-[85%] w-2 h-4 rounded-full bg-gradient-to-b from-amber-400 to-amber-700 shadow-md" />

              <div
                className="absolute inset-0 flex flex-col items-center justify-center gap-3"
                style={{
                  background: "radial-gradient(ellipse at center, #0f0a1a 0%, #050308 100%)",
                  animation: "curtainReveal 0.5s ease-out 0.4s both",
                }}
              >
                <div className="absolute inset-6 pointer-events-none">
                  <div className="absolute top-0 left-0 w-12 h-12 border-t-2 border-l-2 border-amber-500/40 rounded-tl-lg" />
                  <div className="absolute top-0 right-0 w-12 h-12 border-t-2 border-r-2 border-amber-500/40 rounded-tr-lg" />
                  <div className="absolute bottom-0 left-0 w-12 h-12 border-b-2 border-l-2 border-amber-500/40 rounded-bl-lg" />
                  <div className="absolute bottom-0 right-0 w-12 h-12 border-b-2 border-r-2 border-amber-500/40 rounded-br-lg" />
                </div>

                <div className="absolute top-0 left-1/4 w-32 h-32 rounded-full bg-amber-500/5 blur-3xl" />
                <div className="absolute top-0 right-1/4 w-32 h-32 rounded-full bg-amber-500/5 blur-3xl" />

                <div
                  style={{
                    fontSize: "2rem",
                    filter: "drop-shadow(0 0 15px rgba(212,175,55,0.4))",
                    animation: "closedFloat 4s ease-in-out infinite",
                  }}
                >
                  🎭
                </div>
                
                <div className="flex flex-col items-center gap-2 text-center">
                  <p
                    className="font-black tracking-widest"
                    style={{
                      fontSize: "0.8rem",
                      background: "linear-gradient(135deg, #d4af37, #f5e6a3, #d4af37)",
                      backgroundSize: "200% auto",
                      WebkitBackgroundClip: "text",
                      WebkitTextFillColor: "transparent",
                      animation: "goldShimmer 2s linear infinite",
                    }}
                  >
                    {t("stream_offline")}
                  </p>
                  <p                    className="text-amber-400/50 text-[0.55rem] tracking-wide"
                    style={{ letterSpacing: "0.12em" }}
                  >
                    {t("please_wait")}
                  </p>
                </div>

                <div className="flex gap-2 mt-1">
                  {[0, 1, 2, 3, 4].map((i) => (
                    <div
                      key={i}
                      className="rounded-full bg-amber-500/40"
                      style={{
                        width: 3,
                        height: 3,
                        animation: `softPulse 1.5s ease-in-out ${i * 0.2}s infinite`,
                      }}
                    />
                  ))}
                </div>

                <div className="absolute bottom-8 left-1/3 right-1/3 h-px bg-gradient-to-r from-transparent via-amber-500/40 to-transparent" />
              </div>
            </div>
          )}

          <div className="user-live-video-surface relative w-full h-full flex items-center justify-center bg-[#09090b]">
  {!isStreamPaused && streamUrl && (

              <LivePlayer key={streamUrl} reloadToken={playerReloadToken} iframeRef={iframeRef} src={streamUrl} title={t("youtubeLive")} onFrameLoad={handleIframeLoad}/>
  )}
  {isStreamPaused && <PlayerNotice liveDisplay={liveDisplay} t={t} />}
</div>

          {isLoading && !isStreamPaused && (
            <div
              className="absolute inset-0 z-45 flex flex-col items-center justify-center gap-4"
              style={{
                background: "linear-gradient(160deg, #0d0518 0%, #080612 40%, #060510 70%, #04040b 100%)",
                animation: "loadingFade 0.5s ease both",
              }}
            >
              <div className="relative flex flex-col items-center gap-3">
                <div
                  className="relative"
                  style={{
                    width: "60px",
                    height: "60px",
                  }}
                >
                  <div
                    style={{
                      position: "absolute",
                      inset: 0,
                      border: "2px solid rgba(251,191,36,0.08)",
                      borderRadius: "50%",
                    }}
                  />
                  
                  <div
                    style={{
                      position: "absolute",
                      inset: 0,
                      borderRadius: "50%",
                      border: "3px solid transparent",
                      borderTop: "3px solid #fbbf24",
                      borderRight: "3px solid #f59e0b",
                      borderBottom: "3px solid rgba(251,191,36,0.3)",
                      animation: "loadingSpin 0.8s linear infinite",
                      boxShadow: "0 0 30px rgba(251,191,36,0.1)",
                    }}
                  />
                  
                  <div
                    style={{
                      position: "absolute",
                      inset: "40%",
                      borderRadius: "50%",
                      background: "radial-gradient(circle, #fbbf24, #f59e0b)",
                      animation: "loadingPulse 1.5s ease-in-out infinite",
                      boxShadow: "0 0 20px rgba(251,191,36,0.2)",
                    }}
                  />
                </div>

                <div className="flex flex-col items-center gap-2 text-center">
                  <p
                    className="font-black tracking-widest"
                    style={{
                      fontSize: "0.65rem",
                      background: "linear-gradient(135deg, #fbbf24, #f59e0b, #fbbf24)",
                      backgroundSize: "200% auto",
                      WebkitBackgroundClip: "text",
                      WebkitTextFillColor: "transparent",
                      animation: "goldShimmer 2s linear infinite",
                      letterSpacing: "0.15em",
                    }}
                  >
                    {t("prepare")}
                  </p>
                  <p
                    className="text-white/30 text-[0.42rem] tracking-wider"
                    style={{ letterSpacing: "0.12em" }}
                  >
                    {t('wait')}
                  </p>
                </div>

                <div className="flex gap-2 mt-1">
                  {[0, 1, 2, 3, 4].map((i) => (
                    <div
                      key={i}
                      className="rounded-full"
                      style={{
                        width: "4px",
                        height: "4px",
                        background: i % 2 === 0 ? "#fbbf24" : "#f59e0b",
                        animation: `dotBounce 1.4s ease-in-out ${i * 0.15}s infinite`,
                        boxShadow: `0 0 8px rgba(251,191,36,${0.1 + i * 0.05})`,
                      }}
                    />
                  ))}
                </div>

                <div className="absolute bottom-6 left-1/4 right-1/4 h-px bg-gradient-to-r from-transparent via-amber-500/20 to-transparent" />
              </div>
            </div>
          )}

          {blockControls && !isStreamPaused && !isLoading && (
            <div
              className="absolute inset-0 z-30"
              style={{
                pointerEvents: "auto",
                background: "transparent",
                cursor: "default",
              }}
              onClick={(e) => {
                e.preventDefault();
                e.stopPropagation();
              }}
              onMouseMove={(e) => {
                e.preventDefault();
                e.stopPropagation();
              }}
              onMouseOver={(e) => {
                e.preventDefault();
                e.stopPropagation();
              }}
            />
          )}

          <div
            className="absolute inset-0 z-10"
            style={{
              pointerEvents: isStreamPaused ? "none" : "auto",
              cursor: "default",
              background: "transparent",
              boxShadow: "none",
            }}
            onClick={(e) => {
              e.preventDefault();
              e.stopPropagation();
            }}
            onContextMenu={(e) => {
              e.preventDefault();
              e.stopPropagation();
            }}
          />

          <div className="absolute top-2 left-2 z-50 flex flex-col items-start gap-0.5">
            <div
              className="flex items-center gap-0.5 px-1 py-0.5 rounded-md"
              style={{
                background: "linear-gradient(135deg, rgba(220,38,38,0.85) 0%, rgba(185,28,28,0.9) 100%)",
                border: "1px solid rgba(255,100,100,0.35)",
                backdropFilter: "blur(6px)",
                boxShadow: "0 0 8px rgba(220,38,38,0.4), 0 1px 4px rgba(0,0,0,0.5)",
                pointerEvents: "auto",
              }}
            >
              <span
                className="w-1.5 h-1.5 rounded-full bg-white shrink-0"
                style={{
                  boxShadow: "0 0 4px rgba(255,255,255,0.8)",
                  animation: "softPulse 1.5s ease-in-out infinite",
                }}
              />
              <span
                className="font-black text-white tracking-widest"
                style={{ fontSize: "0.35rem", letterSpacing: "0.1em", textShadow: "0 1px 2px rgba(0,0,0,0.4)" }}
              >
                {t("live")}
              </span>
            </div>
            
            <div
              className="flex items-center gap-1 mt-3 px-1.5 py-0.5 rounded-b-sm"
              style={{
                background: "rgba(255,255,210,0.08)",
                backdropFilter: "blur(8px)",
                border: "1px solid rgba(255,255,255,0.2)",
                borderRadius: "6px",
                boxShadow: "0 2px 6px rgba(0,0,0,0.2)",
                pointerEvents: "auto",
              }}
            >
              <span
                className="w-1 h-1 rounded-full bg-green-400 shrink-0"
                style={{ 
                  animation: "softPulse 2s ease-in-out infinite",
                  boxShadow: "0 0 4px rgba(74,222,128,0.8)",
                }}
              />
              <span
                className="text-white font-medium"
                style={{ fontSize: "0.4rem", letterSpacing: "0.05em" }}
              >
                {displayCount} {t("online")}
              </span>
            </div>
            
          </div>

          {!isStreamPaused && !isLoading && (
            <button
              onClick={reloadVideo}
              className="absolute top-2 right-2 z-20 flex items-center gap-1 px-1.5 py-0.5 rounded-md"
              style={{
                background: "linear-gradient(135deg, rgba(59,130,246,0.85) 0%, rgba(37,99,235,0.9) 100%)",
                border: "1px solid rgba(96,165,250,0.35)",
                backdropFilter: "blur(6px)",
                boxShadow: "0 0 8px rgba(59,130,246,0.3), 0 1px 4px rgba(0,0,0,0.5)",
                pointerEvents: "auto",
                cursor: "pointer",
              }}
              title={t("refresh_video")} aria-label={t("refresh_video")}
            >
              <FaSync size={8} className="text-white/90" />
              <span className="text-[0.4rem] font-medium text-white/90 tracking-wide">{t("refresh_video")}</span>
            </button>
          )}

          <button
            onClick={toggleFullscreen}
            className="hit-area absolute bottom-2 right-2 z-20 flex items-center gap-1.5 px-2.5 py-1.5 rounded-md bg-black/60 hover:bg-black/80 backdrop-blur-sm border border-white/20 transition-all duration-200"
            style={{
              pointerEvents: "auto",
              cursor: "pointer",
            }}
          >
            {isFullscreen ? (
              <>
                <FaCompress size={12} className="text-white/80" />
                <span className="text-[0.45rem] font-medium text-white/80 tracking-wide">{t("exit_fullscreen")}</span>
              </>
            ) : (
              <>
                <FaExpand size={12} className="text-white/80" />
                <span className="text-[0.45rem] font-medium text-white/80 tracking-wide">{t("fullscreen")}</span>
              </>
            )}
          </button>

          {showResults && <RoundResultOverlay results={results} roundNumber={drawingId} countdown={countdown} t={t} images={animalImages} totalWon={snapshot?.total_won ?? 0} reason={currentDrawing?.cancel_reason} />}

          {showCancelled && !showResults && (
            <div
              className="absolute inset-0 z-30 flex flex-col items-center justify-center gap-3 px-4"
              style={{
                background: "linear-gradient(to bottom, #0a0a0c, #130f08)",
                animation: "fadeUp 0.3s cubic-bezier(0.22,1,0.36,1) both",
              }}
            >
              <RefundNotice t={t} variant="full" />
            </div>
          )}
        </div>


      </div>

      <div
        className={`flex flex-col shrink-0 relative transition-all duration-400 ${
          isCollapsed
            ? "w-0 opacity-0 pointer-events-none"
            : "w-[42%] md:w-[220px] lg:w-[240px] opacity-100"
        } border-l border-white/5`}
        style={{ background: "#0d0d10" }}
      >
        <div className="flex items-center justify-between px-2.5 py-2 border-b border-white/5 shrink-0">
          <div className="flex items-center gap-1.5">
            <div
              className="w-1.5 h-1.5 rounded-full bg-green-500"
              style={{ animation: "softPulse 2s ease-in-out infinite" }}
            />
            <span className="text-[0.42rem] uppercase tracking-[0.2em] text-white/35 font-medium">
              {t("real_time_updates")}
            </span>
          </div>
          <button
            onClick={() => setIsCollapsed(true)}
            className="hit-area flex items-center gap-1 px-2 py-1 rounded-md bg-white/8 hover:bg-white/15 border border-white/10 hover:border-white/25 text-white/50 hover:text-white/90 transition-all duration-150"
          >
            <FaCaretRight size={10} />
            <span className="text-[0.45rem] font-bold uppercase tracking-wide">{t("hide")}</span>
          </button>
        </div>

        <div
          ref={scrollRef}
          className={`flex-1 overflow-y-auto py-1.5 px-2 space-y-1 scrollbar-hide transition-opacity duration-400 ${
            showResults || showCancelled ? "opacity-20" : "opacity-100"
          }`}
        >
          {transactions.map((tx, i) => (
            <div
              key={tx.id}
              className="px-2 py-1.5 rounded"
              style={{ background: "rgba(255,255,255,0.03)" }}
            >
              {tx.type === "notification" ? (
                <p className="text-[0.45rem] leading-relaxed text-amber-400/80 break-words whitespace-normal">
                  {tx.message}
                </p>
              ) : (
                <p className="text-[0.45rem] leading-relaxed text-white/40 break-words whitespace-normal">
                  <span className="text-white/70 font-medium">{tx.username}</span>{" "}
                  {tx.type === "bet" && <span className="text-blue-400/70">{t("bet")} {animalEmojis[i % animalEmojis.length]}</span>}
                  {tx.type === "recharge" && <span className="text-green-400/70">{t("recharge")}</span>}
                  {tx.type === "withdraw" && <span className="text-red-400/70">{t("withdraw")}</span>}
                  {tx.amount > 0 && (
                    <span className="text-amber-400/60 font-mono ml-1">{tx.amount.toLocaleString()}</span>
                  )}
                </p>
              )}
            </div>
          ))}
        </div>

        {showResults && (
          <div
            className="absolute inset-x-0 z-30 flex flex-col items-center justify-center gap-2 px-3 py-4"
            style={{
              top: "29px", bottom: "26px",
              background: `linear-gradient(to bottom, #0d0d10, ${outcomeBg})`,
              borderTop: `1px solid ${outcomeBorder}50`,
              borderBottom: `1px solid ${outcomeBorder}50`,
              animation: "fadeUp 0.3s cubic-bezier(0.22,1,0.36,1) both",
            }}
          >
            {!isRefund && (
              <div className="flex gap-1.5">
                {results.map((animal, i) => (
                  <div
                    key={i}
                    className="w-8 h-8 rounded-md overflow-hidden"
                    style={{
                      border: `1.5px solid ${outcomeColor}40`,
                      animation: `scaleIn 0.3s ${i * 0.05}s cubic-bezier(0.22,1,0.36,1) both`,
                    }}
                  >
                    <img loading="lazy" decoding="async" src={animalImages[animal]} alt={getAnimalName(animal)} className="w-full h-full object-cover" />
                  </div>
                ))}
              </div>
            )}
            {!isRefund && snapshot && hasWon && (
              <div className="text-center">
                <p
                  className="font-black mb-0.5"
                  style={{
                    fontSize: "0.55rem",
                    background: "linear-gradient(90deg, #4ade80, #86efac, #4ade80)",
                    backgroundSize: "200% auto",
                    WebkitBackgroundClip: "text",
                    WebkitTextFillColor: "transparent",
                    animation: "goldShimmer 2s linear infinite",
                  }}
                >
                  {t("congrats_winner")}
                </p>
                <p className="text-green-300 font-semibold text-sm">+{snapshot.total_won.toLocaleString()} {translate("currency_short")}</p>
                <p style={{ fontSize: "0.34rem", color: "rgba(134,239,172,0.4)", marginTop: 2 }}>{t("good_fortune")}</p>
              </div>
            )}
            {!isRefund && !hasWon && (
              <div className="text-center">
                <p style={{ fontSize: "1rem", lineHeight: 1, marginBottom: 4 }}>😔</p>
                <p className="font-bold" style={{ fontSize: "0.5rem", color: "#f87171", marginBottom: 2 }}>{t("no_win")}</p>
                <p style={{ fontSize: "0.36rem", color: "rgba(248,113,113,0.4)" }}>{t("comeback_next")}</p>
              </div>
            )}
            {isRefund && <RefundNotice t={t} variant="compact" />}
            <div className="flex gap-1 mt-1">
              {[...Array(10)].map((_, i) => (
                <div
                  key={i}
                  className="w-1 h-1 rounded-full transition-all duration-500"
                  style={{ background: i < (10 - countdown) ? "rgba(255,255,255,0.08)" : outcomeColor }}
                />
              ))}
            </div>
          </div>
        )}

        {showCancelled && !showResults && (
          <div
            className="absolute inset-x-0 z-30 flex flex-col items-center justify-center gap-2 px-3"
            style={{
              top: "29px", bottom: "26px",
              background: "linear-gradient(to bottom, #0d0d10, #130f08)",
              borderTop: "1px solid rgba(251,191,36,0.15)",
              borderBottom: "1px solid rgba(251,191,36,0.15)",
              animation: "fadeUp 0.3s cubic-bezier(0.22,1,0.36,1) both",
            }}
          >
            <RefundNotice t={t} variant="compact" />
          </div>
        )}

        <div className="px-2.5 py-1.5 border-t border-white/5 flex justify-between shrink-0">
        </div>
      </div>

 

      {isCollapsed && isRegistered && (
        <button
          onClick={() => setIsCollapsed(false)}
          className="absolute right-0 top-1/2 -translate-y-1/2 z-30 flex items-center gap-2 px-3 py-2 bg-[#1a1a1f] hover:bg-[#252530] border-l border-t border-b border-white/10 hover:border-white/20 text-white/40 hover:text-white/80 transition-all duration-150 rounded-l-lg"
        >
          <FaEye size={11} />
          <span className="text-[0.4rem] font-bold uppercase tracking-widest whitespace-nowrap">
            {t("real_time_updates")}
          </span>
        </button>
      )}
    </div>
  );
};


const RELOAD_STREAM_AFTER_RESULTS = true;

export default Streamer;
