import {bindPlayerPresence} from '../../../shared/playerPresence.js';
import {bindForegroundResume} from '../../../shared/foregroundResume.js';
import {mergeAccess,type AccessState} from '../../../shared/accountAccess.js';
import {PLAYER_ACCESS_CHANGED} from '../utils/sessionClient';
import {startPublicRecovery} from '../../../shared/publicRecovery.js';
import {beginLogout,confirmLogout,logoutPending} from '../utils/logoutConfirmation';
import {submitBet,retryBet,usePendingBet} from '../utils/betSubmission';
import {setGameAudioMuted} from '../utils/roundAudio';
import {preferDrawing} from '../utils/replayMedia';
import { readableError, translate, useLanguage, getLanguage } from '../i18n';
import { TEST_API_BASE, TEST_WS_BASE } from "../config";
import { useState, useEffect, useCallback, useRef, useMemo, createContext, createElement, useContext } from 'react';
import type { ReactNode } from 'react';
import axios from 'axios';
import {restoreSavedSession,resetPrivateRequests,privateSessionVersion,currentPrivateSession,PLAYER_SESSION_CHANGED,changedPlayerStorage,playerSessionIdentity} from '../utils/sessionClient';
import {prepareRegistrationDevice} from '../utils/registrationDevice';
import {serverConnectionSucceeded} from '../utils/connectionStatus';
import { useDrawWait } from "./useDrawWait";
import * as newApi from "../utils/api";
import type { PaymentStatus, LiveDisplay, TickerInfo } from "../utils/api";

const t = (key: string): string => {
  const lang = getLanguage();
  return translate(key, lang);
};

const API_BASE_URL_PORT = TEST_API_BASE;
const WS_URL = TEST_WS_BASE;
function betErrorMessage(error: any): string {
  if (error.response?.status === 401) return readableError(error.response?.data?.detail,t("session_ended"));
  return readableError(error.response?.data?.detail || error.message, t("bet_failed_message"));
}

export interface User {
  access_ban?: AccessState;
  user_id: string;
  username: string;
  balance: number;
  commission_balance: number;
  total_wagered: number;
  last_recharge_amount: number;
  verified_recharge_amount?: number; 
  account_restricted?: boolean;
  account_review_version?: number;
  is_frozen?: boolean;
  freeze_reason?: string | null;
  role: string;
  vip_level?: number;
  lifetime_deposit?: number;
  withdraw_hold?: number;
}

export interface AppSettings {
  betting_status: "open" | "close";
  betting_paused: boolean;
  recharge_kpay_phone_1: string;
  recharge_wave_phone_1: string;
  video_status: "pause" | "resume"; 
  video: string;
}
export interface Drawing {
  server_time?: string;
  tilted_video?: import('../utils/replayMedia').TiltedEvidence | null;
  cancel_reason?: 'manual' | 'an_sao' | 'timeout' | null;
  game_paused?: boolean;
  closing_requested?: boolean;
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

export interface OneNumberBet {
  id: number;
  play_id: number;
  result: string;
  amount: number;
  commission: number | null;
  status: string;
  created_at: string;
}

export interface TwoNumberBet {
  id: number;
  play_id: number;
  resultOne: string;
  resultTwo: string;
  amount: number;
  commission: number | null;
  status: string;
  created_at: string;
}

export interface FormattedOneBet {
  id: number;
  user_id: string;
  username: string;
  animal: string;
  amount: number;
  status: string;
  created_at: string | null;
  is_mine: boolean;
}

export interface FormattedTwoBet {
  id: number;
  user_id: string;
  username: string;
  animal1: string;
  animal2: string;
  amount: number;
  status: string;
  created_at: string | null;
  is_mine: boolean;
}

export interface DrawingBetsUpdate {
  play_id: number;
  one_bets: FormattedOneBet[];
  two_bets: FormattedTwoBet[];
  total_bets_count: number;
  total_bets_amount: number;
}

export interface BetDetails {
  bet_id: number;
  animal?: string;
  animal1?: string;
  animal2?: string;
  amount: number;
  won: boolean;
  win_amount: number;
  multiplier: number;
}

export interface PersonalResult {
  drawing_id?: number;
  user_id: string;
  username: string;
  balance: number;
  total_won: number;
  has_won: boolean;
  bets: {
    one_number: BetDetails[];
    two_number: BetDetails[];
  };
}

export interface RecentBetsResponse {
  one_bets: OneNumberBet[];
  two_bets: TwoNumberBet[];
}

export interface WebSocketMessage {
  type: string;
  [key: string]: any;
}

export interface DrawingHistoryItem {
  cancel_reason?: string | null;
  id: number;
  resultOne: string;
  resultTwo: string;
  resultThree: string;
  created_at: string | null;
  status: string;
  label?: 'round_cancelled' | 'an_sao' | null;
  cancelled?: boolean;
  show_refund_video?: boolean;
  label_text?: string;
}

export interface DrawingHistoryResponse {
  history: DrawingHistoryItem[];
  count: number;
}

export interface WithdrawRequest {
  user_id: string;
  amount: number;
  method: string;
  acc_name: string;
  acc_number: string;
}

export interface WithdrawResponse {
  held_amount?: number;
  status: string;
  message: string;
  withdraw_id: number;
}

export interface PendingWithdrawItem {
  id: number;
  amount: number;
  method: string;
  acc_name: string;
  acc_number: string;
  created_at: string | null;
  status: string;
}

export interface PendingWithdrawalsResponse {
  pending_withdrawals: PendingWithdrawItem[];
  count: number;
}

export interface WithdrawHistoryItem {
  id: number;
  amount: number;
  method: string;
  acc_name: string;
  acc_number: string;
  status: string;
  created_at: string | null;
  updated_at: string | null;
  has_payout_receipt?:boolean;
  transfer_reference_last5?:string|null;
}

export interface WithdrawHistoryResponse {
  history: WithdrawHistoryItem[];
  count: number;
}

export interface RechargeRequest {
  recipient_token?: string;
  user_id: string;
  amount: number;
  method: string;
  acc_name: string;
  acc_number: string;
  transaction_number: string;
}

export interface RechargeResponse {
  status: string;
  message: string;
  recharge_id: number;
}

export interface PendingRechargeItem {
  id: number;
  amount: number;
  method: string;
  acc_name: string;
  acc_number: string;
  transaction_number: string;
  created_at: string | null;
  status: string;
}

export interface PendingRechargesResponse {
  pending_recharges: PendingRechargeItem[];
  count: number;
}

export interface RechargeHistoryItem {
  id: number;
  amount: number;
  method: string;
  acc_name: string;
  acc_number: string;
  transaction_number: string;
  status: string;
  created_at: string | null;
  updated_at: string | null;
}

export interface RechargeHistoryResponse {
  history: RechargeHistoryItem[];
  count: number;
}

export interface PublicNotification {
  message: string;
  timestamp: string;
}

export interface PrivateNotification {
  context?: Record<string,unknown>|null;
  id: number;
  user_id: string;
  message: string;
  myanmar_message: string;
  chinese_message?: string;
  title_my?: string;
  title_ch?: string;
  action_url?: string;
  type: string;
  read: boolean;
  created_at: string;
  mode: string;
}

export interface PrivateNotificationsResponse {
  notifications: PrivateNotification[];
  unread_count: number;
  count: number;
}

export interface Bonus {
  id: number;
  amount: number;
  description: string;
  status: string;
  bonus_type: string;
  created_at: string;
  claimed_at: string | null;
}

export interface BonusesResponse {
  bonuses: Bonus[];
  unclaimed_count: number;
  total: number;
}

export interface ClaimBonusResponse {
  status: string;
  message: string;
  bonus_id: number;
  amount: number;
  new_balance: number;
}

export interface SystemNotification {
  id: number;
  user_id: number | null;
  title: string;
  message: string;
  notification_type: string;
  created_at: string;
  read: boolean;
}

export interface SystemNotificationsResponse {
  notifications: SystemNotification[];
  unread_count: number;
  count: number;
}

export interface CommissionWithdrawRequest {
  user_id: string;
  amount: number;
  method: string;
  acc_name: string;
  acc_number: string;
}

export interface CommissionWithdrawResponse {
  status: string;
  message: string;
  withdraw_id: number;
  new_commission_balance: number;
}

export interface PendingCommissionWithdrawItem {
  id: number;
  amount: number;
  method: string;
  acc_name: string;
  acc_number: string;
  created_at: string | null;
  status: string;
}

export interface PendingCommissionWithdrawalsResponse {
  pending_commission_withdrawals: PendingCommissionWithdrawItem[];
  count: number;
}

export interface CommissionWithdrawHistoryItem {
  id: number;
  amount: number;
  method: string;
  acc_name: string;
  acc_number: string;
  status: string;
  created_at: string | null;
  updated_at: string | null;
  has_payout_receipt?:boolean;
  transfer_reference_last5?:string|null;
}

export interface CommissionWithdrawHistoryResponse {
  history: CommissionWithdrawHistoryItem[];
  count: number;
}

export interface FullProfile {
  activity_date?: string;
  activity_timezone?: string;
  vip_level?: number;
  lifetime_deposit?: number;
  withdraw_hold?: number;
  account_restricted?: boolean;
  account_review_version?: number;
  is_frozen?: boolean;
  freeze_reason?: string;
  verified_betting_amount?: number;
  user_id: string;
  username: string;
  phone: string;
  balance: number;
  commission_balance: number;
  all_time_commission: number;
  role: string;
  is_agent: boolean;
  created_at: string | null;
  inviter_id: string | null;
  inviter_username: string | null;
  second_inviter_id: string | null;
  second_inviter_username: string | null;
  direct_invites: number;
  second_level_invites: number;
  today_deposit: number;
  all_time_deposit: number;
  today_withdraw: number;
  all_time_withdraw: number;
  today_bet_amount: number;
  today_bet_count: number;
  all_time_bet_amount: number;
  all_time_bet_count: number;
  total_wagered: number;
  last_recharge_amount: number;
}

export interface InitDataResponse {
  user: User;
  drawing: Drawing;
  recent_bets: RecentBetsResponse;
  drawing_history: DrawingHistoryItem[];
  current_bets: {
    drawing_id: number;
    total_bets: number;
    bets: {
      one: any[];
      two: any[];
    };
  };
  pending_withdrawals: PendingWithdrawItem[];
  withdraw_history: WithdrawHistoryItem[];
  pending_recharges: PendingRechargeItem[];
  recharge_history: RechargeHistoryItem[];
  private_notifications: PrivateNotification[];
  unread_notification_count: number;
  public_notifications: PublicNotification[];
  bonuses: Bonus[];
  unclaimed_bonus_count: number;
  system_notifications: SystemNotification[];
  system_notifications_unread_count: number;
}

export interface LoginRequest {
  username: string;
  password: string;
  rememberMe?: boolean;
}

export interface RegisterRequest {
  username: string;
  phone: string;
  password: string;
  inviteCode?: string;
}

export interface AuthResponse {
  token?: string;
  success: boolean;
  message?: string;
  user_id: string;
  username: string;
  balance: number;
  register_bonus?: number;
}

export interface WithdrawEligibility {
  canWithdraw: boolean;
  minRechargeHistoryMet: boolean;
  wageringRequirementMet: boolean;
  totalWagered: number;
  lastRechargeAmount: number;
  requiredWagering: number;
  wageringProgress: number;
  // Added by the Deposit/Withdraw/VIP update (1x turnover, server is the source of truth)
  reasons?: string[];
  messages?: Record<string, any>;
  message?: any;
  turnover?: { required: number; done: number; remaining: number; met: boolean };
  remainingTurnover?: number;
  hasUnsettledBet?: boolean;
  unsettledBets?: number;
  paymentOpen?: boolean;
  hasPendingWithdraw?: boolean;
  withdrawableAmount?: number;
  heldAmount?: number;
}

export const ANIMAL_TO_ID: { [key: string]: number } = {
  'Tiger': 1, 'Elephant': 2, 'Fish': 3,
  'Tortoise': 4, 'Chicken': 5, 'Shrimp': 6
};

export const ID_TO_ANIMAL: { [key: number]: string } = {
  1: 'Tiger', 2: 'Elephant', 3: 'Fish',
  4: 'Tortoise', 5: 'Chicken', 6: 'Shrimp'
};

const parseCurrentBets = (data: any): DrawingBetsUpdate => {
  const one_bets: FormattedOneBet[] = data.bets.one.map((bet: any) => ({
    id: bet.id, user_id: bet.user_id, username: "",
    animal: bet.result, amount: bet.amount, status: bet.status,
    created_at: bet.created_at, is_mine: bet.is_mine ?? false
  }));
  const two_bets: FormattedTwoBet[] = data.bets.two.map((bet: any) => ({
    id: bet.id, user_id: bet.user_id, username: "",
    animal1: bet.resultOne, animal2: bet.resultTwo,
    amount: bet.amount, status: bet.status,
    created_at: bet.created_at, is_mine: bet.is_mine ?? false
  }));
  return {
    play_id: data.drawing_id, one_bets, two_bets,
    total_bets_count: data.total_bets,
    total_bets_amount: [...one_bets, ...two_bets].reduce((s, b) => s + b.amount, 0)
  };
};

const useGameInternal = () => {
  const [uiLanguage] = useLanguage();
  const [user, setUser] = useState<User | null>(null);
  const [onlineUsersCount, setOnlineUsersCount] = useState<number>(0);
  const [settings, setSettings] = useState<AppSettings>({
    betting_status: "open",
    betting_paused: false,
    recharge_kpay_phone_1: "",
    recharge_wave_phone_1: "",
    // No example video or cached pause: wait for the current server settings.
    video: "",
    video_status: "resume"
  });
  // ── Deposit/Withdraw/VIP update: server-driven state ──
  const [paymentStatus, setPaymentStatus] = useState<PaymentStatus | null>(null);
  const [liveDisplay, setLiveDisplay] = useState<LiveDisplay | null>(null);
  const [ticker, setTicker] = useState<TickerInfo | null>(null);
  // bumped by websocket events so pages (VIP / cashback / wallet) know to re-read their endpoint
  const [vipTick, setVipTick] = useState(0);
  const balanceSequence=useRef(0);
  const pendingBet=usePendingBet(user?.user_id);
  const [cashbackTick, setCashbackTick] = useState(0);
  const [walletTick, setWalletTick] = useState(0);
  const [currentDrawing, setCurrentDrawing] = useState<Drawing | null>(null);
  const [recentBets, setRecentBets] = useState<RecentBetsResponse | null>(null);
  const [drawingBets, setDrawingBets] = useState<DrawingBetsUpdate | null>(null);
  const [drawingHistory, setDrawingHistory] = useState<DrawingHistoryItem[]>([]);
  const [pendingWithdrawals, setPendingWithdrawals] = useState<PendingWithdrawItem[]>([]);
  const [withdrawHistory, setWithdrawHistory] = useState<WithdrawHistoryItem[]>([]);
  const [pendingRecharges, setPendingRecharges] = useState<PendingRechargeItem[]>([]);
  const [rechargeHistory, setRechargeHistory] = useState<RechargeHistoryItem[]>([]);
  const [notifications, setNotifications] = useState<PublicNotification[]>([]);
  const [privateNotifications, setPrivateNotifications] = useState<PrivateNotification[]>([]);
  const [unreadNotificationCount, setUnreadNotificationCount] = useState<number>(0);

  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [isConnected, setIsConnected] = useState(false);
  const [personalResult, setPersonalResult] = useState<PersonalResult | null>(null);
  const [isAuthenticated, setIsAuthenticated] = useState(false);
  const [bonuses, setBonuses] = useState<Bonus[]>([]);
  const [unclaimedBonusCount, setUnclaimedBonusCount] = useState<number>(0);
  const [systemNotifications, setSystemNotifications] = useState<SystemNotification[]>([]);
  const [systemNotificationsUnreadCount, setSystemNotificationsUnreadCount] = useState<number>(0);
  const activityEpoch=useRef(0);
  const receivedIds=useRef({private:new Set<number>(),system:new Set<number>(),bonus:new Set<number>()});
  useEffect(()=>{receivedIds.current={private:new Set(),system:new Set(),bonus:new Set()}},[user?.user_id]);
  useEffect(()=>{for(const row of privateNotifications)receivedIds.current.private.add(Number(row.id))},[privateNotifications]);
  useEffect(()=>{for(const row of systemNotifications)receivedIds.current.system.add(Number(row.id))},[systemNotifications]);
  useEffect(()=>{for(const row of bonuses)receivedIds.current.bonus.add(Number(row.id))},[bonuses]);
  const receiveOnce=(kind:'private'|'system'|'bonus',id:unknown)=>{
    const value=Number(id);if(!Number.isSafeInteger(value)||value<=0)return false;
    const set=receivedIds.current[kind];if(set.has(value))return false;set.add(value);
    if(set.size>2000)set.delete(set.values().next().value!);return true;
  };
  const [claimingBonusId, setClaimingBonusId] = useState<number | null>(null);
  const bonusVersion=useRef(0),bonusRead=useRef(0),claimedBonusReceipts=useRef(new Map<number,string>());
  const bonusFlight=useRef<{id:number;version:number}|null>(null);
  const resetBonusSession=()=>{bonusVersion.current++;bonusRead.current++;claimedBonusReceipts.current.clear();bonusFlight.current=null;setClaimingBonusId(null)};
  const applyBonusSnapshot=(rows:Bonus[],unclaimed:number)=>{
    if(!Array.isArray(rows))throw Error('Invalid bonus list');
    const stalePending=rows.filter(row=>row.status==='pending'&&claimedBonusReceipts.current.has(Number(row.id))).length;
    for(const row of rows)if(['claimed','credited'].includes(row.status))claimedBonusReceipts.current.set(Number(row.id),row.claimed_at||new Date().toISOString());
    setBonuses(rows.map(row=>row.status==='pending'&&claimedBonusReceipts.current.has(Number(row.id))?{...row,status:'claimed',claimed_at:claimedBonusReceipts.current.get(Number(row.id))!}:row));
    setUnclaimedBonusCount(Math.max(0,(Number(unclaimed)||0)-stalePending));
  };
  const acceptBonusReceipt=(id:number,at=new Date().toISOString())=>{
    if(claimedBonusReceipts.current.has(id))return false;
    bonusVersion.current++;claimedBonusReceipts.current.set(id,at);
    setBonuses(rows=>rows.map(row=>Number(row.id)===id?{...row,status:'claimed',claimed_at:at}:row));
    setUnclaimedBonusCount(count=>Math.max(0,count-1));return true;
  };
  const [pendingCommissionWithdrawals, setPendingCommissionWithdrawals] = useState<PendingCommissionWithdrawItem[]>([]);
  const [commissionWithdrawHistory, setCommissionWithdrawHistory] = useState<CommissionWithdrawHistoryItem[]>([]);
  const [profile, setProfile] = useState<FullProfile | null>(null);
  // waiting-for-the-draw flag (betting closed -> staff press draw -> result late)
  const { drawWait, handleDrawWaitMessage } = useDrawWait();

  const wsRef = useRef<WebSocket | null>(null);
  const connectionAttemptRef = useRef<number>(0);
  const isMountedRef = useRef<boolean>(true);
  const isConnectingRef = useRef<boolean>(false);
  const lastUpdateRef = useRef<number>(0);
  const lastBetsStateRef = useRef<string>('');
  const hasConnectedRef = useRef<boolean>(false);
  const userRef = useRef<User | null>(null);
  // Keep validation and request helpers aligned with every visible balance update.
  useEffect(() => { userRef.current = user; }, [user]);
  const isAuthenticatedRef = useRef<boolean>(false);
  const authCheckRef = useRef<Promise<boolean> | null>(null);
  const sessionIdentityRef=useRef<string|null>(null);
  const reconnectTimerRef = useRef<number | null>(null);
  const connectTimeoutRef = useRef<number | null>(null);
  const lastMessageAtRef = useRef<number>(Date.now());
  const lastResyncAtRef = useRef<number>(0);
  const liveEpoch = useRef(0), settingsRead = useRef(0), displayRead = useRef(0);
  const liveSnapshotTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const reconcileLiveSnapshot = () => {
    if (!isMountedRef.current || liveSnapshotTimer.current !== null) return;
    liveSnapshotTimer.current = setTimeout(() => {
      liveSnapshotTimer.current = null;
      if (isMountedRef.current) { void refreshSettings(); void refreshLiveDisplay(); }
    }, 50);
  };

  const api = {
    login: async (data: LoginRequest): Promise<AuthResponse> => {
      const {username,...rest}=data;
      const response = await axios.post(`${API_BASE_URL_PORT}/auth/login`, {...rest,phone:username,language:getLanguage()});
      return response.data;
    },
    register: async (data: RegisterRequest): Promise<AuthResponse> => {
      await prepareRegistrationDevice();
      const response = await axios.post(`${API_BASE_URL_PORT}/auth/register`, {...data,language:getLanguage()});
      return response.data;
    },
    logout: async (): Promise<void> => {
      await axios.post(`${API_BASE_URL_PORT}/auth/logout`, {});
    },
    getResultsWithStatus: async (userId: string): Promise<any> => {
      const response = await axios.get(`${API_BASE_URL_PORT}/drawing/results-with-status/${userId}`);
      return response.data;
    },
    getSettings: async (signal?:AbortSignal): Promise<AppSettings> => {
      const response = await axios.get(`${API_BASE_URL_PORT}/settings`,{signal});
      return response.data;
    },
    getCurrentUser: async (): Promise<User> => {
      const response = await axios.get(`${API_BASE_URL_PORT}/auth/me`,{timeout:12000});
      return response.data;
    },
    getInitData: async (userId: string): Promise<InitDataResponse> => {
      const response = await axios.get(`${API_BASE_URL_PORT}/init/${userId}`,{timeout:12000});
      return response.data;
    },
    getUser: async (id: string): Promise<User> => {
      const response = await axios.get(`${API_BASE_URL_PORT}/user/${id}`,{timeout:12000});
      return response.data;
    },
    getFullProfile: async (userId: string): Promise<FullProfile> => {
      const response = await axios.get(`${API_BASE_URL_PORT}/user/profile/${userId}`,{timeout:12000});
      return response.data;
    },
    getCurrentDrawing: async (signal?:AbortSignal): Promise<Drawing> => {
      const response = await axios.get(`${API_BASE_URL_PORT}/drawing/current`,{signal});
      return response.data;
    },
    getDrawingHistory: async (limit = 10): Promise<DrawingHistoryResponse> => {
      const response = await axios.get(`${API_BASE_URL_PORT}/drawing/history?limit=${limit}`);
      return response.data;
    },
    getCurrentDrawingBets: async (userId?: string): Promise<DrawingBetsUpdate> => {
      const params = userId ? `?user_id=${userId}` : '';
      const response = await axios.get(`${API_BASE_URL_PORT}/drawing/current-bets${params}`);
      return parseCurrentBets(response.data);
    },
    getUserRecentBets: async (id: string, limit = 10): Promise<RecentBetsResponse> => {
      const response = await axios.get(`${API_BASE_URL_PORT}/bets/recent/${id}?limit=${limit}`);
      return response.data;
    },
    placeOneNumberBet: (userId:string,playId:number,animal:string,amount:number)=>submitBet('one',{user_id:String(userId),play_id:playId,animal,amount}),
    placeTwoNumberBet: (userId:string,playId:number,animal1:string,animal2:string,amount:number)=>submitBet('two',{user_id:String(userId),play_id:playId,animal1,animal2,amount}),
    placeThreeNumberBet: (userId:string,playId:number,animal1:string,animal2:string,animal3:string,amount:number)=>submitBet('three',{user_id:String(userId),play_id:playId,animal1,animal2,animal3,amount}),
    checkBetResult: async (betId: number, betType: 'one' | 'two') => {
      const response = await axios.get(`${API_BASE_URL_PORT}/bet/check/${betType}/${betId}`);
      return response.data;
    },
    createWithdrawRequest: async (data: WithdrawRequest): Promise<WithdrawResponse> => {
      const response = await axios.post(`${API_BASE_URL_PORT}/withdraw`, data);
      return response.data;
    },
    getPendingWithdrawals: async (userId: string): Promise<PendingWithdrawalsResponse> => {
      const response = await axios.get(`${API_BASE_URL_PORT}/withdraw/pending/${userId}`);
      return response.data;
    },
    getWithdrawHistory: async (userId: string, limit = 20): Promise<WithdrawHistoryResponse> => {
      const response = await axios.get(`${API_BASE_URL_PORT}/withdraw/history/${userId}?limit=${limit}`);
      return response.data;
    },
    createRechargeRequest: async (data: RechargeRequest): Promise<RechargeResponse> => {
      const response = await axios.post(`${API_BASE_URL_PORT}/recharge`, data);
      return response.data;
    },
    getPendingRecharges: async (userId: string): Promise<PendingRechargesResponse> => {
      const response = await axios.get(`${API_BASE_URL_PORT}/recharge/pending/${userId}`);
      return response.data;
    },
    getRechargeHistory: async (userId: string, limit = 20): Promise<RechargeHistoryResponse> => {
      const response = await axios.get(`${API_BASE_URL_PORT}/recharge/history/${userId}?limit=${limit}`);
      return response.data;
    },
    getPrivateNotifications: async (userId: string): Promise<PrivateNotificationsResponse> => {
      const response = await axios.get(`${API_BASE_URL_PORT}/notifications/private/${userId}`);
      return response.data;
    },
    markPrivateNotificationSeen: async (id:number) => (await axios.put(`${API_BASE_URL_PORT}/notifications/mark-seen/${id}`)).data,
    markAllNotificationsAsRead: async (): Promise<any> => {
      const response = await axios.put(`${API_BASE_URL_PORT}/notifications/mark-all-seen`);
      return response.data;
    },
    getBonuses: async (userId: string): Promise<BonusesResponse> => {
      const response = await axios.get(`${API_BASE_URL_PORT}/bonuses/${userId}`);
      return response.data;
    },
    claimBonus: async (bonusId: number,protection?:object): Promise<ClaimBonusResponse> => {
      const response = await axios.post(`${API_BASE_URL_PORT}/bonus/claim/${bonusId}`,protection||{});
      return response.data;
    },
    getSystemNotifications: async (userId: string): Promise<SystemNotificationsResponse> => {
      const response = await axios.get(`${API_BASE_URL_PORT}/notifications/system/${userId}`);
      return response.data;
    },
    markSystemNotificationSeen: async (notifId: number): Promise<any> => {
      const response = await axios.put(`${API_BASE_URL_PORT}/notifications/system/mark-seen/${notifId}`);
      return response.data;
    },
    markAllSystemNotificationsSeen: async (userId: string): Promise<any> => {
      const response = await axios.put(`${API_BASE_URL_PORT}/notifications/system/mark-all-seen/${userId}`);
      return response.data;
    },
    createCommissionWithdrawRequest: async (data: CommissionWithdrawRequest): Promise<CommissionWithdrawResponse> => {
      const response = await axios.post(`${API_BASE_URL_PORT}/withdraw/commission`, data);
      return response.data;
    },
    getPendingCommissionWithdrawals: async (userId: string): Promise<PendingCommissionWithdrawalsResponse> => {
      const response = await axios.get(`${API_BASE_URL_PORT}/withdraw/commission/pending/${userId}`);
      return response.data;
    },
    getCommissionWithdrawHistory: async (userId: string, limit = 20): Promise<CommissionWithdrawHistoryResponse> => {
      const response = await axios.get(`${API_BASE_URL_PORT}/withdraw/commission/history/${userId}?limit=${limit}`);
      return response.data;
    },
    changePassword: async (currentPassword: string, newPassword: string): Promise<void> => {
      await axios.post(`${API_BASE_URL_PORT}/auth/change-password`, {
        current_password: currentPassword,
        new_password: newPassword,
      });
    },
  };

  const applyInitData = (data: InitDataResponse, sequence=balanceSequence.current) => {
    sessionIdentityRef.current=playerSessionIdentity(localStorage.getItem('token'));
    const fresh = {
      ...data.user,
      total_wagered: (data.user as any).verified_betting_amount ?? 0,
      last_recharge_amount: (data.user as any).last_recharge_amount ?? 0,
      verified_recharge_amount: (data.user as any).verified_recharge_amount ?? 0,
      is_frozen: (data.user as any).is_frozen ?? false,
      freeze_reason: (data.user as any).freeze_reason ?? null,
    };
    if(String(userRef.current?.user_id)===String(fresh.user_id))fresh.access_ban=mergeAccess(userRef.current?.access_ban,(data.user as User).access_ban);
    if(String(userRef.current?.user_id)===String(fresh.user_id)&&Number(userRef.current?.account_review_version||0)>Number(fresh.account_review_version||0)){fresh.account_restricted=userRef.current?.account_restricted;fresh.account_review_version=userRef.current?.account_review_version}
    if(sequence!==balanceSequence.current&&String(userRef.current?.user_id)===String(fresh.user_id)){
      for(const field of ['balance','commission_balance','withdraw_hold','verified_recharge_amount'] as const){
        const value=userRef.current?.[field];if(value!==undefined)fresh[field]=value;
      }
    }
    userRef.current=fresh;setUser(fresh);
    setCurrentDrawing(previous=>preferDrawing(previous,data.drawing));
    setRecentBets(data.recent_bets);
    setDrawingHistory(data.drawing_history);
    setDrawingBets(parseCurrentBets(data.current_bets));
    setPendingWithdrawals(data.pending_withdrawals);
    setWithdrawHistory(data.withdraw_history);
    setPendingRecharges(data.pending_recharges);
    setRechargeHistory(data.recharge_history);
    setPrivateNotifications(data.private_notifications);
    setUnreadNotificationCount(data.unread_notification_count);
    setNotifications(data.public_notifications.slice().reverse());
    applyBonusSnapshot(data.bonuses??[],data.unclaimed_bonus_count??0);
    setSystemNotifications(data.system_notifications ?? []);
    setSystemNotificationsUnreadCount(data.system_notifications_unread_count ?? 0);
  };

  const lastValidEligibilityRef = useRef<WithdrawEligibility>({
    canWithdraw: false,
    minRechargeHistoryMet: false,
    wageringRequirementMet: false,
    totalWagered: 0,
    lastRechargeAmount: 0,
    requiredWagering: 0,
    wageringProgress: 0,
  });

  // The 1x-turnover rules live on the server. This only reshapes the server answer for the UI
  // (old field names are kept so existing screens keep working). Nothing is calculated here.
  const [serverEligibility, setServerEligibility] = useState<newApi.WithdrawEligibility | null>(null);

  const refreshEligibility = async () => {
    const uid = userRef.current?.user_id;
    if (!uid) return;
    try { setServerEligibility(await newApi.getWithdrawEligibility(uid)); }
    catch (err) { console.error('Failed to refresh withdraw eligibility:', err); }
  };

  const withdrawEligibility = useMemo((): WithdrawEligibility => {
    const e: any = serverEligibility;
    if (!e) return lastValidEligibilityRef.current;
    const required = e.turnover?.required ?? e.requiredWagering ?? 0;
    const done = e.turnover?.done ?? e.totalWagered ?? 0;
    const progress = required > 0 ? Math.min((done / required) * 100, 100) : (e.wageringProgress ?? 0);
    const next: WithdrawEligibility = {
      ...e,
      canWithdraw: !!(e.canWithdraw ?? e.can_withdraw),
      minRechargeHistoryMet: e.minRechargeHistoryMet ?? true,
      wageringRequirementMet: e.turnover?.met ?? e.wageringRequirementMet ?? false,
      totalWagered: done,
      lastRechargeAmount: e.lastRechargeAmount ?? 0,
      requiredWagering: required,
      wageringProgress: progress,
    };
    lastValidEligibilityRef.current = next;
    return next;
  }, [serverEligibility]);

  const getWithdrawEligibility = useCallback(() => {
    return withdrawEligibility;
  }, [withdrawEligibility]);

  const login = async (username: string, password: string, rememberMe = false) => {
    const version=resetPrivateRequests();resetBonusSession();disconnectWebSocket();isAuthenticatedRef.current=false;hasConnectedRef.current=false;
    setLoading(true); setError(null);
    try {
      if(logoutPending()&&!await confirmLogout())throw Object.assign(new Error(t('logout_server_unconfirmed')),{code:'LOGOUT_UNCONFIRMED'});
      const response = await api.login({ username, password, rememberMe });
      if(!currentPrivateSession(version))throw new axios.CanceledError();
      if(response.token)localStorage.setItem('token',response.token);
      const initSequence=balanceSequence.current;
      const initData = await api.getInitData(response.user_id);
      if(!currentPrivateSession(version))throw new axios.CanceledError();
      applyInitData(initData,initSequence);
      setIsAuthenticated(true);

      isAuthenticatedRef.current = true;
      return response;
    } catch (err: any) {
      if(!currentPrivateSession(version))throw err;
      const msg = err.code==='LOGOUT_UNCONFIRMED'?t('logout_server_unconfirmed'):err.response?.data?.detail || t("login_failed");
      setError(msg); throw new Error(msg);
    } finally { if(currentPrivateSession(version))setLoading(false); }
  };

  const register = async (username: string, phone: string, password: string, inviteCode?: string) => {
    const version=resetPrivateRequests();resetBonusSession();disconnectWebSocket();isAuthenticatedRef.current=false;hasConnectedRef.current=false;
    setLoading(true); setError(null);
    try {
      if(logoutPending()&&!await confirmLogout())throw Object.assign(new Error(t('logout_server_unconfirmed')),{code:'LOGOUT_UNCONFIRMED'});
      const response = await api.register({ username, phone, password, inviteCode });
      if(!currentPrivateSession(version))throw new axios.CanceledError();
      if(response.token)localStorage.setItem('token',response.token);
      const initSequence=balanceSequence.current;
      const initData = await api.getInitData(response.user_id);
      if(!currentPrivateSession(version))throw new axios.CanceledError();
      applyInitData(initData,initSequence);
      setIsAuthenticated(true);

      isAuthenticatedRef.current = true;
      return response;
    } catch (err: any) {
      if(!currentPrivateSession(version))throw err;
      const msg = err.code==='LOGOUT_UNCONFIRMED'?t('logout_server_unconfirmed'):err.code==='DEVICE_ALREADY_REGISTERED'?t('device_already_registered'):err.response?.data?.detail || t("register_failed");
      setError(msg); throw new Error(msg);
    } finally { if(currentPrivateSession(version))setLoading(false); }
  };

  const logout = async () => {
    const token=localStorage.getItem('token'),id=String(userRef.current?.user_id||'');
    if(id)beginLogout(id,token);
    localStorage.removeItem('token');localStorage.removeItem('user');disconnectUser();
    // Local privacy takes effect immediately; confirmation continues on Preview.
    void confirmLogout();
  };

  const checkAuth = (): Promise<boolean> => {
    if (!localStorage.getItem('token')) { setLoading(false); return Promise.resolve(false); }
    if (isAuthenticatedRef.current && userRef.current){if(sessionIdentityRef.current===playerSessionIdentity(localStorage.getItem('token')))return Promise.resolve(true);disconnectUser(true)}
    if (authCheckRef.current) return authCheckRef.current;
    if (!userRef.current) setLoading(true);
    const version=privateSessionVersion();
    const task = (async () => {
      try {
        const initData = await restoreSavedSession(async () => {
          const userData = await api.getCurrentUser();
          return api.getInitData(userData.user_id);
        }, () => isMountedRef.current&&currentPrivateSession(version));
        if (!initData || !isMountedRef.current||!currentPrivateSession(version)) return false;
        applyInitData(initData);
        setIsAuthenticated(true);
        userRef.current = {
          ...initData.user,
          total_wagered: (initData.user as any).verified_betting_amount ?? 0,
          last_recharge_amount: (initData.user as any).last_recharge_amount ?? 0,
        };
        isAuthenticatedRef.current = true;
        return true;
      } finally { if(isMountedRef.current&&currentPrivateSession(version))setLoading(false); }
    })();
    authCheckRef.current=task;
    const completed=()=>{if(authCheckRef.current===task)authCheckRef.current=null};void task.then(completed,completed);
    return authCheckRef.current;
  };

  const clearReconnectTimers = () => {
    if (reconnectTimerRef.current) { clearTimeout(reconnectTimerRef.current); reconnectTimerRef.current = null; }
    if (connectTimeoutRef.current) { clearTimeout(connectTimeoutRef.current); connectTimeoutRef.current = null; }
  };

  const detachSocket = (ws: WebSocket | null) => {
    if (!ws) return;
    ws.onopen = null; ws.onmessage = null; ws.onclose = null; ws.onerror = null;
    try { ws.close(); } catch { /* already closed */ }
  };

  // Re-fetch what could have changed while the socket was down (throttled).
  // Public, server-owned switches (payment hours, live area, ticker). Safe to call logged-out.
  const refreshPaymentStatus = async () => {
    try { const status=await newApi.getPaymentStatus(); setPaymentStatus(current=>newApi.preferPaymentStatus(current,status)); } catch (e) { /* keep last known */ }
  };
  const refreshLiveDisplay = async (signal?:AbortSignal) => {
    const epoch = liveEpoch.current, read = ++displayRead.current;
    try {
      const snapshot = await newApi.getLiveDisplay(signal);
      if (!isMountedRef.current || read !== displayRead.current) return;
      if (epoch !== liveEpoch.current) { reconcileLiveSnapshot(); return; }
      setLiveDisplay(snapshot);
    } catch { /* keep last known */ }
  };
  const refreshTicker = async () => {
    try { setTicker(await newApi.getTicker()); } catch (e) { /* keep last known */ }
  };
  const refreshPublicState = () => { refreshPaymentStatus(); refreshLiveDisplay(); refreshTicker(); };

  // One timer for the whole waiting period: the server tells us how long ago betting closed.
  const refreshDrawWaitSnapshot = async () => {
    try {
      const d = await newApi.getDrawWait();
      if (d && d.drawing_id != null && typeof d.elapsed_sec === 'number') {
        handleDrawWaitMessage({ type: 'draw_wait', ...d });
      }
    } catch (e) { /* the stream flag falls back to a local timer */ }
  };

  const resync = (force = false) => {
    const now = Date.now();
    if (!force && now - lastResyncAtRef.current < 2000) return;
    lastResyncAtRef.current = now;
    refreshDrawing();
    refreshSettings();
    refreshCurrentDrawingBets();
    refreshBalance();
    refreshPublicState();
    refreshDrawWaitSnapshot();
    refreshEligibility();
    setWalletTick(x => x + 1); setVipTick(x => x + 1); setCashbackTick(x => x + 1);
  };

  // Never gives up while the user is logged in; backs off 1s, 2s, 4s ... 15s.
  const scheduleReconnect = () => {
    if (!isMountedRef.current || !userRef.current?.user_id || !isAuthenticatedRef.current) return;
    if (reconnectTimerRef.current) return;
    const delay = Math.min(1000 * 2 ** connectionAttemptRef.current, 15000);
    connectionAttemptRef.current += 1;
    reconnectTimerRef.current = window.setTimeout(() => {
      reconnectTimerRef.current = null;
      const uid = userRef.current?.user_id;
      if (isMountedRef.current && uid && isAuthenticatedRef.current) connectWebSocket(uid);
    }, delay);
  };

  const connectWebSocket = useCallback((uid: string) => {
    if (!uid) return;
    clearReconnectTimers();
    detachSocket(wsRef.current);
    wsRef.current = null;
    isConnectingRef.current = true;

    const websocket = new WebSocket(`${WS_URL}/${uid}?token=${encodeURIComponent(localStorage.getItem("token") || "")}`);
    wsRef.current = websocket;

    // A socket stuck in CONNECTING (common right after the phone wakes up) is retried.
    connectTimeoutRef.current = window.setTimeout(() => {
      if (wsRef.current === websocket && websocket.readyState !== WebSocket.OPEN) {
        detachSocket(websocket);
        wsRef.current = null;
        isConnectingRef.current = false;
        setIsConnected(false);
        scheduleReconnect();
      }
    }, 10000);

    websocket.onopen = () => {
      if (wsRef.current !== websocket) return;
      clearReconnectTimers();
      isConnectingRef.current = false;
      connectionAttemptRef.current = 0;
      lastMessageAtRef.current = Date.now();
      setIsConnected(true);
      setError(null);
      // The first source read can predate authentication/socket subscription.
      // Reconcile after every open so a change during that gap is not missed.
      resync(true);void refreshPublicActivity();
    };

    websocket.onmessage = (event) => {
      if (wsRef.current !== websocket) return;
      lastMessageAtRef.current = Date.now();
      try {
        const message=JSON.parse(event.data) as WebSocketMessage;
        if(!['pong','online_count'].includes(message.type))serverConnectionSucceeded();
        handleWebSocketMessage(message);
      } catch (error) {
        console.error('Error parsing WebSocket message:', error);
      }
    };

    websocket.onclose = () => {
      if (wsRef.current !== websocket) return;
      wsRef.current = null;
      isConnectingRef.current = false;
      setIsConnected(false);
      scheduleReconnect();
    };

    websocket.onerror = () => {
      if (wsRef.current !== websocket) return;
      detachSocket(websocket);wsRef.current=null;isConnectingRef.current=false;setIsConnected(false);scheduleReconnect();
      if (document.visibilityState === 'visible') setError(t("websocket_connection_error"));
    };
  }, []);

  const handleWebSocketMessage = useCallback((message: WebSocketMessage) => {
    handleDrawWaitMessage(message);
    if (['stream_changed', 'video_status', 'live_display_changed', 'live_state'].includes(message.type)) liveEpoch.current += 1;
    switch (message.type) {
      case 'online_count':
        setOnlineUsersCount(message.count)
        // alert("online users count:" + message.count)
        break;
      case 'presence_ready':
        window.dispatchEvent(new Event('galone:presence-ready'));
        break;
      case 'pong':
      case 'ping':
        break;
      case 'stream_changed':
        setSettings(prev => ({ ...prev, ...(typeof message.video === 'string' ? {video: message.video} : {}), ...(['pause', 'resume'].includes(message.video_status) ? {video_status: message.video_status} : {}) }));
        break;  
      case 'video_status':               
         if (!['pause', 'resume'].includes(message.status)) break;
         try { localStorage.setItem("video_status", message.status); } catch {}
         setSettings(prev => ({ ...prev, video_status: message.status }));
         break;  
      case 'cleared_drawing_bets':
        break;      
      case "betting_status_changed":
        setSettings(prev => ({ ...prev, betting_status: message.betting_status }));
        break;
      case "betting_pause_changed":
        setSettings(prev => ({ ...prev, betting_paused: Boolean(message.betting_paused) }));
        break;  
      case 'drawing_status':
      case 'drawing_update':
        setCurrentDrawing(previous=>preferDrawing(previous,message.data));
        break;
      case 'account_access': {
        const apply=(prev:User|null)=>prev?{...prev,access_ban:mergeAccess(prev.access_ban,message.data as AccessState)}:prev;
        userRef.current=apply(userRef.current);setUser(apply);break;
      }
      case 'account_review': {
        const data=message.data as {account_restricted:boolean;account_review_version?:number};
        const apply=(prev:User|null)=>!prev||Number(prev.account_review_version||0)>Number(data.account_review_version||0)?prev:{...prev,account_restricted:!!data.account_restricted,account_review_version:Number(data.account_review_version||0)};
        userRef.current=apply(userRef.current);setUser(apply);break;
      }
      case 'balance_update':
        ++balanceSequence.current;
        setUser(prev => {
          if (!prev) return prev;
          const updatedUser = {
            ...prev,
            balance: message.data.balance !== undefined ? message.data.balance : prev.balance,
            commission_balance: message.data.commission_balance !== undefined ? message.data.commission_balance : prev.commission_balance,
            withdraw_hold: message.data.withdraw_hold !== undefined ? message.data.withdraw_hold : prev.withdraw_hold,
          };
          if (message.data.verified_recharge_amount !== undefined) {
            updatedUser.verified_recharge_amount = message.data.verified_recharge_amount;
          }
          if (userRef.current) {
            userRef.current = { ...userRef.current, ...updatedUser };
          }
          return updatedUser;
        });
        break;
      case 'betting_closed':
        refreshDrawing();
        break;
      case 'drawing_cancelled':
        refreshDrawing();
        refreshBalance() 
        break;
      case 'closed_for_today':
        setTimeout(() => {
          refreshDrawing();
        }, 8000);
        break;
      case 'betting_opened':
        
        refreshDrawing();
        setDrawingBets(null);
        break;
      case 'drawing_bets_update': {
        const now = Date.now();
        const msgData = JSON.stringify(message.data);
        if (now - (lastUpdateRef.current || 0) > 2000 || msgData !== lastBetsStateRef.current) {
          setDrawingBets({
            play_id: message.play_id,
            one_bets: message.data.one_bets,
            two_bets: message.data.two_bets,
            total_bets_count: message.data.total_bets_count,
            total_bets_amount: message.data.total_bets_amount
          });
          lastUpdateRef.current = now;
          lastBetsStateRef.current = msgData;
        }
        break;
      }
      case 'results_announced':
        setCurrentDrawing(prev => {
          if (!prev || (message.drawing_id && Number(message.drawing_id)!==prev.id)) return prev;
          setTimeout(() => refreshBalance(), 3000);
          return {
            ...prev,
            betting_state: {
              ...prev.betting_state,
              results: message.results,
              type: 'results_announced',
              message: message.message || t("results_announced_message"),
              icon: '\u2705', can_bet: false
            }
          };
        });
        refreshDrawing(); refreshBets(); refreshDrawingHistory();
        setTimeout(() => refreshResultsWithStatus(), 3000);
        break;
      case 'results_with_status':
        processResultsWithStatus(message);
        break;
      case 'public_notification':
        activityEpoch.current++;
        if (message.message == undefined || null){
          setNotifications(prev =>
            [...prev, { message: message.data.message, timestamp: message.data.timestamp }]
          );
        }else{
          setNotifications(prev =>
            [...prev, { message: message.message, timestamp: message.timestamp }]
          );
        }
        break;
      case 'private_notification': {
        if (!Number.isSafeInteger(Number(message.id)) || Number(message.id)<=0) {void refreshPrivateNotifications();break;}
        if (!receiveOnce('private',message.id)) break;
        const newNotif: PrivateNotification = {
          id: Number(message.id),
          user_id: userRef.current?.user_id || message.user_id || '',
          message: message.message,
          read: false,
          type: message.notification_type || message.type,
          myanmar_message: message.myanmar_message || '',
          chinese_message: message.chinese_message || message.message,
          title_my: message.title_my, title_ch: message.title_ch, action_url: message.action_url,context:message.context,
          created_at: message.timestamp || new Date().toISOString(),
          mode: message.mode || 'info'
        };
        setPrivateNotifications(prev => [newNotif, ...prev].slice(0, 50));
        setUnreadNotificationCount(prev => prev + 1);
        window.dispatchEvent(new CustomEvent('galone:notice-received',{detail:{id:newNotif.id,kind:'private',message:newNotif.message,myanmar_message:newNotif.myanmar_message,chinese_message:newNotif.chinese_message}}));
        break;
      }
      case 'private_notifications_history':
        if (Array.isArray(message.notifications)) {
          setPrivateNotifications(message.notifications);
          if (message.unread_count !== undefined) setUnreadNotificationCount(message.unread_count);
        }
        break;
      case 'notifications_marked_read':
        refreshPrivateNotifications();
        break;
      case 'system_notification': {
        if (message.user_id != null && String(message.user_id)!==String(userRef.current?.user_id)) break;
        if (!receiveOnce('system',message.id)) break;
        const newSysNotif: SystemNotification = {
          id: Number(message.id),
          user_id: message.user_id ?? null,
          title: message.title,
          message: message.message,
          notification_type: message.notification_type || 'info',
          created_at: message.timestamp || new Date().toISOString(),
          read: false,
        };
        setSystemNotifications(prev => {
          if (prev.some(notif => notif.id === newSysNotif.id)) {
            return prev;
          }
          return [newSysNotif, ...prev].slice(0, 50);
        });
        setSystemNotificationsUnreadCount(prev => prev + 1);
        window.dispatchEvent(new CustomEvent('galone:notice-received',{detail:{id:newSysNotif.id,kind:'system',message:newSysNotif.message}}));
        break;
      }
      case 'system_notifications_list':
        if (Array.isArray(message.notifications)) {
          setSystemNotifications(message.notifications);
          if (message.unread_count !== undefined) setSystemNotificationsUnreadCount(message.unread_count);
        }
        break;
      case 'unclaimed_bonuses':
        if(claimedBonusReceipts.current.size)void refreshBonuses();else setUnclaimedBonusCount(message.count ?? 0);
        break;
      case 'bonus_received':
        void refreshBonuses();
        void refreshPrivateNotifications();
        void refreshBalance();
        break;
      case 'new_bonus': {
        if(claimedBonusReceipts.current.has(Number(message.bonus_id)))break;
        if (!receiveOnce('bonus',message.bonus_id)) break;
        const newBonus: Bonus = {
          id: message.bonus_id,
          amount: message.amount,
          description: message.description,
          status: 'pending',
          bonus_type: message.bonus_type || 'admin',
          created_at: message.timestamp || new Date().toISOString(),
          claimed_at: null,
        };
        setBonuses(prev => [newBonus, ...prev]);
        setUnclaimedBonusCount(prev => prev + 1);
        break;
      }
      case 'bonus_claimed': {
        const id=Number(message.bonus_id);if(!Number.isSafeInteger(id)||id<1){void refreshBonuses();void refreshBalance();break}
        const first=acceptBonusReceipt(id,message.timestamp||new Date().toISOString());
        if (first&&message.new_balance !== undefined) {
          ++balanceSequence.current;
          setUser(prev => prev ? { ...prev, balance: message.new_balance } : null);
        }
        // window.location.reload();
        break;
      }
      // ── Deposit / Withdraw / VIP / Cashback / Payment / Live / Ticker ──
      case 'support_typing':
        window.dispatchEvent(new CustomEvent('galone:support-typing',{detail:message}));
        break;
      case 'support_presence_changed':
      case 'support_chat_updated':
        window.dispatchEvent(new Event('galone:support-changed'));
        break;
      case 'recharge_approved':
      case 'recharge_rejected':
        refreshBalance();
        refreshPendingRecharges();
        refreshRechargeHistory();
        refreshPrivateNotifications();
        setWalletTick(x => x + 1);
        break;
      case 'withdraw_approved':
      case 'withdraw_rejected':
        refreshBalance();
        refreshPendingWithdrawals();
        refreshWithdrawHistory();
        refreshPrivateNotifications();
        setWalletTick(x => x + 1);
        break;
      case 'vip_update':
        setUser(prev => prev ? {
          ...prev,
          vip_level: message.data?.level ?? prev.vip_level,
          lifetime_deposit: message.data?.lifetime_deposit ?? prev.lifetime_deposit,
        } : prev);
        setVipTick(x => x + 1);
        refreshPrivateNotifications();
        break;
      case 'cashback_available':
      case 'cashback_claimed':
        if (message.type === 'cashback_claimed') refreshBalance();
        setCashbackTick(x => x + 1);
        refreshPrivateNotifications();
        break;
      case 'payment_status':
        setPaymentStatus(prev => {
          const incoming = message.data ?? message;
          return newApi.preferPaymentStatus(prev,{ ...(prev ?? {}), ...incoming, open: !!(incoming.open ?? prev?.open), mode: incoming.mode ?? prev?.mode, services: incoming.services ?? prev?.services } as PaymentStatus);
        });
        refreshPaymentStatus(); // pulls the localized message + Myanmar time
        break;
      case 'live_display_changed':
        setLiveDisplay((message.data ?? message) as LiveDisplay);
        break;
      case 'live_state':
        setLiveDisplay(prev => prev ? { ...prev, live_ended: !!(message.data?.live_ended ?? message.live_ended) } : prev);
        refreshLiveDisplay();
        break;
      case 'ticker_changed': {
        const d = message.data ?? message;
        setTicker(d && d.active ? (d as TickerInfo) : { active: false });
        break;
      }
      case 'bonuses_list':
        if (Array.isArray(message.bonuses)) {
          setBonuses(message.bonuses);
          if (message.unclaimed_count !== undefined) setUnclaimedBonusCount(message.unclaimed_count);
        }
        break;
      case 'bonus_update':
        if (message.data?.auto_credited) { refreshBalance(); refreshPrivateNotifications(); setWalletTick(x => x + 1); }
        if (message.data && Array.isArray(message.data.bonuses)) {
          setBonuses(message.data.bonuses);
          if (message.data.total_pending !== undefined) {
            setUnclaimedBonusCount(message.data.total_pending);
          }
        }
        break;
    }
  }, []);

  const disconnectWebSocket = useCallback(() => {
    clearReconnectTimers();
    isConnectingRef.current = false;
    detachSocket(wsRef.current);
    wsRef.current = null;
    setIsConnected(false);
    connectionAttemptRef.current = 0;
  }, []);

  const sendWebSocketMessage = useCallback((message: any) => {
    if (wsRef.current?.readyState === WebSocket.OPEN) {
      wsRef.current.send(JSON.stringify(message));
    }
  }, []);

  const connectUser = async (id: string) => {
    const version=resetPrivateRequests();resetBonusSession();disconnectWebSocket();isAuthenticatedRef.current=false;hasConnectedRef.current=false;
    if (!userRef.current) setLoading(true);
    setError(null);
    try {
      const initSequence=balanceSequence.current;
      const initData = await api.getInitData(id);
      if(!currentPrivateSession(version))return;
      applyInitData(initData,initSequence);
      setIsAuthenticated(true);

      isAuthenticatedRef.current = true;
      connectWebSocket(id);
    } catch (err) {
      if(!currentPrivateSession(version))return;
      setError(err instanceof Error ? err.message : t("connect_user_failed"));
    } finally { if(currentPrivateSession(version))setLoading(false); }
  };

  const disconnectUser = (preservePublic=false) => {
    resetPrivateRequests();resetBonusSession();authCheckRef.current=null;sessionIdentityRef.current=null;
    disconnectWebSocket();
    ++balanceSequence.current;
    userRef.current = null;
    isAuthenticatedRef.current = false;
    hasConnectedRef.current = false;
    setUser(null);setRecentBets(null);setDrawingBets(null);
    if(!preservePublic){setCurrentDrawing(null);setDrawingHistory([]);setNotifications([])}
    setPendingWithdrawals([]); setWithdrawHistory([]);
    setPendingRecharges([]); setRechargeHistory([]);
    setPersonalResult(null);
    setPrivateNotifications([]); setUnreadNotificationCount(0);
    setIsAuthenticated(false);
    setBonuses([]); setUnclaimedBonusCount(0);
    setSystemNotifications([]); setSystemNotificationsUnreadCount(0);
    setPendingCommissionWithdrawals([]); setCommissionWithdrawHistory([]);
    setProfile(null);
    setServerEligibility(null);lastValidEligibilityRef.current={canWithdraw:false,minRechargeHistoryMet:true,wageringRequirementMet:false,totalWagered:0,lastRechargeAmount:0,requiredWagering:0,wageringProgress:0};
    setClaimingBonusId(null);setLoading(false);setError(null);
  };

  const refreshDrawing = async (signal?:AbortSignal) => {
    try { const incoming=await api.getCurrentDrawing(signal);setCurrentDrawing(previous=>preferDrawing(previous,incoming)); }
    catch (err) { console.error('Failed to refresh drawing:', err); }
  };
  
  const refreshSettings = async (signal?:AbortSignal) => {
    const epoch = liveEpoch.current, read = ++settingsRead.current;
    try {
      const s = await api.getSettings(signal);
      if (!isMountedRef.current || read !== settingsRead.current) return;
      if (epoch !== liveEpoch.current) { reconcileLiveSnapshot(); return; }
      if (s?.video_status) { try { localStorage.setItem("video_status", s.video_status); } catch {} }
      // keep the known status if the server response doesn't include it
      setSettings(prev => ({ ...prev, ...s, video_status: s?.video_status ?? prev.video_status }));
    }
    catch (err) { console.error("Failed to refresh settings:", err); }
  };

  const refreshDrawingHistory = async (limit = 10) => {
    try { const data=await api.getDrawingHistory(limit);if(!Array.isArray(data.history))throw Error('Invalid drawing history');setDrawingHistory(data.history);return true; }
    catch (err) { console.error('Failed to refresh drawing history:', err);return false; }
  };

  const refreshCurrentDrawingBets = async () => {
    try { setDrawingBets(await api.getCurrentDrawingBets(userRef.current?.user_id)); }
    catch (err) { console.error('Failed to refresh current drawing bets:', err); }
  };

  useEffect(()=>{
    const changed=(event:Event)=>{const state=(event as CustomEvent<AccessState>).detail;if(!state)return;const apply=(previous:User|null)=>previous?{...previous,access_ban:mergeAccess(previous.access_ban,state)}:previous;userRef.current=apply(userRef.current);setUser(apply)};
    window.addEventListener(PLAYER_ACCESS_CHANGED,changed);return()=>window.removeEventListener(PLAYER_ACCESS_CHANGED,changed);
  },[]);

  const refreshBalance = useCallback(async():Promise<boolean> => {
    const id=String(userRef.current?.user_id??'');if(!id)return false;
    const sequence=++balanceSequence.current;
    try{
      const data=await api.getUser(id);
      if(String(userRef.current?.user_id)!==id)return false;
      if(sequence!==balanceSequence.current)return true;
      setUser(previous=>previous&&String(previous.user_id)===id?{...previous,...data,access_ban:mergeAccess(previous.access_ban,data.access_ban),verified_recharge_amount:data.verified_recharge_amount??previous.verified_recharge_amount}:previous);
      return true;
    }catch{return false}
  }, []);

  const refreshBets = async () => {
    if (!userRef.current) return;
    try { setRecentBets(await api.getUserRecentBets(userRef.current.user_id)); }
    catch (err) { console.error('Failed to refresh bets:', err); }
  };

  const refreshPrivateNotifications = async () => {
    if (!userRef.current) return;
    try {
      const data = await api.getPrivateNotifications(userRef.current.user_id);
      setPrivateNotifications(data.notifications);
      setUnreadNotificationCount(data.unread_count);
      return true;
    } catch (err) { console.error('Failed to refresh private notifications:', err); return false; }
  };

  const loadNotification=async(kind:'private'|'system',id:number)=>{
    const {data}=await axios.get(`${API_BASE_URL_PORT}/notifications/item/${kind}/${id}`);
    if(kind==='private')setPrivateNotifications(rows=>[data.notification,...rows.filter(n=>Number(n.id)!==id)]);
    else setSystemNotifications(rows=>[data.notification,...rows.filter(n=>Number(n.id)!==id)]);
  };

  const markPrivateNotificationSeen=async(id:number)=>{
    const row=privateNotifications.find(n=>n.id===id);if(row?.read)return true;
    const receipt=await api.markPrivateNotificationSeen(id);
    setPrivateNotifications(prev=>prev.map(n=>n.id===id?{...n,read:true}:n));
    if(receipt.updated===0)await refreshPrivateNotifications();
    else setUnreadNotificationCount(prev=>Math.max(0,prev-1));
    return true;
  };
  const markAllNotificationsAsRead = async () => {
    try {
      await api.markAllNotificationsAsRead();
      setPrivateNotifications(prev => prev.map(n => ({ ...n, read: true })));
      setUnreadNotificationCount(0);
      if (isConnected) sendWebSocketMessage({ type: 'mark_all_notifications_read' });
    } catch (err) { console.error('Failed to mark all as read:', err); throw err; }
  };

  const createWithdrawRequest = async (data: Omit<WithdrawRequest, 'user_id'>) => {
    if (!userRef.current) throw new Error(t("user_not_connected"));
    const result = await api.createWithdrawRequest({ ...data, user_id: userRef.current.user_id });
    await refreshPendingWithdrawals();
    return result;
  };

  const refreshPendingWithdrawals = async () => {
    if (!userRef.current) return;
    try { setPendingWithdrawals((await api.getPendingWithdrawals(userRef.current.user_id)).pending_withdrawals); return true; }
    catch (err) { console.error('Failed to refresh pending withdrawals:', err); return false; }
  };

  const refreshWithdrawHistory = async (limit = 20) => {
    if (!userRef.current) return;
    try { setWithdrawHistory((await api.getWithdrawHistory(userRef.current.user_id, limit)).history); return true; }
    catch (err) { console.error('Failed to refresh withdraw history:', err); return false; }
  };

  const refreshWithdrawData = async (userId?: string) => {
    const id = userId || userRef.current?.user_id;
    if (!id) return;
    try {
      const [p, h] = await Promise.all([api.getPendingWithdrawals(id), api.getWithdrawHistory(id, 20)]);
      setPendingWithdrawals(p.pending_withdrawals);
      setWithdrawHistory(h.history);
    } catch (err) { console.error('Failed to refresh withdraw data:', err); }
  };

  const createRechargeRequest = async (data: Omit<RechargeRequest, 'user_id'>) => {
    if (!userRef.current) throw new Error(t("user_not_connected"));
    const result = await api.createRechargeRequest({ ...data, user_id: userRef.current.user_id });
    await refreshPendingRecharges();
    return result;
  };

  const refreshPendingRecharges = async () => {
    if (!userRef.current) return;
    try { setPendingRecharges((await api.getPendingRecharges(userRef.current.user_id)).pending_recharges); return true; }
    catch (err) { console.error('Failed to refresh pending recharges:', err); return false; }
  };

  const refreshRechargeHistory = async (limit = 20) => {
    if (!userRef.current) return;
    try { setRechargeHistory((await api.getRechargeHistory(userRef.current.user_id, limit)).history); return true; }
    catch (err) { console.error('Failed to refresh recharge history:', err); return false; }
  };

  const processResultsWithStatus = useCallback((message: any) => {
    setCurrentDrawing(prev => {
      if (!prev || (message.drawing_id && Number(message.drawing_id)!==prev.id)) return prev;
      return {
        ...prev,
        betting_state: {
          ...prev.betting_state,
          results: message.results,
          type: 'results_announced',
          message: t("results_announced_message"),
          icon: '✅',
          can_bet: false
        }
      };
    });

    if (message.user) {
      ++balanceSequence.current;
      setUser(prev => {
        if (!prev) return prev;
        const updated = {
          ...prev,
          balance: message.user.balance,
          total_wagered: message.user.verified_betting_amount ?? prev.total_wagered,
          last_recharge_amount: message.user.last_recharge_amount ?? prev.last_recharge_amount,
          verified_recharge_amount: message.user.verified_recharge_amount ?? prev.verified_recharge_amount,
          commission_balance: message.user.commission_balance ?? prev.commission_balance
        };
        if (userRef.current) {
          userRef.current = { ...userRef.current, ...updated };
        }
        return updated;
      });

      setPersonalResult({
        drawing_id: message.drawing_id,
        user_id: message.user.user_id,
        username: message.user.username,
        balance: message.user.balance,
        total_won: message.user.total_won,
        has_won: message.user.has_won,
        bets: message.user.bets
      });
    }

    refreshBets();
    refreshDrawingHistory();
    refreshDrawing();
  }, [refreshBets, refreshDrawingHistory, refreshDrawing]);

  const refreshResultsWithStatus = useCallback(async () => {
    if (!userRef.current) {
      console.error('No user connected');
      return;
    }
    try {
      if (isConnected && wsRef.current?.readyState === WebSocket.OPEN) {
        sendWebSocketMessage({ 
          type: 'get_results_with_status',
          user_id: userRef.current.user_id 
        });
      } else {
        const data = await api.getResultsWithStatus(userRef.current.user_id);
        processResultsWithStatus(data);
      }
    } catch (err) {
      console.error('Failed to refresh results with status:', err);
      setError(t("cannot_get_results"));
    }
  }, [isConnected, sendWebSocketMessage, processResultsWithStatus]);

  const refreshRechargeData = async (userId?: string) => {
    const id = userId || userRef.current?.user_id;
    if (!id) return;
    try {
      const [p, h] = await Promise.all([api.getPendingRecharges(id), api.getRechargeHistory(id, 20)]);
      setPendingRecharges(p.pending_recharges);
      setRechargeHistory(h.history);
    } catch (err) { console.error('Failed to refresh recharge data:', err); }
  };

  const refreshBonuses = async () => {
    if (!userRef.current) return;
    const version=bonusVersion.current,read=++bonusRead.current;
    try {
      const data = await api.getBonuses(userRef.current.user_id);
      if(version!==bonusVersion.current||read!==bonusRead.current)return true;
      applyBonusSnapshot(data.bonuses,data.unclaimed_count);
      return true;
    } catch (err) { console.error('Failed to refresh bonuses:', err); return false; }
  };

  const claimBonus = async (bonusId: number,protection?:object): Promise<ClaimBonusResponse> => {
    if (!userRef.current) throw new Error(t("user_not_connected"));
    if (bonusFlight.current) throw new Error(t("claiming_bonus_wait"));
    const flight={id:bonusId,version:privateSessionVersion()};bonusFlight.current=flight;bonusVersion.current++;
    setClaimingBonusId(bonusId);
    try {
      const sequence=balanceSequence.current,owner=String(userRef.current.user_id);
      const result = await api.claimBonus(bonusId,protection);
      acceptBonusReceipt(bonusId);
      if(sequence===balanceSequence.current&&String(userRef.current?.user_id)===owner){
        ++balanceSequence.current;
        setUser(prev=>prev&&String(prev.user_id)===owner?{...prev,balance:result.new_balance}:prev);
      }else if(String(userRef.current?.user_id)===owner)void refreshBalance();
      return result;
    } finally {
      if(bonusFlight.current===flight){bonusFlight.current=null;if(currentPrivateSession(flight.version))setClaimingBonusId(null)}
    }
  };

  const refreshSystemNotifications = async () => {
    if (!userRef.current) return;
    try {
      const data = await api.getSystemNotifications(userRef.current.user_id);
      setSystemNotifications(data.notifications);
      setSystemNotificationsUnreadCount(data.unread_count);
      return true;
    } catch (err) { console.error('Failed to refresh system notifications:', err); return false; }
  };

  const markSystemNotificationSeen = async (notifId: number) => {
    try {
      await api.markSystemNotificationSeen(notifId);
      setSystemNotifications(prev =>
        prev.map(n => n.id === notifId ? { ...n, read: true } : n)
      );
      setSystemNotificationsUnreadCount(prev => Math.max(0, prev - 1));
      return true;
    } catch (err) { console.error('Failed to mark system notification seen:', err); return false; }
  };

  const markAllSystemNotificationsSeen = async () => {
    if (!userRef.current || systemNotificationsUnreadCount === 0) return;
    try {
      await api.markAllSystemNotificationsSeen(userRef.current.user_id);
      setSystemNotifications(prev => prev.map(n => ({ ...n, read: true })));
      setSystemNotificationsUnreadCount(0);
      return true;
    } catch (err) { console.error('Failed to mark all system notifications seen:', err); return false; }
  };

  const createCommissionWithdrawRequest = async (data: Omit<CommissionWithdrawRequest, 'user_id'>): Promise<CommissionWithdrawResponse> => {
    if (!userRef.current) throw new Error(t("user_not_connected"));
    const owner=String(userRef.current.user_id);
    const result = await api.createCommissionWithdrawRequest({ ...data, user_id: userRef.current.user_id });
    // An idempotent replay returns the original receipt, including its historical
    // wallet snapshot. Only a current balance read may update the wallet here.
    if(String(userRef.current?.user_id)===owner){
      await Promise.all([refreshBalance(),refreshPendingCommissionWithdrawals()]);
    }
    return result;
  };

  const refreshPendingCommissionWithdrawals = async () => {
    if (!userRef.current) return;
    try {
      const data = await api.getPendingCommissionWithdrawals(userRef.current.user_id);
      setPendingCommissionWithdrawals(data.pending_commission_withdrawals);
    } catch (err) { console.error('Failed to refresh pending commission withdrawals:', err); return false; }
  };

  const refreshCommissionWithdrawHistory = async (limit = 20) => {
    if (!userRef.current) return;
    try {
      const data = await api.getCommissionWithdrawHistory(userRef.current.user_id, limit);
      setCommissionWithdrawHistory(data.history);
    } catch (err) { console.error('Failed to refresh commission withdraw history:', err); return false; }
  };

  const refreshCommissionWithdrawData = async () => {
    if (!userRef.current) return;
    try {
      const [p, h] = await Promise.all([
        api.getPendingCommissionWithdrawals(userRef.current.user_id),
        api.getCommissionWithdrawHistory(userRef.current.user_id, 20),
      ]);
      setPendingCommissionWithdrawals(p.pending_commission_withdrawals);
      setCommissionWithdrawHistory(h.history);
    } catch (err) { console.error('Failed to refresh commission withdraw data:', err); }
  };

  const refreshProfile = async () => {
    if (!userRef.current) return;
    try {
      const data = await api.getFullProfile(userRef.current.user_id);
      setProfile(data);
    } catch (err) { console.error('Failed to refresh profile:', err); }
  };

  const changePassword = async (currentPassword: string, newPassword: string): Promise<void> => {
    if (!userRef.current) throw new Error(t("user_not_connected"));
    await api.changePassword(currentPassword, newPassword);
  };

  const isUserFrozen = useCallback((): { frozen: boolean; reason: string | null } => {
    if (!user) return { frozen: false, reason: null };
    return {
      frozen: user.is_frozen === true||!!user.account_restricted||!!user.access_ban?.active,
      reason: user.access_ban?.active?t("access_ban_title"):user.account_restricted?t("account_review_message"):user.freeze_reason || null
    };
  }, [user]);

  const placeOneNumberBet = async (animal: string, amount: number) => {
    try {
      if (!userRef.current) throw new Error(t("user_not_connected"));
      if(userRef.current.account_restricted)throw new Error(t("account_review_message"));
      if (!currentDrawing?.betting_state?.can_bet) throw new Error(t("betting_not_allowed"));
      const result = await api.placeOneNumberBet(userRef.current.user_id, currentDrawing.id, animal, amount);
      refreshBalance();
      return { success: true, betId: result.bet_id };
    } catch (error: any) {
      console.error('Bet placement error details:', {
        message: error.message,
        response: error.response?.data,
        status: error.response?.status
      });
      console.error('Bet placement error:', error);
      throw new Error(betErrorMessage(error));
    }
  };

  const placeTwoNumberBet = async (animal1: string, animal2: string, amount: number) => {
    try {
      if (!userRef.current) throw new Error(t("user_not_connected"));
      if(userRef.current.account_restricted)throw new Error(t("account_review_message"));
      if (!currentDrawing?.betting_state?.can_bet) throw new Error(t("betting_not_allowed"));
      const result = await api.placeTwoNumberBet(userRef.current.user_id, currentDrawing.id, animal1, animal2, amount);
      refreshBalance();
      return { success: true, betId: result.bet_id };
    } catch (error: any) {
      console.error('Bet placement error details:', {
        message: error.message,
        response: error.response?.data,
        status: error.response?.status
      });
      console.error('Bet placement error:', error);
      throw new Error(betErrorMessage(error));
    }
  };

  const placeThreeNumberBet = async (animal1: string, animal2: string, animal3: string, amount: number) => {
    try {
      if (!userRef.current) throw new Error(t("user_not_connected"));
      if(userRef.current.account_restricted)throw new Error(t("account_review_message"));
      if (!currentDrawing?.betting_state?.can_bet) throw new Error(t("betting_not_allowed"));
      const result = await api.placeThreeNumberBet(userRef.current.user_id, currentDrawing.id, animal1, animal2, animal3, amount);
      refreshBalance();
      return { success: true, betIds: result.bet_ids, totalAmount: result.total_amount };
    } catch (error: any) {
      console.error('Bet placement error details:', {
        message: error.message,
        response: error.response?.data,
        status: error.response?.status
      });
      console.error('Bet placement error:', error);
      throw new Error(betErrorMessage(error));
    }
  };

  const reconcilePendingBet=async()=>{
    if(!pendingBet||String(userRef.current?.user_id)!==pendingBet.body.user_id)return;
    try{return await retryBet(pendingBet)}catch(error){throw new Error(betErrorMessage(error))}finally{void refreshBalance();void refreshBets()}
  };

  const checkBetWin = async (betId: number, betType: 'one' | 'two') => {
    return await api.checkBetResult(betId, betType);
  };

  const setMuted = (muted: boolean) => {
    setGameAudioMuted(muted);
  };

  const clearPersonalResult = () => setPersonalResult(null);
  const clearNotifications = () => setNotifications([]);
  const clearPrivateNotifications = () => { setPrivateNotifications([]); setUnreadNotificationCount(0); };
  
  const refreshUnreadCount = async () => {
    if (!userRef.current) return;
    try { setUnreadNotificationCount((await api.getPrivateNotifications(userRef.current.user_id)).unread_count); }
    catch (err) { console.error('Failed to refresh unread count:', err); }
  };

  const getWinningBets = useCallback((overrideResult?: PersonalResult | null) => {
    const result = overrideResult !== undefined ? overrideResult : personalResult;
    if (!result) return { one: [], two: [] };
    return {
      one: result.bets.one_number.filter(b => b.won),
      two: result.bets.two_number.filter(b => b.won)
    };
  }, [personalResult]);

  const getDrawingBets = useCallback(() => drawingBets, [drawingBets]);

  const getBetsByAnimal = useCallback((animal: string) => {
    if (!drawingBets) return { one: [], two: [] };
    return {
      one: drawingBets.one_bets.filter(b => b.animal === animal),
      two: drawingBets.two_bets.filter(b => b.animal1 === animal || b.animal2 === animal)
    };
  }, [drawingBets]);

  const getTotalAmountForAnimal = useCallback((animal: string) => {
    if (!drawingBets) return 0;
    return drawingBets.one_bets.filter(b => b.animal === animal).reduce((s, b) => s + b.amount, 0)
      + drawingBets.two_bets.filter(b => b.animal1 === animal || b.animal2 === animal).reduce((s, b) => s + b.amount, 0);
  }, [drawingBets]);

  useEffect(() => {
    if (!user?.user_id) return;
    let active = true;
    setNotifications([]);
    const sync = async () => {
      try {
        const response = await axios.post(API_BASE_URL_PORT + '/user/change-language', {language: uiLanguage});
        if (!active) return;
        if (response.data.token) localStorage.setItem('token', response.data.token);
        const data = await api.getInitData(user.user_id);
        if (!active) return;
        setNotifications(data.public_notifications.slice().reverse());
        setPrivateNotifications(data.private_notifications);
        setSystemNotifications(data.system_notifications ?? []);
      } catch { /* Keep the current page usable while disconnected. */ }
    };
    void sync();
    return () => { active = false; };
  }, [uiLanguage, user?.user_id]);

  const refreshPublicActivity = async (signal?:AbortSignal) => {
    const epoch=activityEpoch.current;
    try{const {data}=await axios.get(`${API_BASE_URL_PORT}/activity`,{params:{language:getLanguage()},signal,timeout:12000});if(isMountedRef.current&&epoch===activityEpoch.current&&Array.isArray(data.notifications))setNotifications(data.notifications.slice().reverse())}catch{/* Keep the current activity during an outage. */}
  };
  useEffect(()=>startPublicRecovery({
    needed:()=>isMountedRef.current&&isAuthenticatedRef.current&&(wsRef.current?.readyState!==WebSocket.OPEN||Date.now()-lastMessageAtRef.current>30000),
    read:(signal:AbortSignal)=>Promise.allSettled([refreshDrawing(signal),refreshSettings(signal),refreshLiveDisplay(signal),refreshPublicActivity(signal)])
  }),[]);

  const totalUnreadCount = unreadNotificationCount + systemNotificationsUnreadCount + unclaimedBonusCount;
  const pendingBonuses = bonuses.filter(b => b.status === 'pending');

  useEffect(() => {
    if (user?.user_id) refreshEligibility();
  }, [user?.user_id, walletTick]);

  useEffect(() => {
    isMountedRef.current = true;
    const changed=()=>{disconnectUser(true);if(localStorage.getItem('token'))void checkAuth()};
    const storage=(event:StorageEvent)=>{if(changedPlayerStorage(event))changed()};
    window.addEventListener(PLAYER_SESSION_CHANGED,changed);window.addEventListener('storage',storage);
    return () => {isMountedRef.current=false;resetPrivateRequests();window.removeEventListener(PLAYER_SESSION_CHANGED,changed);window.removeEventListener('storage',storage);if(liveSnapshotTimer.current!==null)clearTimeout(liveSnapshotTimer.current);liveSnapshotTimer.current=null;disconnectWebSocket();};
  }, []);

  // Saved sessions warm public data while auth is verified. Truly anonymous
  // preview owns its own reads; auth pages do not poll unused game state.
  let needsPublicState=isAuthenticated;
  try{needsPublicState ||= Boolean(localStorage.getItem('token'))}catch{/* Storage may be unavailable. */}
  useEffect(()=>{
    if(!needsPublicState)return;
    refreshPublicState();void refreshSettings();
    const poll=window.setInterval(()=>{if(document.visibilityState==='visible')refreshPublicState()},60000);
    return()=>window.clearInterval(poll);
  },[needsPublicState]);

  useEffect(() => {
    if (user && isAuthenticated && !hasConnectedRef.current) {
      hasConnectedRef.current = true;
      connectWebSocket(user.user_id);
    }
  }, [user, isAuthenticated]);

  useEffect(()=>{
    if(!isConnected||!isAuthenticated||!user?.user_id)return;
    return bindPlayerPresence(sendWebSocketMessage);
  },[isConnected,isAuthenticated,user?.user_id,sendWebSocketMessage]);

  // Heartbeat + watchdog: a socket the OS silently killed still says OPEN, so
  // if nothing has arrived for 90s we drop it and reconnect.
  useEffect(() => {
    if (!isConnected) return;
    const interval = window.setInterval(() => {
      if (document.hidden) return;
      sendWebSocketMessage({ type: 'ping' });
      const uid = userRef.current?.user_id;
      if (uid && isAuthenticatedRef.current && Date.now() - lastMessageAtRef.current > 90000) {
        connectionAttemptRef.current = 0;
        connectWebSocket(uid);
      }
    }, 20000);
    return () => clearInterval(interval);
  }, [isConnected, sendWebSocketMessage]);


  // A foreground return refreshes data without replacing a healthy socket or
  // the video. Probe an OPEN socket before deciding that the OS killed it.
  useEffect(() => {
    let probe:ReturnType<typeof setTimeout>|undefined;
    const clearProbe=()=>{clearTimeout(probe);probe=undefined};
    const hide=()=>{if(document.visibilityState==='hidden')clearProbe()};
    document.addEventListener('visibilitychange',hide);
    const stop=bindForegroundResume(()=>{
      clearProbe();
      const uid=userRef.current?.user_id;
      if(!uid||!isAuthenticatedRef.current){
        void refreshDrawing();void refreshSettings();void refreshLiveDisplay();void refreshPublicActivity();return;
      }
      const ws=wsRef.current;
      if(!ws||ws.readyState!==WebSocket.OPEN){connectionAttemptRef.current=0;connectWebSocket(uid)}
      else{
        const before=lastMessageAtRef.current;
        sendWebSocketMessage({type:'ping'});
        probe=setTimeout(()=>{
          if(document.visibilityState!=='visible'||navigator.onLine===false||wsRef.current!==ws||userRef.current?.user_id!==uid||!isAuthenticatedRef.current)return;
          if(lastMessageAtRef.current<=before){connectionAttemptRef.current=0;connectWebSocket(uid)}
        },3500);
      }
      resync();
    });
    return()=>{stop();clearProbe();document.removeEventListener('visibilitychange',hide)};
  }, []);

  return {
    user, isAuthenticated, login, register, logout, checkAuth,
    currentDrawing, drawingBets, drawingHistory,
    refreshDrawing, refreshDrawingHistory, refreshCurrentDrawingBets,
    canBet: currentDrawing?.betting_state?.can_bet ?? false,
    drawingStatus: currentDrawing?.betting_state?.type ?? 'unknown',
    uiLanguage,
    statusMessage: t(({betting_open:'betting_open',betting_closed_no_results:'betting_closed',results_announced:'results_announced',cancelled_refund:'round_cancelled',closed_for_today:'closed_for_today',game_paused:'pause_title'} as Record<string,string>)[currentDrawing?.betting_state?.type ?? ''] ?? 'loading'),
    statusIcon: currentDrawing?.betting_state?.icon ?? '\u2753',
    drawingResults: currentDrawing?.betting_state?.results ?? [],
    placeOneNumberBet, placeTwoNumberBet, placeThreeNumberBet, pendingBet, reconcilePendingBet,
    checkBetWin, refreshBets, clearPersonalResult, personalResult,
    getWinningBets, getDrawingBets, getBetsByAnimal, getTotalAmountForAnimal,
    pendingWithdrawals, withdrawHistory,
    createWithdrawRequest, refreshPendingWithdrawals,
    refreshWithdrawHistory, refreshWithdrawData,
    pendingRecharges, rechargeHistory,
    createRechargeRequest, refreshPendingRecharges,
    refreshRechargeHistory, refreshRechargeData,
    notifications, clearNotifications,
    privateNotifications, unreadNotificationCount,
    loadNotification, refreshPrivateNotifications, markAllNotificationsAsRead, markPrivateNotificationSeen,
    clearPrivateNotifications, refreshUnreadCount,
    systemNotifications, systemNotificationsUnreadCount,
    refreshSystemNotifications, markSystemNotificationSeen,
    markAllSystemNotificationsSeen,
    bonuses, pendingBonuses, unclaimedBonusCount, claimingBonusId,
    claimBonus, refreshBonuses,
    totalUnreadCount, recentBets,
    loading, error, isConnected,
    connectUser, disconnectUser, refreshBalance,
    sendMessage: sendWebSocketMessage,
    pendingCommissionWithdrawals, commissionWithdrawHistory,
    createCommissionWithdrawRequest, refreshPendingCommissionWithdrawals,
    refreshCommissionWithdrawHistory, refreshCommissionWithdrawData,
    getFullProfile: api.getFullProfile,
    profile, refreshProfile,
    changePassword,
    setMuted,
    onlineUsersCount,
    drawWait,
    paymentStatus, liveDisplay, ticker,
    paymentOpen: paymentStatus ? paymentStatus.open !== false : true,
    refreshPaymentStatus, refreshLiveDisplay, refreshTicker,
    vipTick, cashbackTick, walletTick,
    getWithdrawEligibility, refreshEligibility,
    settings,
videoStatus: settings.video_status,   // <-- add
    bettingSystemOpen: settings.betting_status === "open",
    bettingPaused: settings.betting_paused === true,
    refreshSettings, isUserFrozen,
    userFrozen: !!user?.is_frozen||!!user?.account_restricted||!!user?.access_ban?.active,
    userFreezeReason: user?.access_ban?.active?t("access_ban_title"):user?.account_restricted?t("account_review_message"):user?.freeze_reason ?? null,
  };
};

type GameValue = ReturnType<typeof useGameInternal>;
const GameContext = createContext<GameValue | null>(null);

// One shared game instance (one WebSocket, one set of requests) for the whole app.
export const GameProvider = ({ children }: { children: ReactNode }) => {
  const game = useGameInternal();
  return createElement(GameContext.Provider, { value: game }, children);
};

export const useGame = (): GameValue => {
  const ctx = useContext(GameContext);
  if (!ctx) throw new Error('useGame must be used inside <GameProvider>');
  return ctx;
};
