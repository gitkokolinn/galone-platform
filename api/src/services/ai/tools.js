import {publicPaymentState} from '../../plugins/payment-service.js'
import {getActiveTicker,tickerRender,livePayload} from '../announcements.js'
import {maintenanceState} from '../operations.js'

const money=value=>Number(value||0)
const safe=async run=>{try{return await run()}catch{return{available:false}}}

export async function paymentAvailability(app){
 return safe(async()=>{
  const [deposit,withdraw]=await Promise.all([app.paymentState(undefined,'deposit'),app.paymentState(undefined,'withdraw')])
  return{available:true,deposit:publicPaymentState(deposit),withdraw:publicPaymentState(withdraw),schedule:{open:'11:30',close:'00:30',timezone:'Asia/Yangon (UTC+06:30)'}}
 })
}
export async function systemStatus(app){
 return safe(async()=>{
  const payment=await paymentAvailability(app)
  if(!payment.available)return{available:false}
  let maintenance=app.operationsMaintenance===true
  try{maintenance=(await maintenanceState()).enabled===true}catch{}
  return{available:true,maintenance,payment,game_hours:{open:'12:00',close:'00:00',timezone:'Asia/Yangon (UTC+06:30)',note:'Usual game hours; staff can pause or restart rounds.'}}
 })
}
export async function publicAnnouncements(app,{language='my'}={}){
 return safe(async()=>{
  const [ticker,live]=await Promise.all([getActiveTicker(app),livePayload(app)])
  const items=[]
  if(ticker){const rendered=tickerRender(ticker);if(rendered.active)items.push({kind:'ticker',text:rendered.text[language==='ch'?'zh':'my']||rendered.text.my||rendered.text.zh,start_at:rendered.start_at,end_at:rendered.end_at})}
  if(live?.announcement){const key=language==='ch'?'zh':'my';items.push({kind:'live',title:live.announcement.title?.[key]||live.announcement.title?.my||'',message:live.announcement.message?.[key]||live.announcement.message?.my||'',reopening_at_mmt:live.announcement.reopening_at_mmt||null})}
  return{available:true,items}
 })
}
export async function drawingResults(app,{limit=5}={}){
 return safe(async()=>{
  const count=Math.max(1,Math.min(10,Number(limit)||5))
  const[rows]=await app.mysql.query('SELECT id,resultOne,resultTwo,resultThree,status,cancel_reason,created_at,ended_at FROM drawing WHERE resultOne<>\'none\' ORDER BY id DESC LIMIT ?',[count])
  return{available:true,items:rows.map(row=>({drawing_id:Number(row.id),results:[row.resultOne,row.resultTwo,row.resultThree],status:row.status,cancel_reason:row.cancel_reason||null,created_at:row.created_at?new Date(row.created_at).toISOString():null,ended_at:row.ended_at?new Date(row.ended_at).toISOString():null}))}
 })
}
export async function ownBalances(app,{userId}={}){
 if(!userId)return{available:false,reason:'login_required'}
 try{
  const[[user]]=await app.mysql.query('SELECT balance,commisionBalance,withdraw_hold FROM users WHERE user_id=?',[userId])
  if(!user)return{available:false,reason:'not_found'}
  return{available:true,balance:money(user.balance),commission_balance:money(user.commisionBalance),withdraw_hold:money(user.withdraw_hold),currency:'Ks'}
 }catch{return{available:false,reason:'unavailable'}}
}
