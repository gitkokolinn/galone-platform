import { TEST_WS_BASE } from "../config";
import { useEffect, useState } from 'react';
import useWebSocket, { ReadyState } from 'react-use-websocket';

// Betting states
export type BettingStateType =
  | 'betting_open'
  | 'betting_closed_no_results'
  | 'results_announced'
  | 'cancelled_refund'
  | 'closed_for_today';

export interface BettingState {
  type: BettingStateType;
  message: string;
  icon: string;
  results?: string[];
}

// Drawing state sent from WebSocket
export interface DrawingState {
  id: string | number; // always exists
  resultOne?: string;
  resultTwo?: string;
  resultThree?: string;
  betting_state?: BettingState;
}

// Recent win type
export interface RecentWin {
  userId?: number;
  username?: string;
  win_amount?: number;
  resultOne?: string;
  resultTwo?: string;
  win_times?: number;
  totalBalance?: number;
  beforeBalance?: number;
}

// Incoming WebSocket message type
interface WebSocketMessage {
  type: string;
  message?: string;
  data?: any;
  results?: string[];
}

export const useGameWebSocket = (userId?: string | number) => {
  const [drawingState, setDrawingState] = useState<DrawingState | null>(null);
  const [recentWins, setRecentWins] = useState<RecentWin[]>([]);
  const [balance, setBalance] = useState<number | null>(null);

  const socketUrl = userId ? `${TEST_WS_BASE}/${userId}?token=${encodeURIComponent(localStorage.getItem("token") || "")}` : null;

  const {
    sendJsonMessage,
    lastJsonMessage,
    readyState,
  } = useWebSocket(socketUrl, {
    onOpen: () => console.log('WebSocket connected'),
    shouldReconnect: () => true,
    reconnectAttempts: 10,
    reconnectInterval: 3000,
  });


  useEffect(() => {
    if (!lastJsonMessage) return;

    const message = lastJsonMessage as WebSocketMessage;

    switch (message.type) {
      case 'drawing_status':
      case 'drawing_update':

        setDrawingState(message.data);
        break;

      case 'betting_open':
        setDrawingState(prev => ({
          id: prev?.id ?? 0,
          resultOne: prev?.resultOne,
          resultTwo: prev?.resultTwo,
          resultThree: prev?.resultThree,
          betting_state: {
            type: 'betting_open',
            message: message.message || '',
            icon: '🟢',
          },
        }));
        break;

      case 'betting_closed':
        setDrawingState(prev => ({
          id: prev?.id ?? 0,
          resultOne: prev?.resultOne,
          resultTwo: prev?.resultTwo,
          resultThree: prev?.resultThree,
          betting_state: {
            type: 'betting_closed_no_results',
            message: message.message || '',
            icon: '🟡',
          },
        }));
        break;

      case 'results_announced':
        setDrawingState(prev => ({
          id: prev?.id ?? 0,
          resultOne: message.results?.[0] ?? prev?.resultOne,
          resultTwo: message.results?.[1] ?? prev?.resultTwo,
          resultThree: message.results?.[2] ?? prev?.resultThree,
          betting_state: {
            type: 'results_announced',
            message: message.message || '',
            icon: '✅',
            results: message.results,
          },
        }));
        break;

      case 'drawing_cancelled':
        setDrawingState(prev => ({
          id: prev?.id ?? 0,
          resultOne: prev?.resultOne,
          resultTwo: prev?.resultTwo,
          resultThree: prev?.resultThree,
          betting_state: {
            type: 'cancelled_refund',
            message: message.message || '',
            icon: '⚠️',
          },
        }));
        break;

      case 'closed_for_today':
        setDrawingState(prev => ({
          id: prev?.id ?? 0,
          resultOne: prev?.resultOne,
          resultTwo: prev?.resultTwo,
          resultThree: prev?.resultThree,
          betting_state: {
            type: 'closed_for_today',
            message: message.message || '',
            icon: '🔴',
          },
        }));
        break;

      case 'user_win':
        if (message.data) {
          setRecentWins(prev => [message.data, ...prev].slice(0, 10));
        }
        break;

      case 'balance_update':
        if (message.data?.balance !== undefined) setBalance(message.data.balance);
        break;

      default:
        break;
    }
  }, [lastJsonMessage]);

  const canPlaceBet = drawingState?.betting_state?.type === 'betting_open';

  return {
    connected: readyState === ReadyState.OPEN,
    drawingState,
    recentWins,
    balance,
    canPlaceBet,
    stateDisplay: drawingState?.betting_state ?? null,
    sendMessage: sendJsonMessage,
  };
};

