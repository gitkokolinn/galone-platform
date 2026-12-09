import { ownerRange, settledBets } from "./ownerAnalytics.js";
import { dateToDbStr, mmtDateSql } from "../lib/time.js";
export async function ownerCohorts(app, q = {}, now = new Date()) {
  const r = ownerRange(q, now),
    observed = dateToDbStr(now),
    regDay = mmtDateSql("u.created_at"),
    observedDay = mmtDateSql("?");
  const [rows] = await app.mysql.query(
    `SELECT DATE_SUB(${regDay},INTERVAL WEEKDAY(${regDay}) DAY) week,COUNT(*) registered,SUM(dep.first_at IS NOT NULL) first_deposit,SUM(play.first_at IS NOT NULL) first_settled_play,SUM(dep.first_at IS NOT NULL AND play.first_at IS NOT NULL) funded_played,SUM(dep.first_at IS NULL AND play.first_at IS NOT NULL) bonus_only_played,SUM(play.first_at IS NULL) never_played,
 SUM(DATE_ADD(${regDay},INTERVAL 7 DAY)<${observedDay} AND DATE_ADD(${regDay},INTERVAL 7 DAY)>=${mmtDateSql("meta.activity_started_at")}) d7_eligible,
 SUM(DATE_ADD(${regDay},INTERVAL 30 DAY)<${observedDay} AND DATE_ADD(${regDay},INTERVAL 30 DAY)>=${mmtDateSql("meta.activity_started_at")}) d30_eligible,
 SUM(DATE_ADD(${regDay},INTERVAL 7 DAY)<${observedDay} AND DATE_ADD(${regDay},INTERVAL 7 DAY)>=${mmtDateSql("meta.activity_started_at")} AND d7.user_id IS NOT NULL) d7_returned,
 SUM(DATE_ADD(${regDay},INTERVAL 30 DAY)<${observedDay} AND DATE_ADD(${regDay},INTERVAL 30 DAY)>=${mmtDateSql("meta.activity_started_at")} AND d30.user_id IS NOT NULL) d30_returned
 FROM users u CROSS JOIN owner_analytics_meta meta
 LEFT JOIN (SELECT user_id,MIN(updated_at) first_at FROM recharge_requests WHERE status='completed' AND updated_at<? GROUP BY user_id) dep ON dep.user_id=u.user_id
 LEFT JOIN (SELECT user_id,MIN(ended_at) first_at FROM (${settledBets}) b WHERE ended_at<? GROUP BY user_id) play ON play.user_id=u.user_id
 LEFT JOIN owner_activity_daily d7 ON d7.user_id=u.user_id AND d7.day=DATE_ADD(${regDay},INTERVAL 7 DAY) AND d7.first_seen_at<?
 LEFT JOIN owner_activity_daily d30 ON d30.user_id=u.user_id AND d30.day=DATE_ADD(${regDay},INTERVAL 30 DAY) AND d30.first_seen_at<?
 WHERE u.role='user' AND u.created_at>=? AND u.created_at<? GROUP BY week ORDER BY week`,
    [
      observed,
      observed,
      observed,
      observed,
      observed,
      observed,
      observed,
      observed,
      r.from,
      r.until,
    ],
  );
  const numberKeys = [
    "registered",
    "first_deposit",
    "first_settled_play",
    "funded_played",
    "bonus_only_played",
    "never_played",
    "d7_eligible",
    "d30_eligible",
    "d7_returned",
    "d30_returned",
  ];
  const data = rows.map((row) => ({
    ...row,
    ...Object.fromEntries(numberKeys.map((k) => [k, Number(row[k] || 0)])),
    d7_percent: Number(row.d7_eligible)
      ? Math.round(
          (Number(row.d7_returned) / Number(row.d7_eligible)) * 10000,
        ) / 100
      : null,
    d30_percent: Number(row.d30_eligible)
      ? Math.round(
          (Number(row.d30_returned) / Number(row.d30_eligible)) * 10000,
        ) / 100
      : null,
  }));
  return {
    range: r,
    observed_at: now.toISOString(),
    data,
    summary: Object.fromEntries(
      numberKeys.map((k) => [k, data.reduce((n, r) => n + r[k], 0)]),
    ),
    definition:
      "အကောင့်ဖွင့်သည့် မြန်မာရက်မှ 7/30 ရက်မြောက်နေ့တွင် App ပြန်ဝင်သုံးမှု။ ထိုနေ့မပြည့်သေးသူနှင့် မှတ်တမ်းစတင်ချိန်မမီသူကို denominator တွင် မတွက်ပါ။",
  };
}
