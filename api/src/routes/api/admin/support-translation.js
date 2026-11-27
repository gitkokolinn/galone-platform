import {MAX_TRANSLATION_KEY_LENGTH} from '../../../../../shared/supportTranslationKey.js';
export default async function adminSupportTranslationRoutes(app){
 app.addHook('onRequest',async(_req,reply)=>{reply.header('Cache-Control','no-store')});
 const guards=[app.authenticateAdmin,app.requireSuperAdmin];
 app.get('/admin/support-translation',{preHandler:guards},async()=>app.supportTranslationSettings.status());
 const bearer=async(req,reply)=>{if(!/^Bearer\s+\S+$/i.test(req.headers.authorization||''))return reply.code(403).send({code:'translation_settings_forbidden',detail:'ပိုင်ရှင်အကောင့်ဖြင့် ပြန်ဝင်ပေးပါ။'})};
 for(const action of ['connect','disable'])app.post('/admin/support-translation/'+action,{bodyLimit:MAX_TRANSLATION_KEY_LENGTH*3,preHandler:[...guards,bearer]},async(req,reply)=>{
  try{return await app.supportTranslationSettings[action](req.body,Number(req.currentAdmin.admin_id))}
  catch(error){const code=/^translation_[a-z_]+$/.test(error.code||'')?error.code:'translation_storage_unavailable',status=[400,409,429,503].includes(error.statusCode)?error.statusCode:503;return reply.code(status).send({code,detail:'ဘာသာပြန်ချိတ်ဆက်မှုကို မပြောင်းနိုင်သေးပါ။ ပြန်စမ်းပေးပါ။'})}
 });
}
