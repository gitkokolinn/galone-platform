import {ownerRewards} from '../../../services/ownerRewards.js';
import {ownerOperations,ownerOperationsAttention} from '../../../services/ownerOperations.js';
import {ownerUsers,ownerDaily,ownerUsersCsv,ownerRange} from '../../../services/ownerAnalytics.js';
import {ownerAgents,ownerAgentDetail,ownerAgentsCsv} from '../../../services/ownerAgents.js';
export default async function insights(app){
 const guards=[app.authenticateAdmin,app.requireSuperAdmin];
 app.get('/admin/insights/operations',{preHandler:guards},()=>ownerOperations(app));
 app.addHook('onRequest',async(req,reply)=>{reply.header('Cache-Control','no-store');if(!/^Bearer \S+$/i.test(req.headers.authorization||''))return reply.code(401).send({detail:'စီမံခန့်ခွဲသူအကောင့်မှ ပြန်ဝင်ပေးပါ။'})});
 app.get('/admin/insights/users',{preHandler:guards},req=>ownerUsers(app,req.query,{emptyContext:true}));
 app.get('/admin/insights/users/export',{preHandler:guards},async(req,reply)=>{
  const csv=await ownerUsersCsv(app,req.query);
  await app.mysql.query("INSERT INTO admin_audit_log(admin_id,action,target_type,target_id,detail) VALUES(?,'export_owner_players','report','players',?)",[req.currentAdmin.admin_id,JSON.stringify({filters:req.query})]);
  return reply.header('Content-Type','text/csv; charset=utf-8').header('Content-Disposition','attachment; filename="players.csv"').send(csv);
 });
 app.get('/admin/insights/rewards',{preHandler:guards},req=>ownerRewards(app,req.query));
 app.get('/admin/insights/rewards/export',{preHandler:guards},async(req,reply)=>{const csv=await ownerRewards(app,req.query,true);await app.mysql.query("INSERT INTO admin_audit_log(admin_id,action,target_type,target_id,detail) VALUES(?,'export_rewards','report','rewards',?)",[req.currentAdmin.admin_id,JSON.stringify(req.query)]);return reply.header('Content-Type','text/csv; charset=utf-8').send(csv)});
 app.get('/admin/insights/daily',{preHandler:guards},req=>ownerDaily(app,req.query));
 app.get('/admin/insights/agents',{preHandler:guards},req=>ownerAgents(app,req.query));
 app.get('/admin/insights/agents/export',{preHandler:guards},async(req,reply)=>{
  const csv=await ownerAgentsCsv(app,req.query);await app.mysql.query("INSERT INTO admin_audit_log(admin_id,action,target_type,target_id,detail) VALUES(?,'export_owner_agents','report','agents',?)",[req.currentAdmin.admin_id,JSON.stringify({filters:req.query})]);return reply.header('Content-Type','text/csv; charset=utf-8').header('Content-Disposition','attachment; filename="agents.csv"').send(csv);
 });
 app.get('/admin/insights/agents/:id',{preHandler:guards},req=>ownerAgentDetail(app,req.params.id,req.query));
 app.get('/admin/insights/overview',{preHandler:guards},async req=>{
  const range=ownerRange(req.query),params={from:range.start,to:range.end,as_of:range.as_of,limit:10};
  const[players,daily,winners,losers]=await Promise.all([ownerUsers(app,{...params,limit:1}),ownerDaily(app,params),ownerUsers(app,{...params,win_state:'won',sort:'net_high'}),ownerUsers(app,{...params,win_state:'lost',sort:'net_low'})]);
  const[[attention]]=await app.mysql.query(`SELECT (SELECT COUNT(*) FROM recharge_requests WHERE status='pending') deposits,(SELECT COUNT(*) FROM withdraw_requests WHERE status='pending') withdrawals,(SELECT COUNT(*) FROM commission_withdraw_requests WHERE status='pending') commissions,(SELECT COUNT(*) FROM fraud_alerts WHERE review_status='open') alerts,(SELECT COUNT(*) FROM support_conversations WHERE status='open') chats,(SELECT COUNT(*) FROM owner_campaigns WHERE state='partial') operations`);
  attention.operations=ownerOperationsAttention(app,attention.operations);
  let comparison=null;
  if(req.query.compare==='true'){
   const offset=range.days*86400000,from=new Date(Date.parse(range.start)-offset).toISOString().slice(0,10),to=new Date(Date.parse(range.end)-offset).toISOString().slice(0,10);
   comparison=(await ownerUsers(app,{from,to,as_of:new Date(range.untilDate.getTime()-offset).toISOString(),limit:1})).summary;
  }
  return {range,summary:players.summary,activity_started_at:players.activity_started_at,daily:daily.data,winners:winners.data,losers:losers.data,attention,comparison,online:[...app.wsConnections.values()].filter(s=>s.size>0).length};
 });
}
