import { createApi } from '@reduxjs/toolkit/query/react'
import { axiosClient } from './axiosClient'

// Payment availability is versioned independently of financial request data.
// Keep an older in-flight read from undoing a newer successful change.
const paymentRevision = value => value !== null && value !== undefined && value !== '' && Number.isSafeInteger(Number(value)) && Number(value) >= 0
const paymentSnapshot = value => paymentRevision(value?.revision) && Number.isFinite(Date.parse(value?.server_time)) && ['deposit', 'withdraw'].every(service => typeof value?.services?.[service]?.open === 'boolean' && ['AUTO', 'MANUAL'].includes(value.services[service].mode))
function newerPaymentSnapshot(current, incoming) {
  if (!paymentSnapshot(current)) return true
  const currentRevision = Number(current.revision), incomingRevision = Number(incoming.revision)
  return incomingRevision > currentRevision || incomingRevision === currentRevision && Date.parse(incoming.server_time) >= Date.parse(current.server_time)
}

// Normalizes axios errors into the { status, data } shape RTK Query expects,
// so every page can keep reading `err.data.detail` — the single error key the
// backend uses across all routes.
const axiosBaseQuery =
  () =>
  async ({ url, method = 'GET', body, params, responseType, timeout }) => {
    try {
      const result = await axiosClient({ url, method, data: body, params, responseType, timeout })
      return { data: result.data }
    } catch (axiosError) {
      const writes=!['GET','HEAD','OPTIONS'].includes(String(method).toUpperCase())
      return {
        error: {
          status: axiosError.response?.status ?? 0,
          data: axiosError.response?.data ?? { detail: axiosError.message },
          submissionUncertain: writes && (!axiosError.response || Number(axiosError.response.status)>=500 || axiosError.submissionUncertain===true),
        },
      }
    }
  }

export const adminApi = createApi({
  reducerPath: 'adminApi',
  baseQuery: axiosBaseQuery(),
  refetchOnFocus:true,
  refetchOnReconnect:true,
  tagTypes: ['ReportByDate','OwnerCampaign',
    'Me', 'Dashboard', 'UserList', 'User',
    'Recharge', 'RechargeHistory',
    'Withdraw', 'WithdrawHistory', 'CommissionWithdraw',
    'Cashback', 'Fraud', 'ReportsSummary', 'ReportsDaily',
    'Admin', 'Settings', 'Drawing', 'DrawingBets',
    'Payment', 'LiveDisplay', 'Ticker',
  ],
  endpoints: (builder) => ({
    // ── auth ──────────────────────────────────────────────
    // login → { success, token, admin: { id, name, email, role } }
    login: builder.mutation({
      query: (body) => ({ url: '/admin/auth/login', method: 'POST', body }),
    }),
    // clears the server cookie only — the Bearer token must also be dropped
    // client-side (authSlice.loggedOut), which Sidebar already does.
    logout: builder.mutation({
      query: () => ({ url: '/admin/auth/logout', method: 'POST' }),
    }),
    // returns the raw JWT payload: { admin: { admin_id, name, email, role, iat, exp } }
    // note admin_id here vs. id on the login response — not interchangeable.
    getMe: builder.query({
      query: () => ({ url: '/admin/auth/me' }),
      transformResponse: (response) => response.admin,
      providesTags: ['Me'],
    }),

    // ── dashboard ─────────────────────────────────────────
    // pending_fraud_count is hardcoded 0 server-side until fraud_alerts exists
    getDashboard: builder.query({
      query: () => ({ url: '/admin/dashboard' }),
      providesTags: ['Dashboard'],
    }),

    // ── users ─────────────────────────────────────────────
    getUsers: builder.query({
      query: ({ page = 1, limit = 10, q = '', filter = 'all' } = {}) => ({
        url: '/admin/users',
        params: {
          page,
          limit,
          q: q || undefined,
          filter: filter === 'all' ? undefined : filter,
        },
      }),
      providesTags: ['UserList'],
    }),
    getUserDetail: builder.query({
      query: (id) => ({ url: `/admin/users/${id}` }),
      providesTags: (result, error, id) => [{ type: 'User', id }],
    }),
    // only username and phone are editable here — balance, agent status and
    // freeze state each have their own dedicated endpoint below.
    updateUser: builder.mutation({
      query: ({ id, username, phone }) => ({
        url: `/admin/users/${id}`, method: 'PATCH', body: { username, phone },
      }),
      invalidatesTags: (result, error, { id }) => [{ type: 'User', id }, 'UserList'],
    }),
    // expect 409 in normal use (FK constraints) — freeze is the real tool.
    deleteUser: builder.mutation({
      query: (id) => ({ url: `/admin/users/${id}`, method: 'DELETE' }),
      invalidatesTags: ['UserList'],
    }),
    freezeUser: builder.mutation({
      query: ({ id, reason = null }) => ({
        url: `/admin/users/${id}/freeze`, method: 'POST', body: { reason },
      }),
      invalidatesTags: (result, error, { id }) => [{ type: 'User', id }, 'UserList'],
    }),
    unfreezeUser: builder.mutation({
      query: (id) => ({ url: `/admin/users/${id}/unfreeze`, method: 'POST' }),
      invalidatesTags: (result, error, id) => [{ type: 'User', id }, 'UserList'],
    }),
    changeAccountReview: builder.mutation({
      query: ({id,...body}) => ({url:`/admin/users/${id}/account-review`,method:'POST',body}),
      invalidatesTags: (result,error,{id}) => [{type:'User',id},'UserList'],
    }),
    // → { success, sockets_closed }
    forceLogoutUser: builder.mutation({
      query: (id) => ({ url: `/admin/users/${id}/force-logout`, method: 'POST' }),
    }),
    // amount may be negative; reason is required and is surfaced to the user
    // in an auto-translated notification. → { success, new_balance }
    adjustUserBalance: builder.mutation({
      query: ({ id, amount, reason, client_request_id }) => ({
        url: `/admin/users/${id}/adjust-balance`, method: 'POST', body: { amount, reason, client_request_id },
      }),
      invalidatesTags: (result, error, { id }) => [
        { type: 'User', id }, 'UserList', 'Dashboard',
      ],
    }),
    // → { success, bonus_id }
    sendUserBonus: builder.mutation({
      query: ({ id, amount, reason, client_request_id }) => ({
        url: `/admin/users/${id}/bonus`, method: 'POST', body: { amount, reason, client_request_id },
      }),
      invalidatesTags: (result, error, { id }) => [{ type: 'User', id }],
    }),
    // → { success, notification_id }. No auto-translation here, unlike
    // adjust-balance — the message is stored verbatim in both language fields.
    sendUserNotification: builder.mutation({
      query: ({ id, title, message }) => ({
        url: `/admin/users/${id}/notification`, method: 'POST', body: { title, message },
      }),
      invalidatesTags: (result, error, { id }) => [{ type: 'User', id }],
    }),

    // ── recharge ──────────────────────────────────────────
    // status defaults to 'pending' server-side; pass 'completed'/'cancelled' explicitly
    // (the deposit/withdraw lifecycle is only pending → completed | cancelled)
    getRecharge: builder.query({
      query: ({ page = 1, limit = 10, status = 'pending' } = {}) => ({
        url: '/admin/recharge', params: { page, limit, status },
      }),
      providesTags: ['Recharge'],
    }),
    approveRecharge: builder.mutation({
      query: (id) => ({ url: `/admin/recharge/${id}/approve`, method: 'POST' }),
      invalidatesTags: ['Recharge', 'RechargeHistory', 'Dashboard', 'UserList'],
    }),
    rejectRecharge: builder.mutation({
      query: ({ id, reason = null }) => ({
        url: `/admin/recharge/${id}/reject`, method: 'POST', body: { reason },
      }),
      invalidatesTags: ['Recharge', 'RechargeHistory', 'Dashboard'],
    }),
    // super_admin only. Resolves an over-limit amount edit that is blocking a
    // deposit from being credited. deny:true discards the edit instead.
    supervisorApproveRecharge: builder.mutation({
      query: ({ id, deny = false }) => ({
        url: `/admin/recharge/${id}/supervisor-approve`, method: 'POST', body: deny ? { deny: true } : {},
      }),
      invalidatesTags: ['Recharge', 'RechargeHistory', 'Dashboard'],
    }),

    // last 50 completed recharges — fixed-size feed, no pagination params.
    // Tolerates either a bare array or a { data: [...] } envelope.
    getSuccessRecharges: builder.query({
      query: () => ({ url: '/admin/successRecharges' }),
      transformResponse: (response) =>
        Array.isArray(response) ? response : response?.data ?? [],
      providesTags: ['RechargeHistory'],
    }),

    // ── withdraw (balance) ────────────────────────────────
    getWithdraw: builder.query({
      query: ({ page = 1, limit = 10, status = 'pending' } = {}) => ({
        url: '/admin/withdraw', params: { page, limit, status },
      }),
      providesTags: ['Withdraw'],
    }),
    // balance is debited at approval, not at request time — a 400 "no longer
    // has sufficient balance" is an expected outcome, not a bug.
    approveWithdraw: builder.mutation({
      query: ({id,transfer_reference}) => ({ url: `/admin/withdraw/${id}/approve`, method: 'POST',body:{transfer_reference} }),
      invalidatesTags: ['Withdraw', 'WithdrawHistory', 'Dashboard', 'UserList'],
    }),
    rejectWithdraw: builder.mutation({
      query: ({ id, reason = null }) => ({
        url: `/admin/withdraw/${id}/reject`, method: 'POST', body: { reason },
      }),
      invalidatesTags: ['Withdraw', 'WithdrawHistory', 'Dashboard'],
    }),

    // last 50 completed withdrawals — fixed-size feed, no pagination params.
    getSuccessWithdraws: builder.query({
      query: () => ({ url: '/admin/successWithdraws' }),
      transformResponse: (response) =>
        Array.isArray(response) ? response : response?.data ?? [],
      providesTags: ['WithdrawHistory'],
    }),

    // ── withdraw (commission) ─────────────────────────────
    // separate table and separate balance field (commisionBalance) —
    // deliberately not sharing cache tags with regular withdrawals.
    getCommissionWithdrawDetail:builder.query({query:id=>({url:`/admin/withdraw/commission/${id}`}),providesTags:['CommissionWithdraw']}),
    getCommissionWithdraw: builder.query({
      query: ({ page = 1, limit = 10, status = 'pending' } = {}) => ({
        url: '/admin/withdraw/commission', params: { page, limit, status },
      }),
      providesTags: ['CommissionWithdraw'],
    }),
    approveCommissionWithdraw: builder.mutation({
      query: ({id,transfer_reference}) => ({ url: `/admin/withdraw/commission/${id}/approve`, method: 'POST',body:{transfer_reference} }),
      invalidatesTags: ['CommissionWithdraw', 'UserList'],
    }),
    rejectCommissionWithdraw: builder.mutation({
      query: ({ id, reason = null }) => ({
        url: `/admin/withdraw/commission/${id}/reject`, method: 'POST', body: { reason },
      }),
      invalidatesTags: ['CommissionWithdraw'],
    }),

    // ── cashback ──────────────────────────────────────────
    // omitting status returns ALL statuses here (unlike recharge/withdraw)
    getCashback: builder.query({
      query: ({ page = 1, limit = 10, status } = {}) => ({
        url: '/admin/cashback', params: { page, limit, status: status || undefined },
      }),
      providesTags: ['Cashback'],
    }),
    // mark-paid was removed server-side (410): cashback is created daily as
    // 'pending' (= unclaimed) and the USER claims it with one click.

    // ── fraud ─────────────────────────────────────────────
    // Needs the fraud_alerts table (see BACKEND_NEEDED.md). Until it exists these
    // 500 rather than return empty — the Fraud page shows a setup notice for that.
    // resolved=false → open alerts, resolved=true → history.
    getFraud: builder.query({
      query: ({ page = 1, limit = 10, resolved = false } = {}) => ({
        url: '/admin/fraud', params: { page, limit, resolved },
      }),
      providesTags: ['Fraud'],
    }),
    resolveFraud: builder.mutation({
      query: (id) => ({ url: `/admin/fraud/${id}/resolve`, method: 'POST' }),
      invalidatesTags: ['Fraud', 'Dashboard'],
    }),
    freezeUserFromFraud: builder.mutation({
      query: ({ id, reason = null }) => ({
        url: `/admin/fraud/${id}/freeze-user`, method: 'POST', body: { reason },
      }),
      invalidatesTags: ['Fraud', 'UserList', 'Dashboard'],
    }),

    // ── drawings ──────────────────────────────────────────
    // Contract is documented in BACKEND_NEEDED.md. List: newest first.
    // → { data: [{ id, status, resultOne, resultTwo, totalBets, totalAmount,
    //              totalPayout, bettorCount, createdAt, endedAt }], total, total_pages }
    getDrawings: builder.query({
      query: ({ page = 1, limit = 12, status } = {}) => ({
        url: '/admin/drawings', params: { page, limit, status: status || undefined },
      }),
      providesTags: [{ type: 'Drawing', id: 'LIST' }],
    }),
    // one drawing: summary + per-animal split. Bets are fetched separately
    // (paginated) so a busy drawing never makes this payload huge.
    getDrawingDetail: builder.query({
      query: (id) => ({ url: `/admin/drawings/${id}` }),
      providesTags: (result, error, id) => [{ type: 'Drawing', id }],
    }),
    // → { data: [{ id, userId, userName, phone, animal, amount, status,
    //              payout, createdAt }], total, total_pages }
    getDrawingBets: builder.query({
      query: ({ id, page = 1, limit = 20, animal, status } = {}) => ({
        url: `/admin/drawings/${id}/bets`,
        params: { page, limit, animal: animal || undefined, status: status || undefined },
      }),
      providesTags: (result, error, { id }) => [{ type: 'DrawingBets', id }],
    }),

    // ── reports ───────────────────────────────────────────
    // start/end are YYYY-MM-DD; omitted → end=today, start=14 days earlier
    getReportsSummary: builder.query({
      query: ({ start, end } = {}) => ({
        url: '/admin/reports/summary', params: { start, end },
      }),
      providesTags: ['ReportsSummary'],
    }),
    // only days with at least one completed recharge or withdraw appear —
    // zero-activity days are absent rather than returned as zero rows.
    getReportsDaily: builder.query({
      query: ({ start, end, page = 1, limit = 14 } = {}) => ({
        url: '/admin/reports/daily', params: { start, end, page, limit },
      }),
      providesTags: ['ReportsDaily'],
    }),
    getReportByDate: builder.query({
      query: ({ date, start, end } = {}) => ({
        url: '/admin/reports/by-date',
        params: { date: date || undefined, start: start || undefined, end: end || undefined },
      }),
      providesTags: ['ReportByDate'],
    }),
    // CSV export is NOT here — it returns a raw file, not JSON.
    // Use downloadReportCsv() from ./axiosClient instead.

    // ── admin accounts ────────────────────────────────────
    getAdmins: builder.query({
      query: ({ page = 1, limit = 10 } = {}) => ({
        url: '/admin/admins', params: { page, limit },
      }),
      providesTags: ['Admin'],
    }),
    // super_admin only → 403 otherwise. → { success, id }
    createAdmin: builder.mutation({
      query: (body) => ({ url: '/admin/admins', method: 'POST', body }),
      invalidatesTags: ['Admin'],
    }),
    // any authenticated admin may PATCH any admin, including role/email
    updateAdmin: builder.mutation({
      query: ({ id, ...body }) => ({ url: `/admin/admins/${id}`, method: 'PATCH', body }),
      invalidatesTags: ['Admin', 'Me'],
    }),
    // super_admin only; also blocked for self-delete and last-super-admin
    deleteAdmin: builder.mutation({
      query: (id) => ({ url: `/admin/admins/${id}`, method: 'DELETE' }),
      invalidatesTags: ['Admin'],
    }),

    // ── payment service hours ─────────────────────────────
    // → { open, mode: 'AUTO' | 'MANUAL', myanmar_time, schedule, message, messages }
    // Auto window is 11:30 → 00:30 MMT; a manual override beats the schedule.
    getPayment: builder.query({
      async queryFn(_arg, _api, _extra, baseQuery) {
        const result = await baseQuery({ url: '/admin/payment', timeout: 12000 })
        if (result.error) return result
        if (!paymentSnapshot(result.data)) return { error: { status: 502, data: { detail: 'ဝန်ဆောင်မှုအခြေအနေကို အတည်မပြုနိုင်သေးပါ။ ပြန်စစ်ပေးပါ။' } } }
        return result
      },
      merge(current, incoming) {
        if (newerPaymentSnapshot(current, incoming)) return incoming
      },
      providesTags: ['Payment'],
    }),
    // Explicit kind prevents a deposit control from changing withdrawal service.
    // service: 'deposit' | 'withdraw'; mode: 'open' | 'closed' | 'auto'
    setPaymentMode: builder.mutation({
      query: ({ service, mode }) => ({ url: '/admin/payment', method: 'POST', body: { service, mode }, timeout: 12000 }),
      async onQueryStarted(_arg, { dispatch, queryFulfilled }) {
        try {
          const { data } = await queryFulfilled
          if (paymentSnapshot(data)) dispatch(adminApi.util.updateQueryData('getPayment', undefined, current => {
            if (newerPaymentSnapshot(current, data)) return data
          }))
        } catch { /* Existing mutation error UI preserves the selected confirmation. */ }
      },
      invalidatesTags: ['Payment'],
    }),

    // ── live area announcement (replaces the YouTube player area) ──
    getLiveDisplay: builder.query({
      query: () => ({ url: '/admin/live-display' }),
      providesTags: ['LiveDisplay'],
    }),
    previewLiveDisplay: builder.mutation({
      query: (body) => ({ url: '/admin/live-display/preview', method: 'POST', body }),
    }),
    // body: { title_my, title_zh, message_my, message_zh, reopening_at?, auto_restore_at? }
    publishLiveDisplay: builder.mutation({
      query: (body) => ({ url: '/admin/live-display/publish', method: 'POST', body }),
      invalidatesTags: ['LiveDisplay'],
    }),
    // also cancels any pending auto-restore
    restoreLiveDisplay: builder.mutation({
      query: () => ({ url: '/admin/live-display/restore', method: 'POST' }),
      invalidatesTags: ['LiveDisplay'],
    }),
    cancelAutoRestore: builder.mutation({
      query: () => ({ url: '/admin/live-display/cancel-auto-restore', method: 'POST' }),
      invalidatesTags: ['LiveDisplay'],
    }),

    // ── scrolling ticker ──────────────────────────────────
    // → list + active + presets. Only one ticker is 'active' at a time.
    getTickers: builder.query({
      query: (params={}) => ({ url: '/admin/ticker',params }),
      providesTags: ['Ticker'],
    }),
    // body: { text_my, text_zh, reopening_at?, start_at?, end_at?, publish_now?, enabled? }
    createTicker: builder.mutation({
      query: (body) => ({ url: '/admin/ticker', method: 'POST', body }),
      invalidatesTags: ['Ticker'],
    }),
    updateTicker: builder.mutation({
      query: ({ id, ...body }) => ({ url: `/admin/ticker/${id}`, method: 'PATCH', body }),
      invalidatesTags: ['Ticker'],
    }),
    deleteTicker: builder.mutation({
      query: (id) => ({ url: `/admin/ticker/${id}`, method: 'DELETE' }),
      invalidatesTags: ['Ticker'],
    }),
    
    tickerAction: builder.mutation({
      query: ({ id, action }) => ({ url: `/admin/ticker/${id}/${action}`, method: 'POST' }),
      invalidatesTags: ['Ticker'],
    }),
    previewTicker: builder.mutation({
      query: (body) => ({ url: '/admin/ticker/preview', method: 'POST', body }),
    }),

    // ── platform settings ─────────────────────────────────
    // 404 if the settings row is missing entirely
    getSettings: builder.query({
      query: () => ({ url: '/admin/settings' }),
      providesTags: ['Settings'],
    }),
    // super_admin only; accepts any subset of the documented fields
    updateSettings: builder.mutation({
      query: (body) => ({ url: '/admin/settings', method: 'PATCH', body }),
      invalidatesTags: ['Settings'],
    }),
  }),
})

export const {
  useLoginMutation,
  useLogoutMutation,
  useGetMeQuery,

  useGetDashboardQuery,

  useGetUsersQuery,
  useGetUserDetailQuery,
  useUpdateUserMutation,
  useDeleteUserMutation,
  useFreezeUserMutation,
  useUnfreezeUserMutation,
  useChangeAccountReviewMutation,
  useForceLogoutUserMutation,
  useAdjustUserBalanceMutation,
  useSendUserBonusMutation,
  useSendUserNotificationMutation,

  useGetRechargeQuery,
  useApproveRechargeMutation,
  useRejectRechargeMutation,
  useSupervisorApproveRechargeMutation,
  useGetSuccessRechargesQuery,

  useGetWithdrawQuery,
  useApproveWithdrawMutation,
  useRejectWithdrawMutation,
  useGetSuccessWithdrawsQuery,
  useGetCommissionWithdrawQuery, useGetCommissionWithdrawDetailQuery,
  useApproveCommissionWithdrawMutation,
  useRejectCommissionWithdrawMutation,

  useGetCashbackQuery,

  useGetPaymentQuery,
  useSetPaymentModeMutation,

  useGetLiveDisplayQuery,
  usePreviewLiveDisplayMutation,
  usePublishLiveDisplayMutation,
  useRestoreLiveDisplayMutation,
  useCancelAutoRestoreMutation,

  useGetTickersQuery,
  useCreateTickerMutation,
  useUpdateTickerMutation,
  useDeleteTickerMutation,
  useTickerActionMutation,
  usePreviewTickerMutation,

  useGetDrawingsQuery,
  useGetDrawingDetailQuery,
  useGetDrawingBetsQuery,

  useGetFraudQuery,
  useResolveFraudMutation,
  useFreezeUserFromFraudMutation,

  useGetReportsSummaryQuery,
  useGetReportsDailyQuery,
  useGetReportByDateQuery,
// haany Way why Not COmmited

  useGetAdminsQuery,
  useCreateAdminMutation,
  useUpdateAdminMutation,
  useDeleteAdminMutation,

  useGetSettingsQuery,
  useUpdateSettingsMutation,
} = adminApi

