import {preferDrawing} from '../utils/replayMedia';
import { useLanguage, translate } from '../i18n';
import { TEST_API_BASE, TEST_WS_BASE } from "../config";
// import { useState, useEffect, useCallback, useRef, useMemo } from 'react';
// import axios from 'axios';

// const API_BASE_URL_PORT = TEST_API_BASE;
// const WS_URL = TEST_WS_BASE;

// export interface Drawing {
//   id: number;
//   status: string;
//   resultOne: string;
//   resultTwo: string;
//   resultThree: string;
//   created_at: string;
//   operation: string;
//   betting_state: {
//     type: string;
//     message: string;
//     can_bet: boolean;
//     icon: string;
//     results?: string[];
//   };
// }

// export interface AppSettings {
//   betting_status: "open" | "close";
//   recharge_kpay_phone_1: string;
//   recharge_wave_phone_1: string;
//   video: string;
//   video_status: "pause" | "resume";
// }

// export const usePreviewGame = () => {
//   const [currentDrawing, setCurrentDrawing] = useState<Drawing | null>(null);
//   const [settings, setSettings] = useState<AppSettings>({
//     betting_status: "open",
//     recharge_kpay_phone_1: "",
//     recharge_wave_phone_1: "",
//     video: "",
//     video_status: "resume"
//   });
//   const [onlineUsersCount, setOnlineUsersCount] = useState<number>(0);
//   const [drawingResults, setDrawingResults] = useState<string[]>([]);
//   const [isConnected, setIsConnected] = useState(false);
//   const wsRef = useRef<WebSocket | null>(null);
//   const reconnectTimeoutRef = useRef<ReturnType<typeof setTimeout> | null>(null);

//   // Preview user with 1000 balance
//   const previewUser = useMemo(() => ({
//     user_id: '1',
//     username: 'guest_user',
//     balance: 1000,
//     commission_balance: 0,
//     total_wagered: 0,
//     last_recharge_amount: 0,
//     verified_recharge_amount: 0,
//     is_frozen: false,
//     freeze_reason: null,
//     role: 'user',
//   }), []);

//   const handleWebSocketMessage = useCallback((message: any) => {
//     switch (message.type) {
//       case 'online_count':
//         setOnlineUsersCount(message.count);
//         break;
//       case 'drawing_update':
//         setCurrentDrawing(message.data);
//         if (message.data?.betting_state?.results) {
//           setDrawingResults(message.data.betting_state.results);
//         }
//         break;
//       case 'results_announced':
//         setCurrentDrawing(prev => {
//           if (!prev || (message.drawing_id && Number(message.drawing_id)!==prev.id)) return prev;
//           return {
//             ...prev,
//             betting_state: {
//               ...prev.betting_state,
//               results: message.results,
//               type: 'results_announced',
//               message: message.message || "Results announced",
//               icon: '✅',
//               can_bet: false
//             }
//           };
//         });
//         setDrawingResults(message.results || []);
//         break;
//       case 'betting_closed':
//         refreshDrawing();
//         break;
//       case 'betting_opened':
//         refreshDrawing();
//         break;
//       case 'drawing_cancelled':
//         refreshDrawing();
//         break;
//       case 'closed_for_today':
//         setTimeout(() => refreshDrawing(), 8000);
//         break;
//       case 'stream_changed':
//         // A new link means the stream is live again, so clear any pause.
//         setSettings(prev => ({ ...prev, video: message.video, video_status: 'resume' }));
//         break;
//       case 'video_status':
//         setSettings(prev => ({ ...prev, video_status: message.status }));
//         break;
//       case 'betting_status_changed':
//         setSettings(prev => ({ ...prev, betting_status: message.betting_status }));
//         break;
//       case 'pong':
//       case 'ping':
//         break;
//       default:
//         break;
//     }
//   }, []);

//   const connectWebSocket = useCallback(() => {
//     if (wsRef.current?.readyState === WebSocket.OPEN || wsRef.current?.readyState === WebSocket.CONNECTING) {
//       return;
//     }

//     try {
//       const websocket = new WebSocket(`${WS_URL}/guest`); // guest user ID

//       websocket.onopen = () => {
//         setIsConnected(true);
//         if (reconnectTimeoutRef.current) {
//           clearTimeout(reconnectTimeoutRef.current);
//           reconnectTimeoutRef.current = null;
//         }
//       };

//       websocket.onmessage = (event) => {
//         try {
//           const message = JSON.parse(event.data);
//           handleWebSocketMessage(message);
//         } catch (error) {
//           console.error('Error parsing WebSocket message:', error);
//         }
//       };

//       websocket.onclose = () => {
//         setIsConnected(false);
//         // Reconnect after 3 seconds
//         if (reconnectTimeoutRef.current) {
//           clearTimeout(reconnectTimeoutRef.current);
//         }
//         reconnectTimeoutRef.current = setTimeout(() => {
//           if (document.visibilityState === 'visible') {
//             connectWebSocket();
//           }
//         }, 3000);
//       };

//       websocket.onerror = () => {
//         console.error('WebSocket error');
//         setIsConnected(false);
//       };

//       wsRef.current = websocket;
//     } catch (error) {
//       console.error('Failed to connect WebSocket:', error);
//       setIsConnected(false);
//     }
//   }, [handleWebSocketMessage]);

//   const disconnectWebSocket = useCallback(() => {
//     if (reconnectTimeoutRef.current) {
//       clearTimeout(reconnectTimeoutRef.current);
//       reconnectTimeoutRef.current = null;
//     }
//     if (wsRef.current) {
//       wsRef.current.close();
//       wsRef.current = null;
//     }
//     setIsConnected(false);
//   }, []);

//   const refreshDrawing = useCallback(async () => {
//     try {
//       const response = await axios.get(`${API_BASE_URL_PORT}/drawing/current`);
//       setCurrentDrawing(response.data);
//       if (response.data?.betting_state?.results) {
//         setDrawingResults(response.data.betting_state.results);
//       }
//     } catch (error) {
//       console.error('Failed to refresh drawing:', error);
//     }
//   }, []);

//   const refreshSettings = useCallback(async () => {
//     try {
//       const response = await axios.get(`${API_BASE_URL_PORT}/settings`);
//       // Keep a valid video_status even if the backend omits it.
//       setSettings(prev => ({
//         ...prev,
//         ...response.data,
//         video_status: response.data?.video_status ?? prev.video_status ?? 'resume'
//       }));
//     } catch (error) {
//       console.error('Failed to refresh settings:', error);
//     }
//   }, []);

//   // Header "refresh" button: re-fetch in place instead of reloading the page
//   useEffect(() => {
//     const onSoftRefresh = () => { refreshDrawing(); refreshSettings(); };
//     window.addEventListener('app:soft-refresh', onSoftRefresh);
//     return () => window.removeEventListener('app:soft-refresh', onSoftRefresh);
//   }, [refreshDrawing, refreshSettings]);

//   // Send ping to keep connection alive
//   const sendPing = useCallback(() => {
//     if (wsRef.current?.readyState === WebSocket.OPEN) {
//       wsRef.current.send(JSON.stringify({ type: 'ping' }));
//     }
//   }, []);

//   // Initialize
//   useEffect(() => {
//     refreshDrawing();
//     refreshSettings();
//     connectWebSocket();

//     const pingInterval = setInterval(sendPing, 30000);

//     // Reconnect on visibility change
//     const handleVisibilityChange = () => {
//       if (document.visibilityState === 'visible' && !isConnected) {
//         connectWebSocket();
//       }
//     };
//     document.addEventListener('visibilitychange', handleVisibilityChange);

//     return () => {
//       clearInterval(pingInterval);
//       document.removeEventListener('visibilitychange', handleVisibilityChange);
//       disconnectWebSocket();
//     };
//   }, []);

//   return {
//     // User
//     user: previewUser,
//     isAuthenticated: false,
//     isPreviewMode: true,
    
//     // Drawing info
//     currentDrawing,
//     drawingResults,
//     canBet: currentDrawing?.betting_state?.can_bet ?? false,
//     drawingStatus: currentDrawing?.betting_state?.type ?? 'unknown',
//     statusMessage: currentDrawing?.betting_state?.message ?? "Loading...",
//     statusIcon: currentDrawing?.betting_state?.icon ?? '❓',
    
//     // Settings
//     settings,
//     videoStatus: settings.video_status,
//     bettingSystemOpen: settings.betting_status === "open",
    
//     // Online users
//     onlineUsersCount,
//     isConnected,
    
//     // Refresh functions
//     refreshDrawing,
//     refreshSettings,
//     refreshBalance: async () => {},
    
//     // Betting functions - disabled in preview
//     placeOneNumberBet: async () => { 
//       throw new Error("Please register to bet"); 
//     },
//     placeTwoNumberBet: async () => { 
//       throw new Error("Please register to bet"); 
//     },
//     placeThreeNumberBet: async () => { 
//       throw new Error("Please register to bet"); 
//     },
    
//     // Personal results - always empty
//     personalResult: null,
//     clearPersonalResult: () => {},
    
//     // Empty data for other properties
//     recentBets: null,
//     drawingHistory: [],
//     drawingBets: null,
//     notifications: [],
//     privateNotifications: [],
//     unreadNotificationCount: 0,
//     systemNotifications: [],
//     systemNotificationsUnreadCount: 0,
//     bonuses: [],
//     pendingBonuses: [],
//     unclaimedBonusCount: 0,
//     claimingBonusId: null,
//     totalUnreadCount: 0,
//     pendingWithdrawals: [],
//     withdrawHistory: [],
//     pendingRecharges: [],
//     rechargeHistory: [],
//     pendingCommissionWithdrawals: [],
//     commissionWithdrawHistory: [],
//     profile: null,
//     userFrozen: false,
//     userFreezeReason: null,
    
//     // Disabled functions
//     login: async () => { throw new Error("Please register to bet"); },
//     register: async () => { throw new Error("Please register to bet"); },
//     logout: async () => {},
//     checkAuth: async () => false,
//     connectUser: async () => {},
//     disconnectUser: disconnectWebSocket,
//     sendMessage: sendPing,
//     getWinningBets: () => ({ one: [], two: [] }),
//     getDrawingBets: () => null,
//     getBetsByAnimal: () => ({ one: [], two: [] }),
//     getTotalAmountForAnimal: () => 0,
//     getWithdrawEligibility: () => ({
//       canWithdraw: false,
//       minRechargeHistoryMet: false,
//       wageringRequirementMet: false,
//       totalWagered: 0,
//       lastRechargeAmount: 0,
//       requiredWagering: 0,
//       wageringProgress: 0,
//     }),
//     isUserFrozen: () => ({ frozen: false, reason: null }),
//     setMuted: () => {},
//     checkBetWin: async () => ({ won: false, win_amount: 0 }),
//     refreshBets: async () => {},
//     refreshDrawingHistory: async () => {},
//     refreshCurrentDrawingBets: async () => {},
//     refreshPrivateNotifications: async () => {},
//     markAllNotificationsAsRead: async () => {},
//     clearNotifications: () => {},
//     clearPrivateNotifications: () => {},
//     refreshUnreadCount: async () => {},
//     claimBonus: async () => { throw new Error("Please register to claim bonuses"); },
//     refreshBonuses: async () => {},
//     refreshSystemNotifications: async () => {},
//     markSystemNotificationSeen: async () => {},
//     markAllSystemNotificationsSeen: async () => {},
//     createWithdrawRequest: async () => { throw new Error("Please register to withdraw"); },
//     refreshPendingWithdrawals: async () => {},
//     refreshWithdrawHistory: async () => {},
//     refreshWithdrawData: async () => {},
//     createRechargeRequest: async () => { throw new Error("Please register to recharge"); },
//     refreshPendingRecharges: async () => {},
//     refreshRechargeHistory: async () => {},
//     refreshRechargeData: async () => {},
//     createCommissionWithdrawRequest: async () => { throw new Error("Please register to withdraw commission"); },
//     refreshPendingCommissionWithdrawals: async () => {},
//     refreshCommissionWithdrawHistory: async () => {},
//     refreshCommissionWithdrawData: async () => {},
//     getFullProfile: async () => { throw new Error("Please register to view profile"); },
//     refreshProfile: async () => {},
//     changePassword: async () => { throw new Error("Please register to change password"); },
//     loading: false,
//     error: null,
//   };
// };
import { useState, useEffect, useCallback, useRef, useMemo, createContext, createElement, useContext } from 'react';
import type { ReactNode } from 'react';
import axios from 'axios';
import { useDrawWait } from './useDrawWait';
import * as newApi from '../utils/api';
import type { LiveDisplay } from '../utils/api';

const API_BASE_URL_PORT = TEST_API_BASE;
const WS_URL = TEST_WS_BASE;

export interface Drawing {
  server_time?: string;
  closing_requested?: boolean;
  tilted_video?: import('../utils/replayMedia').TiltedEvidence | null;
  cancel_reason?: 'manual' | 'an_sao' | 'timeout' | null;
  game_paused?: boolean;
  closed_at?: string | null;
  draw_started_at?: string | null;
  ended_at?: string | null;
  id: number;
  status: string;
  resultOne: string;
  resultTwo: string;
  resultThree: string;
  created_at: string;
  operation: string;
  betting_state: {
    type: string;
    message: string;
    can_bet: boolean;
    icon: string;
    results?: string[];
  };
}

export interface AppSettings {
  betting_status: "open" | "close";
  recharge_kpay_phone_1: string;
  recharge_wave_phone_1: string;
  video: string;
  video_status: "pause" | "resume";
}

const usePreviewGameInternal = () => {
  const [uiLanguage] = useLanguage();
  const [currentDrawing, setCurrentDrawing] = useState<Drawing | null>(null);
  const [settings, setSettings] = useState<AppSettings>({
    betting_status: "open",
    recharge_kpay_phone_1: "",
    recharge_wave_phone_1: "",
    video: "",
    video_status: "resume"
  });
  const [onlineUsersCount, setOnlineUsersCount] = useState<number>(0);
  const drawingResults = currentDrawing?.betting_state?.results ?? [];
  const [isConnected, setIsConnected] = useState(false);
  const [notifications, setNotifications] = useState<{ message: string; timestamp: string }[]>([]);
  const wsRef = useRef<WebSocket | null>(null);
  const reconnectTimeoutRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const { drawWait, handleDrawWaitMessage } = useDrawWait();
  // Live area (announcement card / live-stopped text) is public, so logged-out visitors see it too
  const [liveDisplay, setLiveDisplay] = useState<LiveDisplay | null>(null);
  const refreshLiveDisplay = useCallback(async () => {
    try { setLiveDisplay(await newApi.getLiveDisplay()); } catch { /* keep last */ }
  }, []);

  // Preview user with 1000 balance
  const previewUser = useMemo(() => ({
    user_id: '1',
    username: 'guest_user',
    balance: 1000,
    commission_balance: 0,
    total_wagered: 0,
    last_recharge_amount: 0,
    verified_recharge_amount: 0,
    is_frozen: false,
    freeze_reason: null,
    role: 'user',
  }), []);

  const handleWebSocketMessage = useCallback((message: any) => {
    handleDrawWaitMessage(message);
    switch (message.type) {
      case 'live_display_changed':
        setLiveDisplay((message.data ?? message) as LiveDisplay);
        break;
      case 'live_state':
        refreshLiveDisplay();
        break;
      case 'online_count':
        setOnlineUsersCount(message.count);
        break;
      case 'drawing_status':
      case 'drawing_update':
        setCurrentDrawing(previous=>preferDrawing(previous,message.data));
        break;
      case 'results_announced':
        setCurrentDrawing(prev => {
          if (!prev || (message.drawing_id && Number(message.drawing_id)!==prev.id)) return prev;
          return {
            ...prev,
            betting_state: {
              ...prev.betting_state,
              results: message.results,
              type: 'results_announced',
              message: message.message || "Results announced",
              icon: '✅',
              can_bet: false
            }
          };
        });
        break;
      case 'betting_closed':
        refreshDrawing();
        break;
      case 'betting_opened':
        refreshDrawing();
        break;
      case 'drawing_cancelled':
        refreshDrawing();
        break;
      case 'closed_for_today':
        setTimeout(() => refreshDrawing(), 8000);
        break;
      case 'stream_changed':
        // A new link means the stream is live again, so clear any pause.
        setSettings(prev => ({ ...prev, video: message.video, video_status: 'resume' }));
        break;
      case 'video_status':
        setSettings(prev => ({ ...prev, video_status: message.status }));
        break;
      case 'betting_status_changed':
        setSettings(prev => ({ ...prev, betting_status: message.betting_status }));
        break;
      case 'public_notification':
        // live feed in the side panel (same data the real streamer shows)
        setNotifications(prev => [
          ...prev,
          message.message === undefined
            ? { message: message.data?.message, timestamp: message.data?.timestamp }
            : { message: message.message, timestamp: message.timestamp }
        ]);
        break;
      case 'pong':
      case 'ping':
        break;
      default:
        break;
    }
  }, []);

  const connectWebSocket = useCallback(() => {
    if (wsRef.current?.readyState === WebSocket.OPEN || wsRef.current?.readyState === WebSocket.CONNECTING) {
      return;
    }

    try {
      const websocket = new WebSocket(`${WS_URL}/guest`); // guest user ID

      websocket.onopen = () => {
        setIsConnected(true);
        refreshDrawing();refreshSettings();refreshLiveDisplay();
        if (reconnectTimeoutRef.current) {
          clearTimeout(reconnectTimeoutRef.current);
          reconnectTimeoutRef.current = null;
        }
      };

      websocket.onmessage = (event) => {
        try {
          const message = JSON.parse(event.data);
          handleWebSocketMessage(message);
        } catch (error) {
          console.error('Error parsing WebSocket message:', error);
        }
      };

      websocket.onclose = () => {
        setIsConnected(false);
        // Reconnect after 3 seconds
        if (reconnectTimeoutRef.current) {
          clearTimeout(reconnectTimeoutRef.current);
        }
        reconnectTimeoutRef.current = setTimeout(() => {
          if (document.visibilityState === 'visible') {
            connectWebSocket();
          }
        }, 3000);
      };

      websocket.onerror = () => {
        console.error('WebSocket error');
        setIsConnected(false);
      };

      wsRef.current = websocket;
    } catch (error) {
      console.error('Failed to connect WebSocket:', error);
      setIsConnected(false);
    }
  }, [handleWebSocketMessage]);

  const disconnectWebSocket = useCallback(() => {
    if (reconnectTimeoutRef.current) {
      clearTimeout(reconnectTimeoutRef.current);
      reconnectTimeoutRef.current = null;
    }
    if (wsRef.current) {
      wsRef.current.close();
      wsRef.current = null;
    }
    setIsConnected(false);
  }, []);

  const refreshDrawing = useCallback(async () => {
    try {
      const response = await axios.get(`${API_BASE_URL_PORT}/drawing/current`);
      setCurrentDrawing(previous=>preferDrawing(previous,response.data));
    } catch (error) {
      console.error('Failed to refresh drawing:', error);
    }
  }, []);

  const refreshSettings = useCallback(async () => {
    try {
      const response = await axios.get(`${API_BASE_URL_PORT}/settings`);
      // Keep a valid video_status even if the backend omits it.
      setSettings(prev => ({
        ...prev,
        ...response.data,
        video_status: response.data?.video_status ?? prev.video_status ?? 'resume'
      }));
    } catch (error) {
      console.error('Failed to refresh settings:', error);
    }
  }, []);

  // Header "refresh" button: re-fetch in place instead of reloading the page
  useEffect(() => {
    const onSoftRefresh = () => { refreshDrawing(); refreshSettings(); };
    window.addEventListener('app:soft-refresh', onSoftRefresh);
    return () => window.removeEventListener('app:soft-refresh', onSoftRefresh);
  }, [refreshDrawing, refreshSettings]);

  // Send ping to keep connection alive
  const sendPing = useCallback(() => {
    if (wsRef.current?.readyState === WebSocket.OPEN) {
      wsRef.current.send(JSON.stringify({ type: 'ping' }));
    }
  }, []);

  // Initialize
  useEffect(() => {
    refreshDrawing();
    refreshSettings();
    connectWebSocket();

    const pingInterval = setInterval(sendPing, 30000);

    // Reconnect on visibility change
    const handleVisibilityChange = () => {
      if (document.visibilityState === 'visible') {
        refreshDrawing();refreshSettings();refreshLiveDisplay();
        connectWebSocket();
      }
    };
    document.addEventListener('visibilitychange', handleVisibilityChange);
    window.addEventListener('online', handleVisibilityChange);

    return () => {
      clearInterval(pingInterval);
      document.removeEventListener('visibilitychange', handleVisibilityChange);
      window.removeEventListener('online', handleVisibilityChange);
      disconnectWebSocket();
    };
  }, []);

  return {
    // User
    user: previewUser,
    uiLanguage,
    isAuthenticated: false,
    isPreviewMode: true,
    
    // Drawing info
    currentDrawing,
    drawingResults,
    drawWait,
    liveDisplay,
    notifications,
    canBet: currentDrawing?.betting_state?.can_bet ?? false,
    drawingStatus: currentDrawing?.betting_state?.type ?? 'unknown',
    statusMessage: translate(({betting_open:'betting_open',betting_closed_no_results:'betting_closed',results_announced:'results_announced',cancelled_refund:'round_cancelled',closed_for_today:'closed_for_today',game_paused:'pause_title'} as Record<string,string>)[currentDrawing?.betting_state?.type??'']??'loading',uiLanguage),
    statusIcon: currentDrawing?.betting_state?.icon ?? '❓',
    
    // Settings
    settings,
    videoStatus: settings.video_status,
    bettingSystemOpen: settings.betting_status === "open",
    
    // Online users
    onlineUsersCount,
    isConnected,
    
    // Refresh functions
    refreshDrawing,
    refreshSettings,
    refreshBalance: async () => {},
    
    // Betting functions - disabled in preview
    placeOneNumberBet: async () => { 
      throw new Error("Please register to bet"); 
    },
    placeTwoNumberBet: async () => { 
      throw new Error("Please register to bet"); 
    },
    placeThreeNumberBet: async () => { 
      throw new Error("Please register to bet"); 
    },
    
    // Personal results - always empty
    personalResult: null,
    clearPersonalResult: () => {},
    
    // Empty data for other properties
    recentBets: null,
    drawingHistory: [],
    drawingBets: null,
    privateNotifications: [],
    unreadNotificationCount: 0,
    systemNotifications: [],
    systemNotificationsUnreadCount: 0,
    bonuses: [],
    pendingBonuses: [],
    unclaimedBonusCount: 0,
    claimingBonusId: null,
    totalUnreadCount: 0,
    pendingWithdrawals: [],
    withdrawHistory: [],
    pendingRecharges: [],
    rechargeHistory: [],
    pendingCommissionWithdrawals: [],
    commissionWithdrawHistory: [],
    profile: null,
    userFrozen: false,
    userFreezeReason: null,
    
    // Disabled functions
    login: async () => { throw new Error("Please register to bet"); },
    register: async () => { throw new Error("Please register to bet"); },
    logout: async () => {},
    checkAuth: async () => false,
    connectUser: async () => {},
    disconnectUser: disconnectWebSocket,
    sendMessage: sendPing,
    getWinningBets: () => ({ one: [], two: [] }),
    getDrawingBets: () => null,
    getBetsByAnimal: () => ({ one: [], two: [] }),
    getTotalAmountForAnimal: () => 0,
    getWithdrawEligibility: () => ({
      canWithdraw: false,
      minRechargeHistoryMet: false,
      wageringRequirementMet: false,
      totalWagered: 0,
      lastRechargeAmount: 0,
      requiredWagering: 0,
      wageringProgress: 0,
    }),
    isUserFrozen: () => ({ frozen: false, reason: null }),
    setMuted: () => {},
    checkBetWin: async () => ({ won: false, win_amount: 0 }),
    refreshBets: async () => {},
    refreshDrawingHistory: async () => {},
    refreshCurrentDrawingBets: async () => {},
    refreshPrivateNotifications: async () => {},
    markAllNotificationsAsRead: async () => {},
    clearNotifications: () => {},
    clearPrivateNotifications: () => {},
    refreshUnreadCount: async () => {},
    claimBonus: async () => { throw new Error("Please register to claim bonuses"); },
    refreshBonuses: async () => {},
    refreshSystemNotifications: async () => {},
    markSystemNotificationSeen: async () => {},
    markAllSystemNotificationsSeen: async () => {},
    createWithdrawRequest: async () => { throw new Error("Please register to withdraw"); },
    refreshPendingWithdrawals: async () => {},
    refreshWithdrawHistory: async () => {},
    refreshWithdrawData: async () => {},
    createRechargeRequest: async () => { throw new Error("Please register to recharge"); },
    refreshPendingRecharges: async () => {},
    refreshRechargeHistory: async () => {},
    refreshRechargeData: async () => {},
    createCommissionWithdrawRequest: async () => { throw new Error("Please register to withdraw commission"); },
    refreshPendingCommissionWithdrawals: async () => {},
    refreshCommissionWithdrawHistory: async () => {},
    refreshCommissionWithdrawData: async () => {},
    getFullProfile: async () => { throw new Error("Please register to view profile"); },
    refreshProfile: async () => {},
    changePassword: async () => { throw new Error("Please register to change password"); },
    loading: false,
    error: null,
  };
};

type PreviewGameValue = ReturnType<typeof usePreviewGameInternal>;
const PreviewGameContext = createContext<PreviewGameValue | null>(null);

// One shared guest game instance: one WebSocket and one set of requests per visitor.
// (Before, the streamer, the lobby and the betting panel each created their own, so every
// guest was counted three times in the online users number.)
export const PreviewGameProvider = ({ children }: { children: ReactNode }) => {
  const game = usePreviewGameInternal();
  return createElement(PreviewGameContext.Provider, { value: game }, children);
};

export const usePreviewGame = (): PreviewGameValue => {
  const ctx = useContext(PreviewGameContext);
  if (!ctx) throw new Error('usePreviewGame must be used inside <PreviewGameProvider>');
  return ctx;
};
