import {financialReport,financialCsv} from '../../../services/ownerFinancialReport.js';
import {getPagination,paginated} from './_shared.js';
import {ownerDaily,ownerUsers,ownerRange} from '../../../services/ownerAnalytics.js';
import {historyCsvCell} from '../../../services/playerHistory.js';
function params(input={}){const end=input.date||input.end||input.to||new Date(Date.now()+390*60000).toISOString().slice(0,10),start=input.date||input.start||input.from||new Date(Date.parse(end)-13*86400000).toISOString().slice(0,10);return {from:start,to:end}}
async function report(request){
 const q=params({...request.query,...request.body}),app=request.server,[daily,players,financial]=await Promise.all([ownerDaily(app,q),ownerUsers(app,{...q,limit:1}),financialReport(app,q)]),s=players.summary;
 const sum=key=>daily.data.reduce((n,r)=>n+Number(r[key]||0),0);
 return {range:{start:daily.range.start,end:daily.range.end,days:daily.range.days,timezone:daily.range.timezone},recharge:{count:sum('deposited_count'),amount:s.deposited},withdraw:{count:sum('withdrawn_count'),amount:s.withdrawn},net:Number(financial.totals.cash_flow),financial:financial.totals,bets:{count:sum('bet_count'),totalAmount:s.stake,totalPayout:s.payout,profit:s.stake-s.payout,bettors:s.bettors},bonus:{count:sum('bonus_count'),amount:s.bonus},newUsers:s.new_players,daily:daily.data.map(d=>({date:d.day,recharge:d.deposited,withdraw:d.withdrawn,newUsers:d.new_players,bonusPaid:d.bonus,bets:d.bet_count,betAmount:d.stake,betPayout:d.payout}))};
}
export async function getSummary(request){const r=await report(request);return{range:r.range,total_recharge:r.recharge.amount,total_withdraw:r.withdraw.amount,net:r.net,total_bonus_paid:r.bonus.amount,new_users:r.newUsers}}
export async function getDaily(request){const q=params(request.query),d=await ownerDaily(request.server,q),{page,limit,offset}=getPagination(request,14,90),rows=[...d.data].reverse().map(r=>({date:r.day,recharge:r.deposited,withdraw:r.withdrawn,newUsers:r.new_players,bonusPaid:r.bonus}));return{...paginated(rows.slice(offset,offset+limit),rows.length,page,limit),range:d.range}}
export async function exportCsv(request,reply){const d=await financialReport(request.server,params(request.query));return reply.header('Content-Type','text/csv; charset=utf-8').header('Content-Disposition',`attachment; filename="report-${d.range.start}-${d.range.end}.csv"`).send(financialCsv(d))}

export async function getReportByDate(request){const input={...request.query,...request.body};if(!input.date&&!input.start&&!input.from)throw Object.assign(Error('ကြည့်လိုသောရက် သို့မဟုတ် ရက်အပိုင်းအခြားကို ရွေးပေးပါ။'),{statusCode:400});ownerRange(params(input));return report(request)}
