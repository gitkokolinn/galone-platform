import { readableError, moneyWording } from '../i18n';
import { translate } from '../i18n';
import { TEST_API_BASE } from "../config";
// Thin client for the endpoints added in the Deposit/Withdraw/VIP update.
// The backend is the single source of truth: this file only reads/posts and never computes money.
import axios from "axios";

export const API_BASE = TEST_API_BASE;

export type Lang = "my" | "ch";
export type LocalText = { my?: string; ch?: string; zh?: string; text?: string } | string | null | undefined;

export const currentLang = (): Lang => {
  const saved = localStorage.getItem("language");
  return saved === "ch" || saved === "my" ? saved : "my";
};

// {my, ch|zh} -> text for the user's language. Plain strings pass through.
export const pickText = (v: LocalText, lang: Lang = currentLang()): string => {
  if (!v) return "";
  if (typeof v === "string") return moneyWording(v);
  if (lang === "ch") return moneyWording(v.ch ?? v.zh ?? v.text ?? v.my ?? "");
  return moneyWording(v.my ?? v.text ?? v.ch ?? v.zh ?? "");
};

// Request status is only ever pending | completed | cancelled.
export type RequestStatus = "pending" | "completed" | "cancelled";

// Legacy values from older rows/clients are folded into the three real statuses.
export const normalizeStatus = (s?: string | null): RequestStatus => {
  const v = (s ?? "").toLowerCase();
  if (v === "completed" || v === "approved" || v === "success") return "completed";
  if (v === "cancelled" || v === "canceled" || v === "rejected" || v === "failed") return "cancelled";
  return "pending"; // 'processing' and anything unknown is shown as pending
};

export const STATUS_TEXT: Record<Lang, Record<RequestStatus, string>> = {
  my: { pending: translate("pending", "my"), completed: translate("completed", "my"), cancelled: translate("request_cancelled", "my") },
  ch: { pending: translate("pending", "ch"), completed: translate("completed", "ch"), cancelled: translate("request_cancelled", "ch") },
};

export const statusText = (s?: string | null, lang: Lang = currentLang()) =>
  STATUS_TEXT[lang][normalizeStatus(s)];

export const statusColor = (s?: string | null) => {
  const v = normalizeStatus(s);
  if (v === "completed") return "#4ade80";
  if (v === "cancelled") return "#f87171";
  return "#facc15";
};

// Error body shape used by every new endpoint: { code, detail, message?, messages? }
export const apiErrorText = (err: any, fallback: string, lang: Lang = currentLang()): string => {
  const d = err?.response?.data;
  if (!d) return readableError(err?.message, fallback, lang);
  const fromMessages = d.code && d.messages ? pickText(d.messages[d.code], lang) : "";
  return readableError(fromMessages || pickText(d.status_message, lang) || pickText(d.message, lang) || pickText(d.detail, lang), fallback, lang);
};

export const apiErrorCode = (err: any): string | undefined => err?.response?.data?.code;

const get = async <T = any>(path: string): Promise<T> => (await axios.get(`${API_BASE}${path}`)).data;
const post = async <T = any>(path: string, body?: any): Promise<T> => (await axios.post(`${API_BASE}${path}`, body ?? {})).data;

// ── payment hours (Myanmar Time, server side) ─────────────────────────────
export type PaymentService = "deposit" | "withdraw";
export interface PaymentStatus {
  open: boolean;
  services?: {deposit: PaymentStatus; withdraw: PaymentStatus};
  revision?: number;
  server_time?: string;
  mode?: "AUTO" | "MANUAL";
  reason?: 'manual_closed' | 'outside_service_hours' | null;
  next_open_at?: string | null;
  closes_at?: string | null;
  myanmar_time?: string;
  schedule?: any;
  message?: LocalText;
  messages?: LocalText;
}
export const getPaymentStatus = () => get<PaymentStatus>("/payment/status");
// Legacy servers expose one shared status; new servers publish each service.
export const paymentServiceStatus = (status:PaymentStatus|null,service:PaymentService):PaymentStatus|null =>
  status?.services ? status.services[service] ?? null : status;
// A delayed status read must not undo a newer control change or AUTO boundary.
export function preferPaymentStatus(current:PaymentStatus|null,incoming:PaymentStatus):PaymentStatus {
  if(!current)return incoming;
  if(typeof current.revision==='number'&&typeof incoming.revision==='number'){
    if(incoming.revision<current.revision)return current;
    if(incoming.revision>current.revision)return incoming;
    const before=Date.parse(current.server_time||''),after=Date.parse(incoming.server_time||'');
    if(Number.isFinite(before)&&Number.isFinite(after)&&after<before)return current;
  }
  return incoming;
}

// ── withdraw eligibility ──────────────────────────────────────────────────
export interface WithdrawEligibility {
  canWithdraw: boolean;
  can_withdraw?: boolean;
  reasons?: string[];
  messages?: Record<string, LocalText>;
  message?: LocalText;
  turnover?: { required: number; done: number; remaining: number; met: boolean };
  remainingTurnover?: number;
  hasUnsettledBet?: boolean;
  unsettledBets?: number;
  paymentOpen?: boolean;
  hasPendingWithdraw?: boolean;
  balance?: number;
  withdrawableAmount?: number;
  heldAmount?: number;
}
export const getWithdrawEligibility = (userId: string) => get<WithdrawEligibility>(`/withdraw/eligibility/${userId}`);

// ── VIP ───────────────────────────────────────────────────────────────────
export interface VipBenefits { daily_first_deposit_bonus_pct: number; loss_cashback_pct: number }
export interface VipInfo {
  level: number;
  lifetime_deposit: number;
  benefits: VipBenefits;
  next_level: { level: number; required_deposit: number; remaining: number; benefits: VipBenefits } | null;
  levels: { level: number; min_deposit: number; daily_first_deposit_bonus_pct: number; loss_cashback_pct: number }[];
  daily_bonus?: { received_today: boolean; today_amount: number; message?: LocalText };
  upgrade_history?: { from_level: number; to_level: number; lifetime_deposit: number; created_at: string | null }[];
}
export const getVip = (userId: string) => get<VipInfo>(`/vip/${userId}`);

// ── cashback ──────────────────────────────────────────────────────────────
export interface CashbackItem { id: number; date: string; net_loss: number; amount: number; rate: number; vip_level: number }
export interface CashbackInfo {
  unclaimed: CashbackItem[];
  unclaimed_total: number;
  count: number;
  history: any[];
  current_rate: number;
  expires: boolean;
  message?: LocalText;
}
export const getCashback = (userId: string) => get<CashbackInfo>(`/cashback/${userId}`);
export const claimAllCashback = () => post<any>("/cashback/claim-all");

// ── push prompt ───────────────────────────────────────────────────────────
export interface PushPrompt { should_ask: boolean; subscribed: boolean; texts?: any }
export const claimPushPrompt = () => post<{claimed:boolean}>("/push/prompt/claim", {});
export const getPushPrompt = () => get<PushPrompt>("/push/prompt");
export const answerPushPrompt = (answer?: string) => post<any>("/push/prompt", answer ? { answer } : {});

// ── live area + ticker (public) ───────────────────────────────────────────
export interface LiveDisplay {
  mode: "youtube" | "custom";
  announcement: { title: LocalText; message: LocalText; reopening_at?: string | null; reopening_at_mmt?: string | null } | null;
  auto_restore_at?: string | null;
  video?: string;
  video_status?: string;
  live_ended?: boolean;
  live_ended_text?: LocalText;
}
export const getLiveDisplay = async (signal?:AbortSignal):Promise<LiveDisplay> => (await axios.get(`${API_BASE}/live-display`,{signal,timeout:12000})).data;

export interface TickerInfo { active: boolean; id?: number; text?: LocalText; start_at?: string | null; end_at?: string | null }
export const getTicker = () => get<TickerInfo>("/ticker");

// ── draw-wait snapshot ────────────────────────────────────────────────────
export const getDrawWait = () => get<any>("/draw-wait");

