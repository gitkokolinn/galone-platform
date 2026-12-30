import {startPublicRecovery} from '../../../shared/publicRecovery.js';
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
//     const onSoftRefresh = () => { refreshDrawing(); refreshDrawingHistory(); refreshSettings(); };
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
//     drawingHistory,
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
//     refreshDrawingHistory,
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
import {serverConnectionSucceeded} from '../utils/connectionStatus';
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
  betting_paused: boolean;
  recharge_kpay_phone_1: string;
  recharge_wave_phone_1: string;
  video: string;
  video_status: "pause" | "resume";
}

const usePreviewGameInternal = () => {
  const [uiLanguage] = useLanguage();
  const [currentDrawing, setCurrentDrawing] = useState<Drawing | null>(null);
  const [drawingHistory, setDrawingHistory] = useState<any[]>([]);
  const [settings, setSettings] = useState<AppSettings>({
    betting_status: "open",
    betting_paused: false,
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
  const connectTimeoutRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const startupSnapshotTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const mounted = useRef(false), connectionAttempt = useRef(0), lastMessageAt = useRef(0), hiddenAt = useRef(0), hasOpened = useRef(false);
  const activityEpoch=useRef(0);
  const liveEpoch = useRef(0), settingsRead = useRef(0), displayRead = useRef(0);
  const liveSnapshotTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const reconcileLiveSnapshot = () => {
    if (!mounted.current || liveSnapshotTimer.current !== null) return;
    liveSnapshotTimer.current = setTimeout(() => {
      liveSnapshotTimer.current = null;
      if (mounted.current) { void refreshSettings(); void refreshLiveDisplay(); }
    }, 50);
  };
  const { drawWait, handleDrawWaitMessage } = useDrawWait();
  // Live area (announcement card / live-stopped text) is public, so logged-out visitors see it too
  const [liveDisplay, setLiveDisplay] = useState<LiveDisplay | null>(null);
  const refreshLiveDisplay = useCallback(async (signal?:AbortSignal) => {
    if (!mounted.current) return;
    const epoch = liveEpoch.current, read = ++displayRead.current;
    try {
      const snapshot = await newApi.getLiveDisplay(signal);
      if (!mounted.current || read !== displayRead.current) return;
      if (epoch !== liveEpoch.current) { reconcileLiveSnapshot(); return; }
      setLiveDisplay(snapshot);
    } catch { /* keep last */ }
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
    if (['stream_changed', 'video_status', 'live_display_changed', 'live_state'].includes(message.type)) liveEpoch.current += 1;
    switch (message.type) {
      case 'live_display_changed':
        setLiveDisplay((message.data ?? message) as LiveDisplay);
        break;
      case 'live_state':
        setLiveDisplay(prev => prev ? { ...prev, live_ended: !!(message.data?.live_ended ?? message.live_ended) } : prev);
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
        // Source changes do not authorize resuming an intentionally paused Live.
        setSettings(prev => ({ ...prev, ...(typeof message.video === 'string' ? {video: message.video} : {}), ...(['pause', 'resume'].includes(message.video_status) ? {video_status: message.video_status} : {}) }));
        break;
      case 'video_status':
        if (!['pause', 'resume'].includes(message.status)) break;
        setSettings(prev => ({ ...prev, video_status: message.status }));
        break;
      case 'betting_status_changed':
        setSettings(prev => ({ ...prev, betting_status: message.betting_status }));
        break;
      case 'betting_pause_changed':
        setSettings(prev => ({ ...prev, betting_paused: Boolean(message.betting_paused) }));
        break;
      case 'public_notification':
        activityEpoch.current++;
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

  const clearConnectionTimers = () => {
    if (reconnectTimeoutRef.current !== null) clearTimeout(reconnectTimeoutRef.current);
    if (connectTimeoutRef.current !== null) clearTimeout(connectTimeoutRef.current);
    reconnectTimeoutRef.current = connectTimeoutRef.current = null;
  };
  const detachSocket = (socket: WebSocket | null) => {
    if (!socket) return;
    socket.onopen = socket.onmessage = socket.onclose = socket.onerror = null;
    try { socket.close(); } catch { /* Already closed. */ }
  };
  const scheduleReconnect = () => {
    if (!mounted.current || reconnectTimeoutRef.current !== null) return;
    const delay = Math.min(1000 * 2 ** connectionAttempt.current++, 15000);
    reconnectTimeoutRef.current = setTimeout(() => {
      reconnectTimeoutRef.current = null;
      if (!mounted.current) return;
      if (document.visibilityState === 'visible' && navigator.onLine !== false) connectWebSocket();
      else scheduleReconnect();
    }, delay);
  };
  const connectWebSocket = useCallback((force = false) => {
    if (!mounted.current || navigator.onLine === false) return;
    const current = wsRef.current;
    if (!force && (current?.readyState === WebSocket.OPEN || current?.readyState === WebSocket.CONNECTING)) return;
    clearConnectionTimers();
    detachSocket(current);
    wsRef.current = null;
    try {
      const socket = new WebSocket(`${WS_URL}/guest?lang=${newApi.currentLang()}`);
      wsRef.current = socket;
      connectTimeoutRef.current = setTimeout(() => {
        if (!mounted.current || wsRef.current !== socket || socket.readyState === WebSocket.OPEN) return;
        detachSocket(socket); wsRef.current = null; connectTimeoutRef.current = null;
        setIsConnected(false); scheduleReconnect();
      }, 10000);
      socket.onopen = () => {
        if (!mounted.current || wsRef.current !== socket) return;
        clearConnectionTimers();
        if (startupSnapshotTimer.current !== null) clearTimeout(startupSnapshotTimer.current);
        startupSnapshotTimer.current = null;
        connectionAttempt.current = 0; lastMessageAt.current = Date.now();
        setIsConnected(true);
        // Read after subscription, including the first open, to close the
        // initial HTTP -> socket gap. A failed socket has a bounded REST fallback.
        void refreshSettings(); void refreshLiveDisplay();void refreshPublicActivity();
        if (hasOpened.current) void refreshDrawing();
        hasOpened.current = true;
      };
      socket.onmessage = event => {
        if (!mounted.current || wsRef.current !== socket) return;
        lastMessageAt.current = Date.now();
        try { const message=JSON.parse(event.data);if(!['pong','online_count'].includes(message.type))serverConnectionSucceeded();handleWebSocketMessage(message); }
        catch (error) { console.error('Error parsing WebSocket message:', error); }
      };
      const disconnected = () => {
        if (!mounted.current || wsRef.current !== socket) return;
        detachSocket(socket); wsRef.current = null;
        if (connectTimeoutRef.current !== null) clearTimeout(connectTimeoutRef.current);
        connectTimeoutRef.current = null;
        setIsConnected(false); scheduleReconnect();
      };
      socket.onclose = disconnected;
      socket.onerror = disconnected;
    } catch (error) {
      console.error('Failed to connect WebSocket:', error);
      scheduleReconnect();
    }
  }, [handleWebSocketMessage]);

  const disconnectWebSocket = useCallback(() => {
    clearConnectionTimers();
    detachSocket(wsRef.current);
    wsRef.current = null;
    if (mounted.current) setIsConnected(false);
  }, []);
  useEffect(()=>{if(mounted.current&&hasOpened.current)connectWebSocket(true)},[uiLanguage,connectWebSocket]);

  const refreshDrawingHistory = useCallback(async (signal?:AbortSignal) => {
    if (!mounted.current) return;
    try {
      const {data} = await axios.get(`${API_BASE_URL_PORT}/drawing/history`,{params:{limit:10},signal,timeout:12000});
      if (mounted.current && Array.isArray(data?.history)) setDrawingHistory(data.history);
    } catch (error) { console.error("Failed to refresh drawing history:", error); }
  }, []);

  const refreshDrawing = useCallback(async (signal?:AbortSignal) => {
    if (!mounted.current) return;
    try {
      const response = await axios.get(`${API_BASE_URL_PORT}/drawing/current`,{signal,timeout:12000});
      if (!mounted.current) return;
      setCurrentDrawing(previous=>preferDrawing(previous,response.data));
      void refreshDrawingHistory(signal);
    } catch (error) {
      console.error('Failed to refresh drawing:', error);
    }
  }, [refreshDrawingHistory]);

  const refreshSettings = useCallback(async (signal?:AbortSignal) => {
    if (!mounted.current) return;
    const epoch = liveEpoch.current, read = ++settingsRead.current;
    try {
      const response = await axios.get(`${API_BASE_URL_PORT}/settings`,{signal,timeout:12000});
      if (!mounted.current || read !== settingsRead.current) return;
      if (epoch !== liveEpoch.current) { reconcileLiveSnapshot(); return; }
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

  const refreshPublicActivity=async(signal?:AbortSignal)=>{
    const epoch=activityEpoch.current;
    try{const {data}=await axios.get(`${API_BASE_URL_PORT}/activity`,{params:{language:newApi.currentLang()},signal,timeout:12000});if(mounted.current&&epoch===activityEpoch.current&&Array.isArray(data.notifications))setNotifications(data.notifications.slice().reverse())}catch{/* Preserve the public feed. */}
  };
  useEffect(()=>startPublicRecovery({needed:()=>mounted.current&&(wsRef.current?.readyState!==WebSocket.OPEN||Date.now()-lastMessageAt.current>30000),read:(signal:AbortSignal)=>Promise.allSettled([refreshDrawing(signal),refreshSettings(signal),refreshLiveDisplay(signal),refreshPublicActivity(signal)])}),[]);

  // Header "refresh" button: re-fetch in place instead of reloading the page
  useEffect(() => {
    const onSoftRefresh = () => { refreshDrawing(); refreshDrawingHistory(); refreshSettings(); };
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
    mounted.current = true;
    refreshDrawing();
    refreshDrawingHistory();
    connectWebSocket();
    // Ordinary startup takes one source snapshot after the socket opens.
    // A blocked/stuck socket still gets the public REST state promptly.
    startupSnapshotTimer.current = setTimeout(() => {
      startupSnapshotTimer.current = null;
      if (mounted.current && wsRef.current?.readyState !== WebSocket.OPEN) {
        void refreshSettings(); void refreshLiveDisplay();void refreshPublicActivity();
      }
    }, 500);

    const pingInterval = setInterval(() => {
      if (!mounted.current || document.visibilityState !== 'visible' || navigator.onLine === false) return;
      const socket = wsRef.current;
      if (socket?.readyState === WebSocket.OPEN) {
        if (Date.now() - lastMessageAt.current > 90000) connectWebSocket(true);
        else { try { sendPing(); } catch { connectWebSocket(true); } }
      } else if (socket?.readyState !== WebSocket.CONNECTING) connectWebSocket();
    }, 20000);

    // Reconnect on visibility change
    const handleVisibilityChange = (event?: Event) => {
      // The initial pageshow is already covered by startup/onopen. BFCache
      // restores need reconciliation just like returning from another app.
      if (event?.type === 'pageshow' && !('persisted' in event && event.persisted)) return;
      if (document.visibilityState !== 'visible') { hiddenAt.current = Date.now(); return; }
      if (mounted.current && navigator.onLine !== false) {
        const hiddenFor = hiddenAt.current ? Date.now() - hiddenAt.current : 0;
        hiddenAt.current = 0;
        refreshDrawing();refreshSettings();refreshLiveDisplay();
        connectWebSocket(hiddenFor > 15000 || Date.now() - lastMessageAt.current > 90000);
      }
    };
    document.addEventListener('visibilitychange', handleVisibilityChange);
    window.addEventListener('online', handleVisibilityChange);
    window.addEventListener('pageshow', handleVisibilityChange);

    return () => {
      mounted.current = false;
      clearInterval(pingInterval);
      if (startupSnapshotTimer.current !== null) clearTimeout(startupSnapshotTimer.current);
      if (liveSnapshotTimer.current !== null) clearTimeout(liveSnapshotTimer.current);
      startupSnapshotTimer.current = liveSnapshotTimer.current = null;
      document.removeEventListener('visibilitychange', handleVisibilityChange);
      window.removeEventListener('online', handleVisibilityChange);
      window.removeEventListener('pageshow', handleVisibilityChange);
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
    bettingPaused: settings.betting_paused === true,
    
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
    drawingHistory,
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
    refreshDrawingHistory,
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

// Non-throwing variant: returns null outside <PreviewGameProvider>. Lets a component call the hook
// unconditionally (Rules of Hooks) and still work when real game context is available instead.
export const usePreviewGameOptional = (): PreviewGameValue | null => useContext(PreviewGameContext);

export const usePreviewGame = (): PreviewGameValue => {
  const ctx = useContext(PreviewGameContext);
  if (!ctx) throw new Error('usePreviewGame must be used inside <PreviewGameProvider>');
  return ctx;
};
