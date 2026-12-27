import { useLanguage } from '../i18n';
import LobbyTabs from '../components/lobbyTabs';
import {useBetAmount} from '../utils/lastBetAmount';
// import { useState } from "react";
// import { FaChartLine, FaDice, FaTicketAlt, FaWallet } from "react-icons/fa";
// import { useOutletContext } from "react-router-dom";
// import BettingTab from "../components/tabs/betting";
// import MyBets from "../components/tabs/myBets";
// import DrawingHistory from "../components/tabs/statsAndHistory";
// import Wallet from "../components/tabs/depositAndWithdraw";

// interface OutletContext {
//   game: ReturnType<typeof import("../hooks/useGame").useGame>;
//   gameHistory: any[];
//   isMuted: boolean;
//   isFullscreen: boolean;
//   countdown: number;
//   viewerCount: number;
//   isSpinning: boolean;
//   setIsFullscreen: (value: boolean) => void;
// }
// const Lobby = () => {
//   const { game } = useOutletContext<OutletContext>();
  
//   const [selectedAnimals, setSelectedAnimals] = useState<number[]>([]);
//   const [betAmount, setBetAmount] = useState<string>('1000');
//   const [activeTab, setActiveTab] = useState<'betting' | 'mybets' | 'drawingHistory' | 'wallet'>('betting');

//   const toggleAnimal = (animalId: number): void => {
//     setSelectedAnimals((prev: number[]) =>
//       prev.includes(animalId) 
//         ? prev.filter((id: number) => id !== animalId) 
//         : [...prev, animalId]
//     );
//   };


//   const TabButton = ({
//     tab,
//     icon: Icon,
//     label,
//   }: {
//     tab: 'betting' | 'mybets' | 'drawingHistory' | 'wallet';
//     icon: React.ComponentType<{ className?: string }>;
//     label: string;
//   }) => (
//     <button
//       aria-pressed={activeTab === tab}
//       onClick={() => setActiveTab(tab)}
//       className={`hit-area flex flex-col items-center justify-center gap-0.5 border-2 transition-all duration-300 font-bold uppercase py-1 px-0.5 min-h-11 text-[0.5rem] sm:text-xs ${
//         activeTab === tab
//           ? 'bg-gradient-to-b from-[var(--casino-green)] to-[var(--casino-green-dark)] border-[var(--gold)] text-[var(--gold)] shadow-inner'
//           : ' bg-sec border-[var(--casino-red-glow)] text-[var(--text-secondary)]'
//       }`}
//     >
//       <Icon className="text-[0.6rem] sm:text-sm" />
//       <span className="text-[0.5rem] leading-none sm:text-xs">{label === "Bet" ? "投注" : 
//           label === "My Bets" ? "我的投注" : 
//           label === "Drawing History" ? "开奖历史" : 
//           "充值提现"}</span>
//     </button>
//   );

//   return (
//     <div className="game-lobby relative flex-1 min-w-0 flex flex-col" style={{
//       background: 'repeating-linear-gradient(45deg, transparent, transparent 20px, rgba(220, 20, 60, 0.03) 20px, rgba(220, 20, 60, 0.03) 40px), linear-gradient(180deg, rgb(26, 15, 15) 0%, rgb(13, 2, 8) 100%)'
//     }}>
//       <div
//         className="absolute inset-0 bg-gradient-to-r from-black  to-black h-screen pointer-events-none z-0"
//         style={{
//           backdropFilter: 'blur(5px)',
//         }}
//       />

//       <div className="relative flex-1 overflow-y-scroll  flex flex-col">
//         <div className="lobby-tabs grid grid-cols-4 gap-0 sticky top-0 flex-shrink-0 border-b-2 border-[var(--casino-red-glow)] bg-gradient-to-r from-black via-[#a96060] to-black" style={{
//           zIndex: 30
//         }}>
//           <TabButton tab="betting" icon={FaDice} label="Bet" />
//           <TabButton tab="mybets" icon={FaTicketAlt} label="My Bets" />
//           <TabButton tab="drawingHistory" icon={FaChartLine} label="Drawing History" />
//           <TabButton tab="wallet" icon={FaWallet} label="Withdraw & Deposit" />
//         </div>

//         {/* Tab Content */}
//         <div data-lobby-content className="flex-1 flex flex-col px-2 sm:px-4 py-2">
//           {activeTab === 'betting' && (
//             <BettingTab
//               toggleAnimal={toggleAnimal}
//               selectedAnimals={selectedAnimals}
//               betAmount={betAmount}
//               setBetAmount={setBetAmount}
//               moneyAmounts={[100, 500, 1000, 5000]}
//               balance={game.user?.balance || 0}
//             />
//           )}
//           {activeTab === 'mybets' && (
//             <MyBets />
//           )}
//           {activeTab === 'drawingHistory' && (
//             <DrawingHistory  
//             />
//           )}
//           {activeTab === 'wallet' && <Wallet />}
//         </div>
//       </div>
//       &nbsp;
//       &nbsp;
//       &nbsp;
//     </div>
//   );
// };

// export default Lobby;
import { useState } from "react";
import { useOutletContext } from "react-router-dom";
import BettingTab from "../components/tabs/betting";
import MyBets from "../components/tabs/myBets";
import DrawingHistory from "../components/tabs/statsAndHistory";
import Wallet from "../components/tabs/depositAndWithdraw";

// Import translations

interface OutletContext {
  game: ReturnType<typeof import("../hooks/useGame").useGame>;
  gameHistory: any[];
  isMuted: boolean;
  isFullscreen: boolean;
  countdown: number;
  viewerCount: number;
  isSpinning: boolean;
  setIsFullscreen: (value: boolean) => void;
}




const Lobby = () => {
  const { game } = useOutletContext<OutletContext>();
  
  const [language] = useLanguage();


  
  const [selectedAnimals, setSelectedAnimals] = useState<number[]>([]);
  const [betAmount, setBetAmount] = useBetAmount(game.user?.user_id??null,game.recentBets);
  const [activeTab, setActiveTab] = useState<'betting' | 'mybets' | 'drawingHistory' | 'wallet'>('betting');

  const toggleAnimal = (animalId: number): void => {
    setSelectedAnimals((prev: number[]) =>
      prev.includes(animalId) 
        ? prev.filter((id: number) => id !== animalId) 
        : [...prev, animalId]
    );
  };

  

  return (
    <div data-game-lobby className="relative flex-1 flex flex-col overflow-hidden h-screen lg:h-full" style={{
      background: 'repeating-linear-gradient(45deg, transparent, transparent 20px, rgba(220, 20, 60, 0.03) 20px, rgba(220, 20, 60, 0.03) 40px), linear-gradient(180deg, rgb(26, 15, 15) 0%, rgb(13, 2, 8) 100%)'
    }}>
      <div
        className="absolute inset-0 bg-gradient-to-r from-black to-black h-screen pointer-events-none z-0"
        style={{
          backdropFilter: 'blur(5px)',
        }}
      />

      <div className="relative flex-1 overflow-y-auto flex flex-col" style={{ WebkitOverflowScrolling: "touch" }}>
        <LobbyTabs activeTab={activeTab} onChange={setActiveTab} language={language}/>

        {/* Tab Content */}
        <div data-lobby-content className="flex-1 flex flex-col px-2 sm:px-4 py-2">
          {activeTab === 'betting' && (
            <BettingTab
              toggleAnimal={toggleAnimal}
              selectedAnimals={selectedAnimals}
              betAmount={betAmount}
              setBetAmount={setBetAmount}
              moneyAmounts={[100, 500, 1000, 5000]}
              balance={game.user?.balance || 0}
            />
          )}
          {activeTab === 'mybets' && (
            <MyBets />
          )}
          {activeTab === 'drawingHistory' && (
            <DrawingHistory />
          )}
          {activeTab === 'wallet' && <Wallet />}
        </div>
      </div>

    </div>
  );
};

export default Lobby;
