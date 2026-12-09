import { ownerRange } from "./ownerAnalytics.js";
import { financialBets, commissionSql } from "./ownerFinancialReport.js";
import { profitStatement } from "../../../shared/ownerFinance.js";
export async function ownerAgentContribution(app, q = {}) {
  const r = ownerRange(q);
  const [rows] = await app.mysql.query(
    `SELECT c.inviter_id agent_id,a.username,COUNT(DISTINCT c.user_id) direct_players,COALESCE(SUM(g.stake),0) stake,COALESCE(SUM(g.payout),0) payout,COALESCE(SUM(g.commission),0) commission,COALESCE(SUM(bn.bonus),0) bonus,COALESCE(SUM(cb.cashback),0) cashback,SUM(g.user_id IS NOT NULL) played,SUM(dep.first_at>=? AND dep.first_at<?) first_deposit,SUM(visits.days>=2) returned
 FROM users c JOIN users a ON a.user_id=c.inviter_id
 LEFT JOIN (SELECT user_id,SUM(amount) stake,SUM(commision) payout,SUM(${commissionSql}) commission FROM (${financialBets}) settled WHERE ended_at>=? AND ended_at<? GROUP BY user_id) g ON g.user_id=c.user_id
 LEFT JOIN (SELECT user_id,SUM(amount) bonus FROM bonuses WHERE status IN ('claimed','credited') AND claimed_at>=? AND claimed_at<? GROUP BY user_id) bn ON bn.user_id=c.user_id
 LEFT JOIN (SELECT user_id,SUM(cashback_amount) cashback FROM daily_cashback WHERE status='credited' AND claimed_at>=? AND claimed_at<? GROUP BY user_id) cb ON cb.user_id=c.user_id
 LEFT JOIN (SELECT user_id,MIN(updated_at) first_at FROM recharge_requests WHERE status='completed' AND updated_at<? GROUP BY user_id) dep ON dep.user_id=c.user_id
 LEFT JOIN (SELECT user_id,COUNT(*) days FROM owner_activity_daily WHERE day>=? AND day<=? AND first_seen_at<? GROUP BY user_id) visits ON visits.user_id=c.user_id
 WHERE c.role='user' GROUP BY c.inviter_id,a.username ORDER BY stake DESC,c.inviter_id LIMIT 1001`,
    [
      r.from,
      r.until,
      r.from,
      r.until,
      r.from,
      r.until,
      r.from,
      r.until,
      r.until,
      r.start,
      r.end,
      r.until,
    ],
  );
  if (rows.length > 1000)
    throw Object.assign(
      Error("အေးဂျင့် 1,000 ကျော်နေပါသည်။ ပိုမိုတိုသောကာလကို ရွေးပေးပါ။"),
      { statusCode: 400 },
    );
  return {
    range: r,
    data: rows.map((row) => ({ ...row, ...profitStatement(row) })),
    basis:
      "လက်ရှိ တိုက်ရိုက်မိတ်ဆက်သူအလိုက် ကစားသူတစ်ဦးကို တစ်ကြိမ်သာ တွက်သည်။ ဆုကြေးနှင့် ပွဲမိတ်ဆက်ခကို နုတ်ထားပြီး လုပ်ငန်းစရိတ် မခွဲဝေရသေးပါ။ တစ်ဆင့်ခံအဖွဲ့ကို ထပ်ပေါင်းမတွက်ပါ။",
  };
}
