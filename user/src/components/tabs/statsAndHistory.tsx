import CancellationHistory, { cancellationKind, ReplayLink } from "../cancellationHistory";
import { formatDate as localizedDate } from '../../i18n';
import { translate } from '../../i18n';
import { TEST_API_BASE } from "../../config";

// // import { FaDiceD20, FaSync } from "react-icons/fa";
// // import { useEffect, useState, useCallback } from "react";
// // import { useGame } from "../../hooks/useGame";
// // import axios from "axios";

// // const API_BASE = TEST_API_BASE;

// // interface Animal {
// //   id: number;
// //   name: string;
// //   image: string;
// // }

// // const ANIMALS: Animal[] = [
// //   { id: 1, name: "Tiger", image: "tiger.webp" },
// //   { id: 2, name: "Elephant", image: "elephant.webp" },
// //   { id: 3, name: "Fish", image: "fish.webp" },
// //   { id: 4, name: "Tortoise", image: "tortoise.webp" },
// //   { id: 5, name: "Chicken", image: "chicken.webp" },
// //   { id: 6, name: "Shrimp", image: "shrimp.webp" },
// // // // ];

// // interface EnhancedHistoryItem {
// //   id: number;
// //   roundNumber: number;
// //   winningAnimals: number[];
// //   timestamp: number;
// //   totalBetAmount: number;
// //   totalWonAmount: number;
// //   profitLoss: number;
// //   hasBets: boolean;
// // }

// // const DrawingHistory = () => {
// //   const game = useGame();
// //   const [isReloading, setIsReloading] = useState(false);
// //   const [formattedHistory, setFormattedHistory] = useState<EnhancedHistoryItem[]>([]);
// //   // const [betHistory, setBetHistory] = useState<any[]>([]);
  
// //   const fetchBetHistory = async () => {
// //     try {
// //       const response = await axios.get(`${API_BASE}/drawing/bet-history`, {
// //         withCredentials: true
// //       });
// //       const data = response.data;
// //       // setBetHistory(data.rounds || []);
// //       return data.rounds || [];
// //     } catch (error) {
// //       console.error("Failed to fetch bet history:", error);
// //       return [];
// //     }
// //   };

// //   const formatHistory = useCallback(async () => {
// //     const betHistoryData = await fetchBetHistory();
    
// //     const betHistoryMap = new Map();
// //     betHistoryData.forEach((round: any) => {
// //       betHistoryMap.set(round.drawing_id, round);
// //     });
    
// //     const formatted = game.drawingHistory.map(item => {
// //       const winningAnimals: number[] = [];
      
// //       const animalMap: { [key: string]: number } = {
// //         'Tiger': 1, 'Elephant': 2, 'Fish': 3,
// //         'Tortoise': 4, 'Chicken': 5, 'Shrimp': 6,
// //         'ကျား': 1, 'ဆင်': 2, 'ငါး': 3,
// //         'လိပ်': 4, 'ကြက်': 5, 'ပုဇွန်': 6,
// //         'refund': 7, 'none': 7
// //       };
      
// //       if (item.resultOne === "refund" || item.resultTwo === "refund" || item.resultThree === "refund") {
// //         winningAnimals.push(7, 7, 7);
// //       } else {
// //         if (item.resultOne && animalMap[item.resultOne] && item.resultOne !== "none") {
// //           winningAnimals.push(animalMap[item.resultOne]);
// //         }
// //         if (item.resultTwo && animalMap[item.resultTwo] && item.resultTwo !== "none") {
// //           winningAnimals.push(animalMap[item.resultTwo]);
// //         }
// //         if (item.resultThree && animalMap[item.resultThree] && item.resultThree !== "none") {
// //           winningAnimals.push(animalMap[item.resultThree]);
// //         }
// //       }
      
// //       const betData = betHistoryMap.get(item.id);
// //       const hasBets = betData && (betData.bets.one.length > 0 || betData.bets.two.length > 0);
      
// //       return {
// //         id: item.id,
// //         roundNumber: item.id,
// //         winningAnimals: winningAnimals,
// //         timestamp: item.created_at ? new Date(item.created_at).getTime() : Date.now(),
// //         totalBetAmount: betData?.total_bet_amount || 0,
// //         totalWonAmount: betData?.total_won_amount || 0,
// //         profitLoss: betData?.profit_loss || 0,
// //         hasBets: hasBets
// //       };
// //     });
    
// //     setFormattedHistory(formatted);
// //   }, [game.drawingHistory]);

// //   const refreshHistory = async () => {
// //     setIsReloading(true);
// //     try {
// //       await game.refreshDrawingHistory(10);
// //       await formatHistory();
// //     } catch (error) {
// //       console.error("Failed to refresh history:", error);
// //     } finally {
// //       setIsReloading(false);
// //     }
// //   };

// //   useEffect(() => {
// //     formatHistory();
// //   }, [game.drawingHistory]);

// //   useEffect(() => {
// //     refreshHistory();
// //   }, []);

// //   useEffect(() => {
// //     const handleVisibilityChange = () => {
// //       if (document.visibilityState === "visible") {
// //         refreshHistory();
// //       }
// //     };

// //     document.addEventListener("visibilitychange", handleVisibilityChange);
    
// //     return () => {
// //       document.removeEventListener("visibilitychange", handleVisibilityChange);
// //     };
// //   }, []);

// //   const formatTime = (ts: number) =>
// //     new Date(ts).toLocaleTimeString([], {
// //       hour: "2-digit",
// //       minute: "2-digit",
// //     });

// //   const isRefundRound = (winningAnimals: number[]) => {
// //     return winningAnimals.includes(7);
// //   };

// //   if (game.loading || isReloading) {
// //     return (
// //       <div className="relative flex h-full flex-col text-[var(--text-primary)]">
// //         <div className="flex-1 overflow-y-auto px-2 py-6">
// //           <section className="bg-zinc-950/50 rounded-xl overflow-hidden border border-white/5">
// //             <div className="flex items-center justify-between px-5 py-4 border-b border-white/5 bg-white/[0.02]">
// //               <h3 className="text-[0.7rem] font-bold uppercase tracking-[0.2em] text-[var(--gold)] flex items-center gap-2">
// //                 <div className="w-1.5 h-1.5 rounded-full bg-[var(--gold)] animate-pulse" />
// //                 开奖历史
// //               </h3>
// //               <button
// //                 onClick={refreshHistory}
// //                 disabled={isReloading}
// //                 className="hit-area p-1.5 rounded-lg border border-white/10 text-white/40 hover:text-[var(--gold)] hover:border-[var(--gold)]/40 transition disabled:opacity-30"
// //                 title="刷新" aria-label="刷新"
// //               >
// //                 <FaSync className={`text-[0.6rem] ${isReloading ? "animate-spin" : ""}`} />
// //               </button>
// //             </div>
// //             <div className="flex items-center justify-center py-20">
// //               <FaSync className="animate-spin text-[var(--gold)] text-2xl" />
// //             </div>
// //           </section>
// //         </div>
// //       </div>
// //     );
// //   }

// //   return (
// //     <div className="relative flex h-full flex-col text-[var(--text-primary)]">
// //       <div className="flex-1 overflow-y-auto px-2 py-6 space-y-12 custom-scrollbar">
// //         <section className="bg-zinc-950/50 rounded-xl overflow-hidden border border-white/5 flex flex-col h-full">
// //           <div className="flex items-center justify-between px-5 py-4 border-b border-white/5 bg-white/[0.02]">
// //             <h3 className="text-[0.7rem] font-bold uppercase tracking-[0.2em] text-[var(--gold)] flex items-center gap-2">
// //               <div className="w-1.5 h-1.5 rounded-full bg-[var(--gold)] animate-pulse" />
// //               开奖历史
// //             </h3>
// //             <div className="flex items-center gap-2">
// //               <button
// //                 onClick={refreshHistory}
// //                 disabled={isReloading}
// //                 className="hit-area p-1.5 rounded-lg border border-white/10 text-white/40 hover:text-[var(--gold)] hover:border-[var(--gold)]/40 transition disabled:opacity-30"
// //                 title="刷新" aria-label="刷新"
// //               >
// //                 <FaSync className={`text-[0.6rem] ${isReloading ? "animate-spin" : ""}`} />
// //               </button>
// //               <span className="text-[0.6rem] text-[var(--text-dim)] uppercase tracking-wider">
// //                 最近 {formattedHistory.length} 期
// //               </span>
// //             </div>
// //           </div>

// //           <div className="divide-y divide-white/5">
// //             {formattedHistory.length === 0 ? (
// //               <div className="py-20 text-center">
// //                 <FaDiceD20 className="mx-auto mb-3 text-3xl text-white/10" />
// //                 <p className="text-[0.65rem] uppercase tracking-[0.2em] text-white/30">
// //                   等待首期开奖...
// //                 </p>
// //               </div>
// //             ) : (
// //               formattedHistory.map((g: EnhancedHistoryItem) => {
// //                 const isRefund = isRefundRound(g.winningAnimals);
// //                 const netAmount = ((g.totalBetAmount - g.totalWonAmount) * -1) || 0;
                
// //                 return (
// //                   <div
// //                     key={g.id}
// //                     data-history-row className="group grid h-20 grid-cols-[44px_minmax(0,1fr)_56px] items-center gap-2 px-3 transition-colors hover:bg-white/[0.03]"
// //                   >
// //                     <div className="min-w-0">
// //                       <span className="block text-[0.5rem] uppercase text-white/30 font-bold">期号</span>
// //                       <span className="font-mono text-xs font-black text-[var(--gold)]">
// //                         #{g.roundNumber}
// //                       </span>
// //                     </div>

// //                     <div className="flex flex-1 gap-1.5">
// //                       {g.winningAnimals.map((id, idx) => {
// //                         const animal = ANIMALS.find((a) => a.id === id);
// //                         if (!animal) return null;
// //                         return (
// //                           <div
// //                             key={idx}
// //                             className="group-hover:scale-110 transition-transform relative h-9 w-9 rounded-lg bg-zinc-900 ring-1 ring-white/10 overflow-hidden shadow-2xl"
// //                           >
// //                             <img loading="lazy" decoding="async"
// //                               src={animal.image}
// //                               alt={animal.name}
// //                               className="h-full w-full object-cover grayscale-[0.3] group-hover:grayscale-0 transition-all"
// //                             />
// //                             <div className="absolute inset-0 bg-gradient-to-t from-black/60 via-transparent to-transparent" />
// //                           </div>
// //                         );
// //                       })}
// //                     </div>

// //                     <div className="text-right shrink-0 flex flex-col items-end gap-1.5">
// //                       <div className="text-[0.55rem] text-white/30 font-medium">
// //                         {formatTime(g.timestamp)}
// //                       </div>
                      
// //                       {g.hasBets && (
// //                         // <div className={`text-[0.55rem] font-medium ${
// //                         //   netAmount >= 0 ? 'text-green-400' : 'text-red-400'
// //                         // }`}>
// //                         //   {netAmount.toLocaleString()} Ks
// //                         // </div>
// //                         <div className={`text-[0.55rem] font-medium ${
// //   netAmount >= 0 ? 'text-green-400' : 'text-red-400'
// // }`}>
// //   {netAmount >= 0 ? '盈利 ' : '亏损 '}{netAmount.toLocaleString()} Ks
// // </div>
// //                       )}
                      
// //                       {isRefund && (
// //                         <a
// //                           href="#testing-support-disabled"
// //                           target="_blank"
// //                           rel="noopener noreferrer"
// //                           className="text-[0.55rem] font-bold uppercase tracking-wide px-2 py-1 rounded-md bg-red-500/10 text-red-400 border border-red-500/30 hover:bg-red-500/20 transition-colors whitespace-nowrap"
// //                         >
// //                           🎥 查看退款视频 ↗
// //                         </a>
// //                       )}
                      
// //                       {!g.hasBets && !isRefund && (
// //                         <div className="text-[0.45rem] text-white/20 italic">
// //                           未投注
// //                         </div>
// //                       )}
// //                     </div>
// //                   </div>
// //                 );
// //               })
// //             )}
// //           </div>
// //         </section>
// //       </div>
// //     </div>
// //   );
// // };

// // export default DrawingHistory;
// import { FaDiceD20, FaSync, FaVideo } from "react-icons/fa";
// import { useEffect, useState, useCallback } from "react";
// import { useNavigate } from "react-router-dom";
// import { useGame } from "../../hooks/useGame";
// import axios from "axios";

// const API_BASE = TEST_API_BASE;

// interface Animal {
//   id: number;
//   name: string;
//   image: string;
// }

// const ANIMALS: Animal[] = [
//   { id: 1, name: "Tiger", image: "tiger.webp" },
//   { id: 2, name: "Elephant", image: "elephant.webp" },
//   { id: 3, name: "Fish", image: "fish.webp" },
//   { id: 4, name: "Tortoise", image: "tortoise.webp" },
//   { id: 5, name: "Chicken", image: "chicken.webp" },
//   { id: 6, name: "Shrimp", image: "shrimp.webp" },
// // ];

// interface EnhancedHistoryItem {
//   id: number;
//   roundNumber: number;
//   winningAnimals: number[];
//   timestamp: number;
//   totalBetAmount: number;
//   totalWonAmount: number;
//   profitLoss: number;
//   hasBets: boolean;
// }

// const DrawingHistory = () => {
//   const game = useGame();
//   const navigate = useNavigate();
//   const [isReloading, setIsReloading] = useState(false);
//   const [formattedHistory, setFormattedHistory] = useState<EnhancedHistoryItem[]>([]);
  
//   const fetchBetHistory = async () => {
//     try {
//       const response = await axios.get(`${API_BASE}/drawing/bet-history`, {
//         withCredentials: true
//       });
//       const data = response.data;
//       return data.rounds || [];
//     } catch (error) {
//       console.error("Failed to fetch bet history:", error);
//       return [];
//     }
//   };

//   const formatHistory = useCallback(async () => {
//     const betHistoryData = await fetchBetHistory();
    
//     const betHistoryMap = new Map();
//     betHistoryData.forEach((round: any) => {
//       betHistoryMap.set(round.drawing_id, round);
//     });
    
//     const formatted = game.drawingHistory.map(item => {
//       const winningAnimals: number[] = [];
      
//       const animalMap: { [key: string]: number } = {
//         'Tiger': 1, 'Elephant': 2, 'Fish': 3,
//         'Tortoise': 4, 'Chicken': 5, 'Shrimp': 6,
//         'ကျား': 1, 'ဆင်': 2, 'ငါး': 3,
//         'လိပ်': 4, 'ကြက်': 5, 'ပုဇွန်': 6,
//         'refund': 7, 'none': 7
//       };
      
//       if (item.resultOne === "refund" || item.resultTwo === "refund" || item.resultThree === "refund") {
//         winningAnimals.push(7, 7, 7);
//       } else {
//         if (item.resultOne && animalMap[item.resultOne] && item.resultOne !== "none") {
//           winningAnimals.push(animalMap[item.resultOne]);
//         }
//         if (item.resultTwo && animalMap[item.resultTwo] && item.resultTwo !== "none") {
//           winningAnimals.push(animalMap[item.resultTwo]);
//         }
//         if (item.resultThree && animalMap[item.resultThree] && item.resultThree !== "none") {
//           winningAnimals.push(animalMap[item.resultThree]);
//         }
//       }
      
//       const betData = betHistoryMap.get(item.id);
//       const hasBets = betData && (betData.bets.one.length > 0 || betData.bets.two.length > 0);
      
//       return {
//         id: item.id,
//         roundNumber: item.id,
//         winningAnimals: winningAnimals,
//         timestamp: item.created_at ? new Date(item.created_at).getTime() : Date.now(),
//         totalBetAmount: betData?.total_bet_amount || 0,
//         totalWonAmount: betData?.total_won_amount || 0,
//         profitLoss: betData?.profit_loss || 0,
//         hasBets: hasBets
//       };
//     });
    
//     setFormattedHistory(formatted);
//   }, [game.drawingHistory]);

//   const refreshHistory = async () => {
//     setIsReloading(true);
//     try {
//       await game.refreshDrawingHistory(10);
//       await formatHistory();
//     } catch (error) {
//       console.error("Failed to refresh history:", error);
//     } finally {
//       setIsReloading(false);
//     }
//   };

//   useEffect(() => {
//     formatHistory();
//   }, [game.drawingHistory]);

//   useEffect(() => {
//     refreshHistory();
//   }, []);

//   useEffect(() => {
//     const handleVisibilityChange = () => {
//       if (document.visibilityState === "visible") {
//         refreshHistory();
//       }
//     };

//     document.addEventListener("visibilitychange", handleVisibilityChange);
    
//     return () => {
//       document.removeEventListener("visibilitychange", handleVisibilityChange);
//     };
//   }, []);

//   const formatTime = (ts: number) =>
//     new Date(ts).toLocaleTimeString([], {
//       hour: "2-digit",
//       minute: "2-digit",
//     });

//   const isRefundRound = (winningAnimals: number[]) => {
//     return winningAnimals.includes(7);
//   };

//   const handleGoToRefundVideos = () => {
//     navigate("/refundVideos");
//   };

//   if (game.loading || isReloading) {
//     return (
//       <div className="relative flex h-full flex-col text-[var(--text-primary)]">
//         <div className="flex-1 overflow-y-auto px-2 py-6">
//           <section className="bg-zinc-950/50 rounded-xl overflow-hidden border border-white/5">
//             <div className="flex items-center justify-between px-5 py-4 border-b border-white/5 bg-white/[0.02]">
//               <h3 className="text-[0.7rem] font-bold uppercase tracking-[0.2em] text-[var(--gold)] flex items-center gap-2">
//                 <div className="w-1.5 h-1.5 rounded-full bg-[var(--gold)] animate-pulse" />
//                 开奖历史
//               </h3>
//               <div className="flex items-center gap-2">
//                 <button
//                   onClick={handleGoToRefundVideos}
//                   className="hit-area p-1.5 rounded-lg border border-white/10 text-white/40 hover:text-[var(--gold)] hover:border-[var(--gold)]/40 transition"
//                   title="查看回放录像" aria-label="查看回放录像"
//                 >
//                   <FaVideo className="text-[0.6rem]" />
//                 </button>
//                 <button
//                   onClick={refreshHistory}
//                   disabled={isReloading}
//                   className="hit-area p-1.5 rounded-lg border border-white/10 text-white/40 hover:text-[var(--gold)] hover:border-[var(--gold)]/40 transition disabled:opacity-30"
//                   title="刷新" aria-label="刷新"
//                 >
//                   <FaSync className={`text-[0.6rem] ${isReloading ? "animate-spin" : ""}`} />
//                 </button>
//               </div>
//             </div>
//             <div className="flex items-center justify-center py-20">
//               <FaSync className="animate-spin text-[var(--gold)] text-2xl" />
//             </div>
//           </section>
//         </div>
//       </div>
//     );
//   }

//   return (
//     <div className="relative flex h-full flex-col text-[var(--text-primary)]">
//       <div className="flex-1 overflow-y-auto px-2 py-6 space-y-12 custom-scrollbar">
//         <section className="bg-zinc-950/50 rounded-xl overflow-hidden border border-white/5 flex flex-col h-full">
//           <div className="flex items-center justify-between px-5 py-4 border-b border-white/5 bg-white/[0.02]">
//             <h3 className="text-[0.7rem] font-bold uppercase tracking-[0.2em] text-[var(--gold)] flex items-center gap-2">
//               <div className="w-1.5 h-1.5 rounded-full bg-[var(--gold)] animate-pulse" />
//               开奖历史
//             </h3>
//             <div className="flex items-center gap-2">
//               <button
//                 onClick={handleGoToRefundVideos}
//                 className="hit-area p-1.5 rounded-lg border border-white/10 text-white/40 hover:text-[var(--gold)] hover:border-[var(--gold)]/40 transition group"
//                 title="查看回放录像" aria-label="查看回放录像"
//               >
//                 <FaVideo className="text-[0.6rem] group-hover:scale-110 transition-transform" />
//               </button>
//               <button
//                 onClick={refreshHistory}
//                 disabled={isReloading}
//                 className="hit-area p-1.5 rounded-lg border border-white/10 text-white/40 hover:text-[var(--gold)] hover:border-[var(--gold)]/40 transition disabled:opacity-30"
//                 title="刷新" aria-label="刷新"
//               >
//                 <FaSync className={`text-[0.6rem] ${isReloading ? "animate-spin" : ""}`} />
//               </button>
//               <span className="text-[0.6rem] text-[var(--text-dim)] uppercase tracking-wider">
//                 最近 {formattedHistory.length} 期
//               </span>
//             </div>
//           </div>

//           <div className="divide-y divide-white/5">
//             {formattedHistory.length === 0 ? (
//               <div className="py-20 text-center">
//                 <FaDiceD20 className="mx-auto mb-3 text-3xl text-white/10" />
//                 <p className="text-[0.65rem] uppercase tracking-[0.2em] text-white/30">
//                   等待首期开奖...
//                 </p>
//               </div>
//             ) : (
//               formattedHistory.map((g: EnhancedHistoryItem) => {
//                 const isRefund = isRefundRound(g.winningAnimals);
//                 const netAmount = ((g.totalBetAmount - g.totalWonAmount) * -1) || 0;
                
//                 return (
//                   <div
//                     key={g.id}
//                     data-history-row className="group grid h-20 grid-cols-[44px_minmax(0,1fr)_56px] items-center gap-2 px-3 transition-colors hover:bg-white/[0.03]"
//                   >
//                     <div className="min-w-0">
//                       <span className="block text-[0.5rem] uppercase text-white/30 font-bold">期号</span>
//                       <span className="font-mono text-xs font-black text-[var(--gold)]">
//                         #{g.roundNumber}
//                       </span>
//                     </div>

//                     <div className="flex flex-1 gap-1.5">
//                       {g.winningAnimals.map((id, idx) => {
//                         const animal = ANIMALS.find((a) => a.id === id);
//                         if (!animal) return null;
//                         return (
//                           <div
//                             key={idx}
//                             className="group-hover:scale-110 transition-transform relative h-9 w-9 rounded-lg bg-zinc-900 ring-1 ring-white/10 overflow-hidden shadow-2xl"
//                           >
//                             <img loading="lazy" decoding="async"
//                               src={animal.image}
//                               alt={animal.name}
//                               className="h-full w-full object-cover grayscale-[0.3] group-hover:grayscale-0 transition-all"
//                             />
//                             <div className="absolute inset-0 bg-gradient-to-t from-black/60 via-transparent to-transparent" />
//                           </div>
//                         );
//                       })}
//                     </div>

//                     <div className="text-right shrink-0 flex flex-col items-end gap-1.5">
//                       <div className="text-[0.55rem] text-white/30 font-medium">
//                         {formatTime(g.timestamp)}
//                       </div>
                      
//                       {g.hasBets && (
//                         <div className={`text-[0.55rem] font-medium ${
//                           netAmount >= 0 ? 'text-green-400' : 'text-red-400'
//                         }`}>
//                           {netAmount >= 0 ? '盈利 ' : '亏损 '}{netAmount.toLocaleString()} Ks
//                         </div>
//                       )}
                      
//                       {isRefund && (
//                         <button
//                           onClick={handleGoToRefundVideos}
//                           className="hit-area text-[0.55rem] font-bold uppercase tracking-wide px-2 py-1 rounded-md bg-gradient-to-r from-purple-500/10 to-red-500/10 text-[var(--gold)] border border-[var(--gold)]/30 hover:from-purple-500/20 hover:to-red-500/20 transition-all whitespace-nowrap flex items-center gap-1 group-hover:scale-105"
//                         >
//                           <FaVideo className="text-[0.45rem]" />
//                           🎥 查看录像 ↗
//                         </button>
//                       )}
                      
//                       {!g.hasBets && !isRefund && (
//                         <div className="text-[0.45rem] text-white/20 italic">
//                           未投注
//                         </div>
//                       )}
//                     </div>
//                   </div>
//                 );
//               })
//             )}
//           </div>
//         </section>
//       </div>
//     </div>
//   );
// };

// export default DrawingHistory;
import { FaDiceD20, FaSync, FaVideo } from "react-icons/fa";
import { useEffect, useState, useCallback, useRef } from "react";
import { ListSkeleton } from "../skeleton";
import { useNavigate } from "react-router-dom";
import { useGame } from "../../hooks/useGame";
import axios from "axios";

// Import translations

type Language = "ch" | "my";


const getLanguage = (): Language => {
  const saved = localStorage.getItem("language") as Language;
  return saved === "ch" || saved === "my" ? saved : "my";
};

const t = (key: string): string => {
  const lang = getLanguage();
  return translate(key, lang);
};

const API_BASE = TEST_API_BASE;

interface Animal {
  id: number;
  name: string;
  image: string;
}

const ANIMALS: Animal[] = [
  { id: 1, name: "Tiger", image: "tiger.webp" },
  { id: 2, name: "Elephant", image: "elephant.webp" },
  { id: 3, name: "Fish", image: "fish.webp" },
  { id: 4, name: "Tortoise", image: "tortoise.webp" },
  { id: 5, name: "Chicken", image: "chicken.webp" },
  { id: 6, name: "Shrimp", image: "shrimp.webp" },
];

interface EnhancedHistoryItem {
  cancelReason?: string | null;
  label?: string | null;
  cancelled?: boolean;
  id: number;
  roundNumber: number;
  winningAnimals: number[];
  timestamp: number;
  totalBetAmount: number;
  totalWonAmount: number;
  profitLoss: number;
  hasBets: boolean;
}

const DrawingHistory = () => {
  const game = useGame();
  const navigate = useNavigate();
  const [isReloading, setIsReloading] = useState(false);
  const [formattedHistory, setFormattedHistory] = useState<EnhancedHistoryItem[]>([]);
  // "Load more": older rounds are fetched on demand, newest first
  const [extraHistory, setExtraHistory] = useState<any[]>([]);
  const [hasMore, setHasMore] = useState(true);
  const [isLoadingMore, setIsLoadingMore] = useState(false);
  const pageLimitRef = useRef(10);
  const [statsError,setStatsError]=useState(false),[listError,setListError]=useState(false),[statisticsBusy,setStatisticsBusy]=useState(false),[formatRevision,setFormatRevision]=useState(0);
  const historyError=statsError||listError,readSequence=useRef(0),readController=useRef<AbortController|null>(null);
  useEffect(()=>()=>{readSequence.current++;readController.current?.abort()},[]);
  
  const formatHistory = useCallback(async () => {
    const sequence=++readSequence.current;
    readController.current?.abort();const controller=new AbortController();readController.current=controller;
    setStatisticsBusy(true);
    try {
    // live history (from the socket) + any older pages the player loaded, de-duplicated, newest first
    const mergedById = new Map<number, any>();
    [...game.drawingHistory, ...extraHistory].forEach((item: any) => {
      if (!mergedById.has(item.id)) mergedById.set(item.id, item);
    });
    const mergedSource = Array.from(mergedById.values()).sort((a, b) => b.id - a.id);

    const response=mergedSource.length?await axios.get(`${API_BASE}/drawing/bet-history?drawing_ids=${mergedSource.map(item=>item.id).join(',')}`,{signal:controller.signal,timeout:12000}):null;
    const betHistoryData=response?response.data?.rounds:[];
    if(!Array.isArray(betHistoryData))throw Error('Invalid personal history');
    if(sequence!==readSequence.current||controller.signal.aborted)return;
    const betHistoryMap = new Map();
    betHistoryData.forEach((round:any)=>betHistoryMap.set(round.drawing_id,round));

    const formatted = mergedSource.map((item: any) => {
      const winningAnimals: number[] = [];
      
      const animalMap: { [key: string]: number } = {
        'Tiger': 1, 'Elephant': 2, 'Fish': 3,
        'Tortoise': 4, 'Chicken': 5, 'Shrimp': 6,
        'ကျား': 1, 'ဆင်': 2, 'ငါး': 3,
        'လိပ်': 4, 'ကြက်': 5, 'ပုဇွန်': 6,
        'refund': 7, 'none': 7
      };
      
      if (item.resultOne === "refund" || item.resultTwo === "refund" || item.resultThree === "refund") {
        winningAnimals.push(7, 7, 7);
      } else {
        if (item.resultOne && animalMap[item.resultOne] && item.resultOne !== "none") {
          winningAnimals.push(animalMap[item.resultOne]);
        }
        if (item.resultTwo && animalMap[item.resultTwo] && item.resultTwo !== "none") {
          winningAnimals.push(animalMap[item.resultTwo]);
        }
        if (item.resultThree && animalMap[item.resultThree] && item.resultThree !== "none") {
          winningAnimals.push(animalMap[item.resultThree]);
        }
      }
      
      const betData = betHistoryMap.get(item.id);
      const hasBets = betData && (betData.bets.one.length > 0 || betData.bets.two.length > 0);
      
      return {
        id: item.id,
        roundNumber: item.id,
        winningAnimals: winningAnimals,
        // server label: 'round_cancelled' | 'an_sao' | null
        label: (item.label ?? null) as string | null,
        cancelled: !!item.cancelled,
        cancelReason: item.cancel_reason,
        timestamp: item.created_at ? new Date(item.created_at).getTime() : Date.now(),
        totalBetAmount: betData?.total_bet_amount || 0,
        totalWonAmount: betData?.total_won_amount || 0,
        profitLoss: betData?.profit_loss || 0,
        hasBets: hasBets
      };
    });
    
    setFormattedHistory(formatted);setStatsError(false);
    }catch{if(sequence===readSequence.current&&!controller.signal.aborted)setStatsError(true)}
    finally{if(sequence===readSequence.current&&!controller.signal.aborted)setStatisticsBusy(false)}
  }, [game.drawingHistory, extraHistory]);

  const loadMore = async () => {
    if (isLoadingMore) return;
    setIsLoadingMore(true);
    try {
      const next = pageLimitRef.current + 20;
      const res = await axios.get(`${API_BASE}/drawing/history?limit=${next}`);
      const list = res.data?.history;
      if(!Array.isArray(list))throw Error('Invalid round history');
      setListError(false);setExtraHistory(list);
      pageLimitRef.current = next;
      setHasMore(list.length >= next);
    } catch (error) {
      setListError(true);
    } finally {
      setIsLoadingMore(false);
    }
  };

  const refreshHistory = async () => {
    setIsReloading(true);
    try {
      const ok=await game.refreshDrawingHistory(pageLimitRef.current);
      if(ok===false){setListError(true);return;}
      setListError(false);setFormatRevision(value=>value+1);
    } catch (error) {
      setListError(true);
    } finally {
      setIsReloading(false);
    }
  };

  useEffect(() => {
    void formatHistory();
  }, [formatHistory,formatRevision]);

  useEffect(() => {
    refreshHistory();
  }, []);

  useEffect(() => {
    const handleVisibilityChange = () => {
      if (document.visibilityState === "visible") {
        refreshHistory();
      }
    };

    document.addEventListener("visibilitychange", handleVisibilityChange);
    
    return () => {
      document.removeEventListener("visibilitychange", handleVisibilityChange);
    };
  }, []);

  const formatTime = (ts: number) =>
    localizedDate(ts, "time");

  const isRefundRound = (winningAnimals: number[]) => {
    return winningAnimals.includes(7);
  };

  const handleGoToRefundVideos = () => {
    navigate("/refundVideos");
  };

  if ((game.loading || isReloading || statisticsBusy) && formattedHistory.length === 0 && !historyError) {
    return (
      <div className="relative flex h-full flex-col text-[var(--text-primary)]">
        <div className="flex-1 overflow-y-auto px-2 py-6">
          <section className="bg-zinc-950/50 rounded-xl overflow-hidden border border-white/5">
            <div className="flex items-center justify-between px-5 py-4 border-b border-white/5 bg-white/[0.02]">
              <h3 className="text-[0.7rem] font-bold uppercase tracking-[0.2em] text-[var(--gold)] flex items-center gap-2">
                <div className="w-1.5 h-1.5 rounded-full bg-[var(--gold)] animate-pulse" />
                {t("drawing_history_title")}
              </h3>
              <div className="flex items-center gap-2">
                <button
                  onClick={handleGoToRefundVideos}
                  className="hit-area p-1.5 rounded-lg border border-white/10 text-white/40 hover:text-[var(--gold)] hover:border-[var(--gold)]/40 transition"
                  title={t("view_replay")} aria-label={t("view_replay")}
                >
                  <FaVideo className="text-[0.6rem]" />
                </button>
                <button
                  onClick={refreshHistory}
                  disabled={isReloading}
                  className="hit-area p-1.5 rounded-lg border border-white/10 text-white/40 hover:text-[var(--gold)] hover:border-[var(--gold)]/40 transition disabled:opacity-30"
                  title={t("refresh")} aria-label={t("refresh")}
                >
                  <FaSync className={`text-[0.6rem] ${isReloading ? "animate-spin" : ""}`} />
                </button>
              </div>
            </div>
            <ListSkeleton rows={6} />
          </section>
        </div>
      </div>
    );
  }

  return (
    <div className="relative flex flex-col text-[var(--text-primary)]">
      {historyError&&<div role="alert" data-history-read-error className="mx-2 mt-3 rounded-xl border border-amber-300/30 bg-amber-300/10 p-3 text-xs leading-loose text-amber-100"><p>{t('history_read_failed')}</p><button type="button" data-history-retry disabled={isReloading||statisticsBusy} onClick={()=>void refreshHistory()} className="mt-2 inline-flex min-h-11 items-center gap-2 rounded-lg border border-amber-300/30 px-3 font-bold disabled:opacity-50"><FaSync aria-hidden="true"/>{t('refresh')}</button></div>}
      <div className="px-2 py-4 pb-8 space-y-12">
        <section className="bg-zinc-950/50 rounded-xl overflow-hidden border border-white/5 flex flex-col">
          <div className="flex items-center justify-between px-5 py-4 border-b border-white/5 bg-white/[0.02]">
            <h3 className="text-[0.7rem] font-bold uppercase tracking-[0.2em] text-[var(--gold)] flex items-center gap-2">
              <div className="w-1.5 h-1.5 rounded-full bg-[var(--gold)] animate-pulse" />
              {t("drawing_history_title")}
            </h3>
            <div className="flex items-center gap-2">
              <button
                onClick={handleGoToRefundVideos}
                className="hit-area p-1.5 rounded-lg border border-white/10 text-white/40 hover:text-[var(--gold)] hover:border-[var(--gold)]/40 transition group"
                title={t("view_replay")} aria-label={t("view_replay")}
              >
                <FaVideo className="text-[0.6rem] group-hover:scale-110 transition-transform" />
              </button>
              <button
                onClick={refreshHistory}
                disabled={isReloading}
                className="hit-area p-1.5 rounded-lg border border-white/10 text-white/40 hover:text-[var(--gold)] hover:border-[var(--gold)]/40 transition disabled:opacity-30"
                title={t("refresh")} aria-label={t("refresh")}
              >
                <FaSync className={`text-[0.6rem] ${isReloading ? "animate-spin" : ""}`} />
              </button>
              <span className="text-[0.6rem] text-[var(--text-dim)] uppercase tracking-wider">
                {t("latest")} {formattedHistory.length} {t("periods")}
              </span>
            </div>
          </div>

          <div className="divide-y divide-white/5">
            {formattedHistory.length === 0 ? (
              !historyError&&<div className="py-20 text-center">
                <FaDiceD20 className="mx-auto mb-3 text-3xl text-white/10" />
                <p className="text-[0.65rem] uppercase tracking-[0.2em] text-white/30">
                  {t("waiting_for_first_draw")}
                </p>
              </div>
            ) : (
              formattedHistory.map((g: EnhancedHistoryItem) => {
                const cancelKind = cancellationKind(g.cancelReason, g.label, !!g.cancelled || isRefundRound(g.winningAnimals));
                const isRefund = cancelKind !== null;
                const netAmount = ((g.totalBetAmount - g.totalWonAmount) * -1) || 0;
                
                return (
                  <div
                    key={g.id}
                    data-history-row className="history-row group grid min-h-20 items-center gap-1.5 overflow-hidden px-2 py-2 transition-colors hover:bg-white/[0.03]"
                  >
                    <div className="min-w-0">
                      <span className="block text-[0.5rem] uppercase text-white/30 font-bold">{t("round")}</span>
                      <span className="font-mono text-xs font-black text-[var(--gold)]">
                        #{g.roundNumber}
                      </span>
                    </div>

                    <div className="flex h-11 min-w-0 items-center gap-1.5">
                      {cancelKind ? (
                        <div className="flex h-11 min-w-0 flex-1 items-center gap-2"><div className="min-w-0 flex-1"><CancellationHistory compact kind={cancelKind} t={t} /></div>{cancelKind==='an_sao'&&<ReplayLink to={`/refundVideos?round=${g.id}`} label={t('view_replay')}/>}</div>
                      ) : g.winningAnimals.map((id, idx) => {
                        const animal = ANIMALS.find((a) => a.id === id);
                        if (!animal) return null;
                        return (
                          <div
                            key={idx}
                            data-history-animal
                            className="group-hover:scale-110 transition-transform relative h-9 w-9 rounded-lg bg-zinc-900 ring-1 ring-white/10 overflow-hidden shadow-2xl"
                          >
                            <img loading="lazy" decoding="async"
                              src={animal.image}
                              alt={animal.name}
                              className="h-full w-full object-cover grayscale-[0.3] group-hover:grayscale-0 transition-all"
                            />
                            <div className="absolute inset-0 bg-gradient-to-t from-black/60 via-transparent to-transparent" />
                          </div>
                        );
                      })}
                    </div>

                    <div data-history-summary className="flex min-w-0 flex-col items-end gap-0.5 text-right">
                      <div className="text-[0.55rem] text-white/30 font-medium">
                        {formatTime(g.timestamp)}
                      </div>
                      
                      {g.hasBets && !isRefund && (
                        <div className={`text-[0.55rem] font-medium ${
                          netAmount >= 0 ? 'text-green-400' : 'text-red-400'
                        }`}>
                          <span data-history-profit-label className="block">{t(netAmount >= 0?'profit':'loss')}</span>
                          <span data-history-money className="flex max-w-full flex-wrap justify-end gap-x-1 font-mono leading-4"><bdi className="min-w-0 break-all">{netAmount.toLocaleString('en-US')}</bdi><span className="whitespace-nowrap">{translate("currency_short")}</span></span>
                        </div>
                      )}
                      
                      
                      {!g.hasBets && !isRefund && (
                        <div className="text-[0.45rem] text-white/20 italic">
                          {t("no_bet")}
                        </div>
                      )}
                    </div>
                  </div>
                );
              })
            )}
            {formattedHistory.length >= 10 && hasMore && (
              <div className="p-4">
                <button
                  onClick={loadMore}
                  disabled={isLoadingMore||statisticsBusy}
                  className="w-full min-h-11 rounded-lg border border-[var(--gold)]/30 bg-white/[0.03] text-xs font-bold uppercase tracking-wider text-[var(--gold)] active:scale-[0.98] transition-transform disabled:opacity-50"
                >
                  {isLoadingMore||statisticsBusy ? <FaSync className="inline animate-spin" /> : t("load_more")}
                </button>
              </div>
            )}
          </div>
        </section>
      </div>
    </div>
  );
};

export default DrawingHistory;
