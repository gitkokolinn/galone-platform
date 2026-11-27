import {campaignPreview,campaignList,campaignDetail,campaignAction} from '../../../services/ownerCampaigns.js';
import {translateChatBody,supportTranslationResponse} from '../../../services/supportTranslation.js';
export default async function ownerCampaignRoutes(app){
 const guards=[app.authenticateAdmin,app.requireSuperAdmin];
 app.addHook('onRequest',async(req,reply)=>{reply.header('Cache-Control','no-store');if(!/^Bearer \S+$/i.test(req.headers.authorization||''))return reply.code(401).send({detail:'စီမံခန့်ခွဲသူအကောင့်မှ ပြန်ဝင်ပေးပါ။'})});
 app.get('/admin/campaigns',{preHandler:guards},req=>campaignList(app,req.query));
 app.get('/admin/campaigns/by-key/:key',{preHandler:guards},async req=>{
  const[[row]]=await app.mysql.query('SELECT id FROM owner_campaigns WHERE creator_id=? AND client_request_id=?',[req.currentAdmin.admin_id,req.params.key]);
  return row?{found:true,...await campaignDetail(app,row.id)}:{found:false};
 });
 app.post('/admin/campaigns/preview',{preHandler:guards},req=>campaignPreview(app,req.currentAdmin.admin_id,req.body||{}));
 app.post('/admin/campaigns/translate',{preHandler:guards},async(req,reply)=>{
  const text=req.body?.text;if(typeof text!=='string'||!text.trim()||text.length>2200)return reply.code(400).send({detail:'ဘာသာပြန်မည့်စာသားကို စာလုံး 2,200 အတွင်း ဖြည့်ပေးပါ။'});
  return supportTranslationResponse(reply,async()=>({text:await translateChatBody(text,req.body.target,{config:app.supportTranslationConfig?.()})}));
 });
 app.get('/admin/campaigns/:id',{preHandler:guards},req=>campaignDetail(app,req.params.id,req.query));
 app.post('/admin/campaigns/:id/:action',{preHandler:guards},req=>campaignAction(app,req.currentAdmin.admin_id,req.params.id,req.params.action,req.body||{}));
}
