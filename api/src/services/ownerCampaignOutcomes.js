import { settledBets } from "./ownerAnalytics.js";
import { financeFail, financeId } from "./ownerFinanceCommon.js";
import { moneyMinor, moneyText } from "../../../shared/ownerFinance.js";
export async function ownerCampaignOutcomes(app, id) {
  id = financeId(id);
  const conn = await app.mysql.getConnection();
  try {
    await conn.beginTransaction();
    const [[campaign]] = await conn.query(
      "SELECT id FROM owner_campaigns WHERE id=?",
      [id],
    );
    if (!campaign) financeFail("ပေးပို့မှု မတွေ့ပါ။", 404);
    const [[activity]] = await conn.query(
      `SELECT COUNT(*) delivered,COALESCE(SUM(r.completed_at<=DATE_SUB(UTC_TIMESTAMP(3),INTERVAL 7 DAY)),0) mature_7,COALESCE(SUM(r.completed_at<=DATE_SUB(UTC_TIMESTAMP(3),INTERVAL 30 DAY)),0) mature_30,COALESCE(SUM(EXISTS(SELECT 1 FROM owner_activity_daily a WHERE a.user_id=r.user_id AND a.first_seen_at>r.completed_at AND a.first_seen_at<DATE_ADD(r.completed_at,INTERVAL 7 DAY))),0) returned_7,COALESCE(SUM(EXISTS(SELECT 1 FROM owner_activity_daily a WHERE a.user_id=r.user_id AND a.first_seen_at>r.completed_at AND a.first_seen_at<DATE_ADD(r.completed_at,INTERVAL 30 DAY))),0) returned_30,COALESCE(SUM(EXISTS(SELECT 1 FROM recharge_requests d WHERE d.user_id=r.user_id AND d.status='completed' AND d.updated_at>=r.completed_at AND d.updated_at<DATE_ADD(r.completed_at,INTERVAL 7 DAY))),0) deposited_7 FROM owner_campaign_recipients r WHERE r.campaign_id=? AND r.state='processed'`,
      [id],
    );
    const [[games]] = await conn.query(
      `SELECT COALESCE(SUM(IF(b.ended_at<DATE_ADD(r.completed_at,INTERVAL 7 DAY),b.amount,0)),0) stake_7,COALESCE(SUM(IF(b.ended_at<DATE_ADD(r.completed_at,INTERVAL 7 DAY),b.commision,0)),0) payout_7,COALESCE(SUM(b.amount),0) stake_30,COALESCE(SUM(b.commision),0) payout_30 FROM owner_campaign_recipients r JOIN (${settledBets}) b ON b.user_id=r.user_id WHERE r.campaign_id=? AND r.state='processed' AND b.ended_at>=r.completed_at AND b.ended_at<DATE_ADD(r.completed_at,INTERVAL 30 DAY) AND b.ended_at<UTC_TIMESTAMP(3)`,
      [id],
    );
    const [[claims]] = await conn.query(
      `SELECT COALESCE(SUM(IF(b.claimed_at<DATE_ADD(r.completed_at,INTERVAL 7 DAY),b.amount,0)),0) claimed_7,COALESCE(SUM(b.amount),0) claimed_30 FROM owner_campaign_recipients r JOIN bonuses b ON b.id=r.bonus_id WHERE r.campaign_id=? AND r.state='processed' AND b.status IN ('claimed','credited') AND b.claimed_at>=r.completed_at AND b.claimed_at<DATE_ADD(r.completed_at,INTERVAL 30 DAY) AND b.claimed_at<UTC_TIMESTAMP(3)`,
      [id],
    );
    await conn.commit();
    return {
      ...activity,
      ...games,
      ...claims,
      game_gross_7: moneyText(
        moneyMinor(games.stake_7) - moneyMinor(games.payout_7),
      ),
      game_gross_30: moneyText(
        moneyMinor(games.stake_30) - moneyMinor(games.payout_30),
      ),
      observed_at: new Date().toISOString(),
      definition:
        "ပေးပို့ပြီးနောက် 7/30 ရက်အတွင်း ဖြစ်ပေါ်သော မှတ်တမ်းများဖြစ်သည်။ အခြားပေးပို့မှုများနှင့် ကာလထပ်နိုင်၍ Campaign စုစုပေါင်းအဖြစ် ထပ်မပေါင်းပါနှင့်။ ပေးပို့မှုကြောင့်သာ ဖြစ်ပေါ်သည်ဟု မသတ်မှတ်ပါ။",
    };
  } catch (e) {
    await conn.rollback();
    throw e;
  } finally {
    conn.release();
  }
}
