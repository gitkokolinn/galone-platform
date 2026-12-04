import crypto from 'node:crypto'
import {verifyUserSession} from '../../services/userSessions.js'
import {sessionMatches} from '../../services/authSessions.js'
import {supportOrigin} from '../../services/supportAuth.js'
import {chatRateLimiter,ensureSupportSchema} from '../../services/supportChat.js'
import {ensureAiSupportSchema} from '../../services/ai/schema.js'
import {ensureKnowledgeBase} from '../../services/ai/knowledgeBase.js'
import {aiProviderStatus} from '../../services/ai/providers.js'
import {getOrCreateAiSession,listAiMessages,sendAiMessage,requestHumanHandoff} from '../../services/ai/chat.js'

const GUEST_COOKIE='galone_support_guest'
const sha256=value=>crypto.createHash('sha256').update(value).digest('hex')

async function identity(app,req){
 const bearer=/^Bearer (.+)$/i.exec(req.headers.authorization||'')
 const token=bearer?.[1]||req.cookies?.token||''
 if(token){
  try{
   const decoded=verifyUserSession(token,process.env.JWT_SECRET)
   const[[user]]=await app.mysql.query('SELECT user_id,auth_version,language FROM users WHERE user_id=?',[decoded.user_id])
   if(sessionMatches(decoded,user))return{userId:Number(user.user_id),guestId:null,language:user.language==='ch'?'ch':'my'}
  }catch{}
 }
 const guestToken=req.cookies?.[GUEST_COOKIE]
 if(typeof guestToken==='string'&&/^[a-f0-9]{64}$/.test(guestToken)){
  const[[guest]]=await app.mysql.query('SELECT id,language FROM support_guests WHERE session_hash=? AND expires_at>UTC_TIMESTAMP(3)',[sha256(guestToken)])
  if(guest)return{userId:null,guestId:Number(guest.id),language:guest.language==='ch'?'ch':'my'}
 }
 return null
}

export default async function aiSupportRoutes(app){
 await ensureSupportSchema(app.mysql)
 await ensureAiSupportSchema(app.mysql)
 await ensureKnowledgeBase()
 const provider=aiProviderStatus()
 if(!provider.configured)app.log.warn({provider:provider.provider,model:provider.model},'AI provider is not configured; AI chat will hand off')
 const limit=chatRateLimiter(app)
 app.addHook('onRequest',async(req,reply)=>{
  reply.header('Cache-Control','no-store')
  if(!['GET','HEAD'].includes(req.method))supportOrigin(req)
  const actor=await identity(app,req)
  if(!actor)return reply.code(401).send({code:'ai_auth_required',detail:'AI အကောင့်ဝင်ခွင့် မရှိပါ။'})
  req.aiActor=actor
 })
 const key=req=>req.aiActor.userId!=null?'user:'+req.aiActor.userId:'guest:'+req.aiActor.guestId
 const sessionFor=async req=>{
  try{return await getOrCreateAiSession(app,req.aiActor)}
  catch(error){req.log.error({err:error,code:error.code,errno:error.errno,sqlState:error.sqlState},'AI session failed');throw error}
 }
 app.get('/session',async req=>{
  const session=await sessionFor(req)
  const messages=await listAiMessages(app,session.id)
  return{session,messages}
 })
 app.get('/messages',async req=>{
  const session=await sessionFor(req)
  const messages=await listAiMessages(app,session.id,{after:req.query?.after})
  return{session,messages}
 })
 app.post('/messages',{bodyLimit:4096},async req=>{
  limit('ai-message:'+key(req),20)
  const session=await sessionFor(req)
  return sendAiMessage(app,{session,text:req.body?.text})
 })
 app.post('/handoff',{bodyLimit:1024},async req=>{
  limit('ai-handoff:'+key(req),6)
  const session=await sessionFor(req)
  return requestHumanHandoff(app,{session})
 })
}
