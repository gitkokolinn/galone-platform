import RoundResultOverlay from "./roundResultOverlay";
import { DrawWaitFlag, RefundNotice } from './drawWait';
import { useDrawWaitView } from '../hooks/useDrawWait';
import { PausedScreen } from './endedScreen';
import { translate } from '../i18n';
import { TEST_SERVER_ORIGIN } from "../config";
// import { FaEye, FaCaretRight, FaExpand, FaCompress } from "react-icons/fa";
// import { useState, useEffect, useRef, useCallback } from "react";
// import { useOutletContext } from "react-router-dom";
// import { useGame } from "../hooks/useGame";
// import type { BetDetails } from "../hooks/useGame";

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
//       {count} 在线
//     </span>
//   );
// };

// const Streamer = () => {
//   useEffect(() => { injectKeyframes(); }, []);

//   const { game } = useOutletContext<{ game: ReturnType<typeof useGame> }>();
//   const {
//     currentDrawing, drawingResults, statusMessage,
//     canBet, drawingStatus, clearPersonalResult,
//     notifications, personalResult,
//     settings,
//   } = game;

//   const streamUrl = settings?.video ?? "";

//   const [transactions, setTransactions]     = useState<Transaction[]>([]);
//   const [isCollapsed, setIsCollapsed]       = useState(false);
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
//   const BASE_URL = TEST_SERVER_ORIGIN;

//   const toggleFullscreen = useCallback(() => {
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
//     if (!streamUrl) return;

//     if (iframeRef.current) {
//       iframeRef.current.src = `${streamUrl}?autoplay=1&mute=1&enablejsapi=1`;
//     }
//   }, [streamUrl]);
   
//   useEffect(() => {
//     let hasReloaded = false;
    
//     const handleVisibilityChange = () => {
//       if (document.visibilityState === "visible" && !hasReloaded) {
//         hasReloaded = true;
//         // window.location.reload();
//       }
//     };

//     const handleFocus = () => {
//       if (!hasReloaded) {
//         hasReloaded = true;
//         // window.location.reload();
//       }
//     };

//     const handlePageShow = (e: PageTransitionEvent) => {
//       if ((e.persisted || document.visibilityState === "visible") && !hasReloaded) {
//         hasReloaded = true;
//         // window.location.reload();
//       }
//     };

//     document.addEventListener("visibilitychange", handleVisibilityChange);
//     window.addEventListener("focus", handleFocus);
//     window.addEventListener("pageshow", handlePageShow);

//     return () => {
//       document.removeEventListener("visibilitychange", handleVisibilityChange);
//       window.removeEventListener("focus", handleFocus);
//       window.removeEventListener("pageshow", handlePageShow);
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
//           const combined = [...prev, ...newItems].slice(-50);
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

//     const matchingResult = personalResult && Number(personalResult.drawing_id) === currentDrawing?.id ? personalResult : null;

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

// 
//   const getStatusDisplay = () => {
//     if (canBet) {
//       if (bettingCountdown !== null && bettingCountdown > 0) {
//         const mins = Math.floor(bettingCountdown / 60);
//         const secs = bettingCountdown % 60;
//         const timeString = `${mins.toString().padStart(2, '0')}:${secs.toString().padStart(2, '0')}`;
//         return `本期已开始，欢迎投注。（${timeString}后封盘）`;
//       }
//       return "本期已开始，欢迎投注。";
//     }
//     if (drawingStatus === "results_announced") return "已开奖";
//     if (drawingStatus === "cancelled_refund") return "本局取消";
//     if (drawingStatus === "closed_for_today") return "今日已结束";
//     return statusMessage === "Betting Closed" ? "投注关闭" : (statusMessage || "投注关闭");
//   };

//   if (showClosed) {
//     return (
//       <div
//         className="flex h-[40vh] lg:h-full w-full lg:w-[45vw] relative overflow-hidden"
//         style={{
//           background: "linear-gradient(160deg, #0d0518 0%, #080612 40%, #060510 70%, #04040b 100%)",
//           animation: "closedFadeIn 1s ease both",
//         }}
//       >
//         {[...Array(32)].map((_, i) => (
//           <div
//             key={i}
//             className="absolute rounded-full bg-white"
//             style={{
//               width: i % 7 === 0 ? 2 : i % 3 === 0 ? 1.5 : 1,
//               height: i % 7 === 0 ? 2 : i % 3 === 0 ? 1.5 : 1,
//               top: `${Math.sin(i * 137.5) * 45 + 48}%`,
//               left: `${((i * 61) % 100)}%`,
//               opacity: 0.1 + (i % 4) * 0.08,
//               animation: `starTwinkle ${2.5 + (i % 6) * 0.5}s ease-in-out ${(i % 8) * 0.3}s infinite`,
//             }}
//           />
//         ))}

//         <div
//           className="absolute pointer-events-none"
//           style={{
//             top: "-10%", left: "15%", right: "15%", height: "55%",
//             background: "radial-gradient(ellipse at 50% 0%, rgba(79,50,180,0.12) 0%, transparent 70%)",
//           }}
//         />

//         <div
//           className="absolute bottom-0 left-0 right-0 pointer-events-none"
//           style={{
//             height: "28%",
//             background: "linear-gradient(to top, rgba(4,4,11,0.9) 0%, transparent 100%)",
//           }}
//         />

//         <div className="relative z-10 flex flex-col items-center justify-center w-full h-full gap-3 px-5">
//           <div
//             className="flex flex-col items-center gap-1"
//             style={{ animation: "fadeUp 0.45s 0.05s cubic-bezier(0.22,1,0.36,1) both" }}
//           >
//             <div
//               style={{
//                 fontSize: "2.6rem",
//                 lineHeight: 1,
//                 filter: "drop-shadow(0 0 16px rgba(167,139,250,0.35)) drop-shadow(0 0 6px rgba(255,255,255,0.1))",
//                 animation: "closedFloat 6s ease-in-out infinite",
//               }}
//             >
//               🌙
//             </div>
//             <div className="flex gap-2 mt-0.5" style={{ opacity: 0.5 }}>
//               <span style={{ fontSize: "0.5rem" }}>✦</span>
//               <span style={{ fontSize: "0.35rem", marginTop: 2 }}>✦</span>
//               <span style={{ fontSize: "0.5rem" }}>✦</span>
//             </div>
//           </div>

//           <div
//             className="flex flex-col items-center gap-1 text-center"
//             style={{ animation: "fadeUp 0.4s 0.12s cubic-bezier(0.22,1,0.36,1) both" }}
//           >
//             <p
//               className="text-white/80 font-black"
//               style={{ fontSize: "0.75rem", letterSpacing: "0.22em" }}
//             >
//               今日投注已截止
//             </p>
//             <p
//               style={{
//                 fontSize: "0.38rem",
//                 letterSpacing: "0.28em",
//                 color: "rgba(167,139,250,0.35)",
//                 fontWeight: 500,
//               }}
//             >
//               投注已結束，好好休息
//             </p>
//           </div>

//           <div
//             style={{
//               width: 48,
//               height: 1,
//               background: "linear-gradient(90deg, transparent, rgba(167,139,250,0.35), transparent)",
//               animation: "fadeUp 0.7s 0.38s ease both",
//             }}
//           />

//           <div
//             className="w-full flex flex-col items-center gap-2.5 rounded-2xl px-4 py-3 text-center"
//             style={{
//               maxWidth: 210,
//               background: "rgba(255,255,255,0.025)",
//               border: "1px solid rgba(167,139,250,0.1)",
//               boxShadow: "0 0 24px rgba(79,50,180,0.06) inset",
//               animation: "fadeUp 0.7s 0.48s ease both",
//             }}
//           >
//             <p
//               className="text-amber-400/90 font-black"
//               style={{ fontSize: "0.54rem", letterSpacing: "0.04em" }}
//             >
//               好运明日继续，大奖等你来拿！
//             </p>

//             <div style={{ width: "70%", height: 1, background: "rgba(255,255,255,0.05)" }} />

//             <div className="flex flex-col items-center gap-1">
//               <p style={{ fontSize: "0.4rem", color: "rgba(255,255,255,0.3)", letterSpacing: "0.12em" }}>
//                 每日投注开放时间（缅甸时间）
//               </p>
//               <div className="flex items-center gap-2">
//                 <div className="flex flex-col items-center">
//                   <p
//                     className="text-white/75 font-black"
//                     style={{ fontSize: "0.62rem", letterSpacing: "0.06em" }}
//                   >
//                     12:00 PM
//                   </p>
//                   <p style={{ fontSize: "0.36rem", color: "rgba(255,255,255,0.25)" }}>开始</p>
//                 </div>
//                 <div style={{ width: 18, height: 1, background: "rgba(167,139,250,0.3)" }} />
//                 <div className="flex flex-col items-center">
//                   <p
//                     className="text-white/75 font-black"
//                     style={{ fontSize: "0.62rem", letterSpacing: "0.06em" }}
//                   >
//                     12:00 AM
//                   </p>
//                   <p style={{ fontSize: "0.36rem", color: "rgba(255,255,255,0.25)" }}>截止</p>
//                 </div>
//               </div>
//             </div>

//             <div style={{ width: "70%", height: 1, background: "rgba(255,255,255,0.05)" }} />

//             <p
//               style={{
//                 fontSize: "0.41rem",
//                 color: "rgba(167,139,250,0.55)",
//                 letterSpacing: "0.06em",
//                 fontWeight: 600,
//               }}
//             >
//               明日准时开局 · 千万别错过！
//             </p>
//           </div>

//           <div
//             className="flex gap-2"
//             style={{ animation: "fadeUp 0.7s 0.62s ease both" }}
//           >
//             {[0, 1, 2].map((i) => (
//               <div
//                 key={i}
//                 className="rounded-full"
//                 style={{
//                   width: 3,
//                   height: 3,
//                   background: "rgba(139,92,246,0.4)",
//                   animation: `softPulse 2.2s ease-in-out ${i * 0.45}s infinite`,
//                 }}
//               />
//             ))}
//           </div>
//         </div>
//       </div>
//     );
//   }

//   return (
//     <div
//       ref={containerRef}
//       className="flex h-[40vh] lg:h-full w-full lg:w-[45vw] overflow-hidden relative bg-[#0a0a0c]"
//     >
//       <div className="flex-1 flex flex-col relative overflow-hidden">
//         <div className={`${statusBg()} px-3 py-1 text-center shrink-0`}>
//           <div className="flex items-center justify-center gap-2">
//             <span className="text-[0.55rem] font-medium tracking-widest uppercase text-white/90">
//               {waitView ? <DrawWaitFlag state={waitView} t={translate} /> : getStatusDisplay()}
//             </span>
//           </div>
//         </div>

//         <div className="bg-[#0f0f12] border-b border-white/5 py-1 text-center shrink-0">
//           <span className="text-amber-400/70 text-[0.6rem] tracking-widest font-mono">
//             第 {formatId(currentDrawing?.id)} 期
//           </span>
//         </div>

//         <div className="flex-1 relative bg-[#080a08]">
//           <iframe
//             ref={iframeRef}
//             className="absolute inset-0 w-full h-full"
//             allow="accelerometer; gyroscope; autoplay; encrypted-media; picture-in-picture; fullscreen"
//             allowFullScreen
//           />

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

//           <div
//             className="absolute top-2 left-2 z-20 flex items-center gap-1.5 px-2.5 py-1 rounded-md"
//             style={{
//               background: "linear-gradient(135deg, rgba(220,38,38,0.85) 0%, rgba(185,28,28,0.9) 100%)",
//               border: "1px solid rgba(255,100,100,0.35)",
//               backdropFilter: "blur(6px)",
//               boxShadow: "0 0 12px rgba(220,38,38,0.4), 0 2px 8px rgba(0,0,0,0.5)",
//               pointerEvents: "none",
//             }}
//           >
//             <span
//               className="w-2 h-2 rounded-full bg-white shrink-0"
//               style={{
//                 boxShadow: "0 0 6px rgba(255,255,255,0.8)",
//                 animation: "softPulse 1.5s ease-in-out infinite",
//               }}
//             />
//             <span
//               className="font-black text-white tracking-widest"
//               style={{ fontSize: "0.6rem", letterSpacing: "0.2em", textShadow: "0 1px 3px rgba(0,0,0,0.4)" }}
//             >
//               LIVE
//             </span>
//           </div>

//           <button
//             onClick={toggleFullscreen}
//             className="hit-area absolute bottom-2 right-2 z-20 flex items-center gap-1.5 px-2.5 py-1.5 rounded-md bg-black/60 hover:bg-black/80 backdrop-blur-sm border border-white/20 transition-all duration-200"
//             style={{
//               pointerEvents: "auto",
//               cursor: "pointer",
//             }}
//           >
//             {isFullscreen ? (
//               <>
//                 <FaCompress size={12} className="text-white/80" />
//                 <span className="text-[0.45rem] font-medium text-white/80 tracking-wide">退出全屏</span>
//               </>
//             ) : (
//               <>
//                 <FaExpand size={12} className="text-white/80" />
//                 <span className="text-[0.45rem] font-medium text-white/80 tracking-wide">全屏</span>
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
//                 第 {formatId(drawingId || 0)} 期 · 开奖结果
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
//                         <img loading="lazy" decoding="async" src={animalImages[animal]} alt={animal} className="w-full h-full object-cover" />
//                       </div>
//                       <span className="text-[0.48rem] font-medium" style={{ color: `${outcomeColor}cc` }}>
//                         {getChineseName(animal)}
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
//                         🏆 恭喜中奖！
//                       </span>
//                       <span style={{ fontSize: "0.36rem", color: "rgba(134,239,172,0.5)", letterSpacing: "0.1em" }}>
//                         财运亨通 · 好运连连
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
//                       <span style={{ fontSize: "0.32rem", color: "rgba(74,222,128,0.5)" }}>Ks 入账</span>
//                     </div>
//                   </div>

//                   <div style={{ height: 1, background: "rgba(74,222,128,0.12)", marginBottom: 6 }} />

//                   <div className="space-y-1.5">
//                     {snapshot.bets.one_number.map((bet: BetDetails, i: number) => (
//                       <div key={i} className="flex justify-between items-center text-[0.44rem]">
//                         <div className="flex items-center gap-1">
//                           <div className="w-5 h-5 rounded overflow-hidden shrink-0" style={{ border: "1px solid rgba(74,222,128,0.4)" }}>
//                             <img loading="lazy" decoding="async" src={animalImages[bet.animal ?? ""]} alt={bet.animal ?? ""} className="w-full h-full object-cover" />
//                           </div>
//                           <span style={{ color: "rgba(134,239,172,0.6)" }}>{getChineseName(bet.animal ?? "")}</span>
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
//                             <img loading="lazy" decoding="async" src={animalImages[bet.animal1 ?? ""]} alt={bet.animal1 ?? ""} className="w-full h-full object-cover" />
//                           </div>
//                           <div className="w-5 h-5 rounded overflow-hidden shrink-0" style={{ border: "1px solid rgba(74,222,128,0.4)" }}>
//                             <img loading="lazy" decoding="async" src={animalImages[bet.animal2 ?? ""]} alt={bet.animal2 ?? ""} className="w-full h-full object-cover" />
//                           </div>
//                           <span style={{ color: "rgba(134,239,172,0.6)" }}>
//                             {getChineseName(bet.animal1 ?? "")} · {getChineseName(bet.animal2 ?? "")}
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
//                       与奖无缘
//                     </span>
//                     <span style={{ fontSize: "0.38rem", color: "rgba(248,113,113,0.45)", letterSpacing: "0.08em" }}>
//                       胜败乃兵家常事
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
//                     卷土重来 · 下局必胜！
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
//                   <p className="text-amber-400 font-bold text-sm tracking-wide mb-1">本局取消</p>
//                   <p className="text-amber-300/60 text-xs mb-0.5">所有投注已退款</p>
//                   <p className="text-white/20 text-[0.48rem] mb-2">本期取消 · 全部退款</p>
//                   <p className="text-white/50 text-[0.46rem] mb-1.5">退款证明视频可在 Telegram Bot 查看</p>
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
//                     查看退款证明
//                   </a>
//                 </div>
//               )}

//               <div className="absolute bottom-0 left-0 right-0">
//                 <div className="text-center py-1">
//                   <span className="text-white/15 text-[0.38rem] font-mono tracking-widest">
//                     下局倒计时 {countdown}{translate("ui_seconds")}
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
//                   投注取消
//                 </p>
//                 <p
//                   className="text-amber-300/50 text-[0.48rem] tracking-wide"
//                   style={{ animation: "fadeUp 0.35s 0.1s cubic-bezier(0.22,1,0.36,1) both" }}
//                 >
//                   本期已取消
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
//                 <p className="text-amber-300/80 text-[0.52rem] font-bold mb-0.5">所有投注已退款</p>
//                 <p className="text-white/25 text-[0.42rem] mb-2">本期取消 · 全部退款</p>
//                 <p className="text-white/50 text-[0.42rem] mb-1.5">退款证明视频可在 Telegram Bot 查看</p>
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
//                   查看退款证明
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
//               实时动态
//             </span>
//           </div>
//           <button
//             onClick={() => setIsCollapsed(true)}
//             className="hit-area flex items-center gap-1 px-2 py-1 rounded-md bg-white/8 hover:bg-white/15 border border-white/10 hover:border-white/25 text-white/50 hover:text-white/90 transition-all duration-150"
//           >
//             <FaCaretRight size={10} />
//             <span className="text-[0.45rem] font-bold uppercase tracking-wide">隐藏</span>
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
//                   {tx.type === "bet" && <span className="text-blue-400/70">投注 {animalEmojis[i % animalEmojis.length]}</span>}
//                   {tx.type === "recharge" && <span className="text-green-400/70">充值</span>}
//                   {tx.type === "withdraw" && <span className="text-red-400/70">提现</span>}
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
//                     <img loading="lazy" decoding="async" src={animalImages[animal]} alt={animal} className="w-full h-full object-cover" />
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
//                   🏆 恭喜中奖！
//                 </p>
//                 <p className="text-green-300 font-semibold text-sm">+{snapshot.total_won.toLocaleString()} Ks</p>
//                 <p style={{ fontSize: "0.34rem", color: "rgba(134,239,172,0.4)", marginTop: 2 }}>财运亨通 · 好运连连</p>
//               </div>
//             )}
//             {!isRefund && !hasWon && (
//               <div className="text-center">
//                 <p style={{ fontSize: "1rem", lineHeight: 1, marginBottom: 4 }}>😔</p>
//                 <p className="font-bold" style={{ fontSize: "0.5rem", color: "#f87171", marginBottom: 2 }}>与奖无缘</p>
//                 <p style={{ fontSize: "0.36rem", color: "rgba(248,113,113,0.4)" }}>卷土重来 · 下局必胜！</p>
//               </div>
//             )}
//             {isRefund && (
//               <div className="text-center px-2">
//                 <p className="text-amber-400 font-bold text-xs mb-1">投注取消</p>
//                 <p className="text-amber-300/50 text-[0.44rem] leading-relaxed mb-1.5">所有投注<br />已退款</p>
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
//                   查看退款证明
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
//               投注取消
//             </p>
//             <p className="text-amber-300/40 text-[0.38rem] text-center mb-1">所有投注已退款</p>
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
//               查看退款证明
//             </a>
//           </div>
//         )}

//         <div className="px-2.5 py-1.5 border-t border-white/5 flex justify-between shrink-0">
//         </div>
//       </div>

//       {isCollapsed && (
//         <button
//           onClick={() => setIsCollapsed(false)}
//           className="absolute right-0 top-1/2 -translate-y-1/2 z-30 flex items-center gap-2 px-3 py-2 bg-[#1a1a1f] hover:bg-[#252530] border-l border-t border-b border-white/10 hover:border-white/20 text-white/40 hover:text-white/80 transition-all duration-150 rounded-l-lg"
//         >
//           <FaEye size={11} />
//           <span className="text-[0.4rem] font-bold uppercase tracking-widest whitespace-nowrap">
//             实时动态
//           </span>
//         </button>
//       )}
//     </div>
//   );
// };

// export default Streamer;
import { FaEye, FaCaretRight, FaExpand, FaCompress } from "react-icons/fa";
import { useState, useEffect, useRef, useCallback } from "react";
import { useOutletContext } from "react-router-dom";
import { useGame } from "../hooks/useGame";
import type { BetDetails } from "../hooks/useGame";

interface Transaction {
  id: string;
  type: "bet" | "recharge" | "withdraw" | "notification";
  username?: string;
  message?: string;
  amount: number;
  timestamp: number;
}

const animalEmojis = ["🐔", "🐟", "🐯", "🐘", "🐢", "🦐"];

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



const KEYFRAMES = `
@keyframes fadeUp {
  from { opacity: 0; transform: translateY(10px); }
  to   { opacity: 1; transform: translateY(0); }
}
@keyframes scaleIn {
  from { opacity: 0; transform: scale(0.85); }
  to   { opacity: 1; transform: scale(1); }
}
@keyframes barShrink {
  from { transform: scaleX(1); }
  to   { transform: scaleX(0); }
}
@keyframes softPulse {
  0%,100% { opacity: 1; }
  50%     { opacity: 0.5; }
}
@keyframes closedFadeIn {
  from { opacity: 0; }
  to   { opacity: 1; }
}
@keyframes closedFloat {
  0%,100% { transform: translateY(0px); }
  50%     { transform: translateY(-6px); }
}
@keyframes starTwinkle {
  0%,100% { opacity: 0.15; transform: scale(1); }
  50%     { opacity: 0.5;  transform: scale(1.2); }
}
@keyframes goldShimmer {
  0%   { background-position: -200% center; }
  100% { background-position: 200% center; }
}
@keyframes winGlow {
  0%,100% { box-shadow: 0 0 12px rgba(74,222,128,0.15), 0 0 24px rgba(74,222,128,0.05); }
  50%     { box-shadow: 0 0 20px rgba(74,222,128,0.3),  0 0 40px rgba(74,222,128,0.1); }
}
@keyframes coinSpin {
  0%   { transform: rotateY(0deg); }
  100% { transform: rotateY(360deg); }
}
@keyframes loseShake {
  0%,100% { transform: translateX(0); }
  20%     { transform: translateX(-3px); }
  40%     { transform: translateX(3px); }
  60%     { transform: translateX(-2px); }
  80%     { transform: translateX(2px); }
}
@keyframes resumePulse {
  0%,100% { transform: scale(1); opacity: 1; }
  50%     { transform: scale(1.08); opacity: 0.85; }
}
/* Phones: box-shadow / background-position animations repaint every frame -> keep them static */
@media (hover: none) and (pointer: coarse) {
  @keyframes winGlow {
    0%,100% { box-shadow: 0 0 14px rgba(74,222,128,0.2); }
    50%     { box-shadow: 0 0 14px rgba(74,222,128,0.2); }
  }
  @keyframes goldShimmer {
    0%,100% { background-position: 0% center; }
  }
}

`;

let _injected = false;
function injectKeyframes() {
  if (_injected || typeof document === "undefined") return;
  _injected = true;
  const el = document.createElement("style");
  el.textContent = KEYFRAMES;
  document.head.appendChild(el);
}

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
      {count} {translate("online")}</span>
  );
};

const Streamer = () => {
  useEffect(() => { injectKeyframes(); }, []);

  const { game } = useOutletContext<{ game: ReturnType<typeof useGame> }>();
  const {
    currentDrawing, drawingResults, statusMessage,
    canBet, drawingStatus, clearPersonalResult,
    notifications, personalResult,
    settings,
  } = game;

  const streamUrl = settings?.video ?? "";
  const waitView = useDrawWaitView(game.drawWait, drawingStatus, currentDrawing?.id);

  const [transactions, setTransactions]     = useState<Transaction[]>([]);
  const [isCollapsed, setIsCollapsed]       = useState(false);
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

  const scrollRef             = useRef<HTMLDivElement>(null);
  const iframeRef             = useRef<HTMLIFrameElement>(null);
  const containerRef          = useRef<HTMLDivElement>(null);
  const resultsTimerRef       = useRef<ReturnType<typeof setTimeout> | null>(null);
  const countdownIntervalRef  = useRef<ReturnType<typeof setInterval> | null>(null);
  const cancelledTimerRef     = useRef<ReturnType<typeof setTimeout> | null>(null);
  const processedDrawingIdRef = useRef<number | null>(null);
  const clearResultRef        = useRef(clearPersonalResult);
  const personalResultRef     = useRef(personalResult);
  const bettingIntervalRef    = useRef<ReturnType<typeof setInterval> | null>(null);
  const BASE_URL = TEST_SERVER_ORIGIN;

  const toggleFullscreen = useCallback(() => {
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
    if (!streamUrl) return;

    if (iframeRef.current) {
      iframeRef.current.src = `${streamUrl}?autoplay=1&mute=1&enablejsapi=1`;
    }
  }, [streamUrl]);
   
  useEffect(() => {
    let hasReloaded = false;
    
    const handleVisibilityChange = () => {
      if (document.visibilityState === "visible" && !hasReloaded) {
        hasReloaded = true;
        // window.location.reload();
      }
    };

    const handleFocus = () => {
      if (!hasReloaded) {
        hasReloaded = true;
        // window.location.reload();
      }
    };

    const handlePageShow = (e: PageTransitionEvent) => {
      if ((e.persisted || document.visibilityState === "visible") && !hasReloaded) {
        hasReloaded = true;
        // window.location.reload();
      }
    };

    document.addEventListener("visibilitychange", handleVisibilityChange);
    window.addEventListener("focus", handleFocus);
    window.addEventListener("pageshow", handlePageShow);

    return () => {
      document.removeEventListener("visibilitychange", handleVisibilityChange);
      window.removeEventListener("focus", handleFocus);
      window.removeEventListener("pageshow", handlePageShow);
    };
  }, []);

  useEffect(() => {
    setTransactions(previous => [...previous.filter(item => item.type !== "notification"),
      ...notifications.map((notification, index) => ({
        id: 'notification_' + index, type: "notification" as const,
        message: notification.message, amount: 0,
        timestamp: new Date(notification.timestamp).getTime(),
      }))].slice(-50));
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

    const matchingResult = personalResult && Number(personalResult.drawing_id) === currentDrawing?.id ? personalResult : null;

    setSnapshot(matchingResult && personalResult ? {
      has_won: personalResult.has_won,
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
    if(!showResults || !personalResult || Number(personalResult.drawing_id)!==drawingId)return;
    setSnapshot({has_won:personalResult.has_won,total_won:personalResult.total_won,bets:personalResult.bets});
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
        return `本期已开始，欢迎投注。（${timeString}后封盘）`;
      }
      return translate("betting_open");
    }
    if (drawingStatus === "results_announced") return translate("results_announced");
    if (drawingStatus === "cancelled_refund") return translate("round_cancelled");
    if (drawingStatus === "closed_for_today") return translate("closed_for_today");
    return statusMessage === "Betting Closed" ? translate("betting_closed") : (statusMessage || translate("betting_closed"));
  };

  if (currentDrawing?.game_paused && !showResults && !showCancelled) return <PausedScreen />;

  if (showClosed) {
    return (
      <div
        className="flex h-[40vh] lg:h-full w-full lg:w-[45vw] relative overflow-hidden isolate"
        style={{
          background: "linear-gradient(160deg, #0d0518 0%, #080612 40%, #060510 70%, #04040b 100%)",
          animation: "closedFadeIn 1s ease both",
        }}
      >
        {[...Array(32)].map((_, i) => (
          <div
            key={i}
            className="absolute rounded-full bg-white"
            style={{
              width: i % 7 === 0 ? 2 : i % 3 === 0 ? 1.5 : 1,
              height: i % 7 === 0 ? 2 : i % 3 === 0 ? 1.5 : 1,
              top: `${Math.sin(i * 137.5) * 45 + 48}%`,
              left: `${((i * 61) % 100)}%`,
              opacity: 0.1 + (i % 4) * 0.08,
              animation: `starTwinkle ${2.5 + (i % 6) * 0.5}s ease-in-out ${(i % 8) * 0.3}s infinite`,
            }}
          />
        ))}

        <div
          className="absolute pointer-events-none"
          style={{
            top: "-10%", left: "15%", right: "15%", height: "55%",
            background: "radial-gradient(ellipse at 50% 0%, rgba(79,50,180,0.12) 0%, transparent 70%)",
          }}
        />

        <div
          className="absolute bottom-0 left-0 right-0 pointer-events-none"
          style={{
            height: "28%",
            background: "linear-gradient(to top, rgba(4,4,11,0.9) 0%, transparent 100%)",
          }}
        />

        <div className="relative z-10 flex flex-col items-center justify-center w-full h-full gap-3 px-5">
          <div
            className="flex flex-col items-center gap-1"
            style={{ animation: "fadeUp 0.45s 0.05s cubic-bezier(0.22,1,0.36,1) both" }}
          >
            <div
              style={{
                fontSize: "2.6rem",
                lineHeight: 1,
                filter: "drop-shadow(0 0 16px rgba(167,139,250,0.35)) drop-shadow(0 0 6px rgba(255,255,255,0.1))",
                animation: "closedFloat 6s ease-in-out infinite",
              }}
            >
              🌙
            </div>
            <div className="flex gap-2 mt-0.5" style={{ opacity: 0.5 }}>
              <span style={{ fontSize: "0.5rem" }}>✦</span>
              <span style={{ fontSize: "0.35rem", marginTop: 2 }}>✦</span>
              <span style={{ fontSize: "0.5rem" }}>✦</span>
            </div>
          </div>

          <div
            className="flex flex-col items-center gap-1 text-center"
            style={{ animation: "fadeUp 0.4s 0.12s cubic-bezier(0.22,1,0.36,1) both" }}
          >
            <p
              className="text-white/80 font-black"
              style={{ fontSize: "0.75rem", letterSpacing: "0.22em" }}
            >
              {translate("betting_closed")}</p>
            <p
              style={{
                fontSize: "0.38rem",
                letterSpacing: "0.28em",
                color: "rgba(167,139,250,0.35)",
                fontWeight: 500,
              }}
            >
              {translate("ui_closed_rest")}</p>
          </div>

          <div
            style={{
              width: 48,
              height: 1,
              background: "linear-gradient(90deg, transparent, rgba(167,139,250,0.35), transparent)",
              animation: "fadeUp 0.7s 0.38s ease both",
            }}
          />

          <div
            className="w-full flex flex-col items-center gap-2.5 rounded-2xl px-4 py-3 text-center"
            style={{
              maxWidth: 210,
              background: "rgba(255,255,255,0.025)",
              border: "1px solid rgba(167,139,250,0.1)",
              boxShadow: "0 0 24px rgba(79,50,180,0.06) inset",
              animation: "fadeUp 0.7s 0.48s ease both",
            }}
          >
            <p
              className="text-amber-400/90 font-black"
              style={{ fontSize: "0.54rem", letterSpacing: "0.04em" }}
            >
              {translate("ui_next_day")}</p>

            <div style={{ width: "70%", height: 1, background: "rgba(255,255,255,0.05)" }} />

            <div className="flex flex-col items-center gap-1">
              <p style={{ fontSize: "0.4rem", color: "rgba(255,255,255,0.3)", letterSpacing: "0.12em" }}>
                {translate("ui_schedule")}</p>
              <div className="flex items-center gap-2">
                <div className="flex flex-col items-center">
                  <p
                    className="text-white/75 font-black"
                    style={{ fontSize: "0.62rem", letterSpacing: "0.06em" }}
                  >
                    {translate("ui_noon")}</p>
                  <p style={{ fontSize: "0.36rem", color: "rgba(255,255,255,0.25)" }}>{translate("start")}</p>
                </div>
                <div style={{ width: 18, height: 1, background: "rgba(167,139,250,0.3)" }} />
                <div className="flex flex-col items-center">
                  <p
                    className="text-white/75 font-black"
                    style={{ fontSize: "0.62rem", letterSpacing: "0.06em" }}
                  >
                    {translate("ui_midnight")}</p>
                  <p style={{ fontSize: "0.36rem", color: "rgba(255,255,255,0.25)" }}>{translate("end")}</p>
                </div>
              </div>
            </div>

            <div style={{ width: "70%", height: 1, background: "rgba(255,255,255,0.05)" }} />

            <p
              style={{
                fontSize: "0.41rem",
                color: "rgba(167,139,250,0.55)",
                letterSpacing: "0.06em",
                fontWeight: 600,
              }}
            >
              {translate("ui_next_day")}</p>
          </div>

          <div
            className="flex gap-2"
            style={{ animation: "fadeUp 0.7s 0.62s ease both" }}
          >
            {[0, 1, 2].map((i) => (
              <div
                key={i}
                className="rounded-full"
                style={{
                  width: 3,
                  height: 3,
                  background: "rgba(139,92,246,0.4)",
                  animation: `softPulse 2.2s ease-in-out ${i * 0.45}s infinite`,
                }}
              />
            ))}
          </div>
        </div>
      </div>
    );
  }

  return (
    <div
      ref={containerRef}
      className="flex h-[40vh] lg:h-full w-full lg:w-[45vw] overflow-hidden relative bg-[#0a0a0c] isolate"
    >
      <div className="flex-1 flex flex-col relative overflow-hidden">
        <div className={`${statusBg()} px-3 py-1 text-center shrink-0`}>
          <div className="flex items-center justify-center gap-2">
            <span className="text-[0.55rem] font-medium tracking-widest uppercase text-white/90">
              {waitView ? <DrawWaitFlag state={waitView} t={translate} /> : getStatusDisplay()}
            </span>
          </div>
        </div>

        <div className="bg-[#0f0f12] border-b border-white/5 py-1 text-left pl-2 pr-8 shrink-0">
          <span className="text-amber-400/70 text-[0.6rem] tracking-widest font-mono">
            {translate("round_prefix")}{formatId(currentDrawing?.id)}</span>
        </div>

        <div className="flex-1 relative bg-[#080a08]">
          <iframe
            referrerPolicy="strict-origin-when-cross-origin"
            title={translate("youtubeLive")}
            ref={iframeRef}
            className="absolute inset-0 w-full h-full"
            allow="accelerometer; gyroscope; autoplay; encrypted-media; picture-in-picture; fullscreen"
            allowFullScreen
          />

          <div
            className="absolute inset-0 z-10"
            style={{
              pointerEvents: "auto",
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

          <div
            className="absolute top-2 left-2 z-20 flex items-center gap-1.5 px-2.5 py-1 rounded-md"
            style={{
              background: "linear-gradient(135deg, rgba(220,38,38,0.85) 0%, rgba(185,28,28,0.9) 100%)",
              border: "1px solid rgba(255,100,100,0.35)",
              backdropFilter: "blur(6px)",
              boxShadow: "0 0 12px rgba(220,38,38,0.4), 0 2px 8px rgba(0,0,0,0.5)",
              pointerEvents: "none",
            }}
          >
            <span
              className="w-2 h-2 rounded-full bg-white shrink-0"
              style={{
                boxShadow: "0 0 6px rgba(255,255,255,0.8)",
                animation: "softPulse 1.5s ease-in-out infinite",
              }}
            />
            <span
              className="font-black text-white tracking-widest"
              style={{ fontSize: "0.6rem", letterSpacing: "0.2em", textShadow: "0 1px 3px rgba(0,0,0,0.4)" }}
            >
              {translate("live")}</span>
          </div>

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
                <span className="text-[0.45rem] font-medium text-white/80 tracking-wide">{translate("exit_fullscreen")}</span>
              </>
            ) : (
              <>
                <FaExpand size={12} className="text-white/80" />
                <span className="text-[0.45rem] font-medium text-white/80 tracking-wide">{translate("fullscreen")}</span>
              </>
            )}
          </button>

          {showResults && <RoundResultOverlay results={results} roundNumber={drawingId} countdown={countdown} t={translate} images={animalImages} personal={snapshot} pendingPersonal reason={currentDrawing?.cancel_reason} />}

          {showCancelled && !showResults && <div className="absolute inset-0 z-30 flex items-center justify-center bg-black/90 px-4"><RefundNotice t={translate} reason={currentDrawing?.cancel_reason} /></div>}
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
              {translate("ui_activity")}</span>
          </div>
          <button
            onClick={() => setIsCollapsed(true)}
            className="hit-area flex items-center gap-1 px-2 py-1 rounded-md bg-white/8 hover:bg-white/15 border border-white/10 hover:border-white/25 text-white/50 hover:text-white/90 transition-all duration-150"
          >
            <FaCaretRight size={10} />
            <span className="text-[0.45rem] font-bold uppercase tracking-wide">{translate("hide")}</span>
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
                  {tx.type === "bet" && <span className="text-blue-400/70">{translate("bet")}{animalEmojis[i % animalEmojis.length]}</span>}
                  {tx.type === "recharge" && <span className="text-green-400/70">{translate("recharge_title")}</span>}
                  {tx.type === "withdraw" && <span className="text-red-400/70">{translate("withdraw_title")}</span>}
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
                    <img loading="lazy" decoding="async" src={animalImages[animal]} alt={animal} className="w-full h-full object-cover" />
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
                  {translate("congrats_winner")}</p>
                <p className="text-green-300 font-semibold text-sm">+{snapshot.total_won.toLocaleString()} {translate("currency_short")}</p>
                <p style={{ fontSize: "0.34rem", color: "rgba(134,239,172,0.4)", marginTop: 2 }}>{translate("ui_win_note")}</p>
              </div>
            )}
            {!isRefund && !hasWon && (
              <div className="text-center">
                <p style={{ fontSize: "1rem", lineHeight: 1, marginBottom: 4 }}>😔</p>
                <p className="font-bold" style={{ fontSize: "0.5rem", color: "#f87171", marginBottom: 2 }}>{translate("ui_no_win")}</p>
                <p style={{ fontSize: "0.36rem", color: "rgba(248,113,113,0.4)" }}>{translate("ui_next_round")}</p>
              </div>
            )}
            {isRefund && <RefundNotice t={translate} reason={currentDrawing?.cancel_reason} />}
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

        {showCancelled && !showResults && <div className="absolute inset-0 z-30 flex items-center justify-center bg-black/90 px-4"><RefundNotice t={translate} reason={currentDrawing?.cancel_reason} /></div>}

        <div className="px-2.5 py-1.5 border-t border-white/5 flex justify-between shrink-0">
        </div>
      </div>

      {isCollapsed && (
        <button
          onClick={() => setIsCollapsed(false)}
          className="absolute right-0 top-1/2 -translate-y-1/2 z-30 flex items-center gap-2 px-3 py-2 bg-[#1a1a1f] hover:bg-[#252530] border-l border-t border-b border-white/10 hover:border-white/20 text-white/40 hover:text-white/80 transition-all duration-150 rounded-l-lg"
        >
          <FaEye size={11} />
          <span className="text-[0.4rem] font-bold uppercase tracking-widest whitespace-nowrap">
            {translate("ui_activity")}</span>
        </button>
      )}
    </div>
  );
};

export default Streamer;
