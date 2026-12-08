import {liveRecoveryNoticeEligible} from '../../services/liveRecovery.js';
export default async function liveRecoveryRoutes(app){
 app.get('/live-recovery/:id/status',async(req,reply)=>{
  reply.header('Cache-Control','no-store');
  return{eligible:await liveRecoveryNoticeEligible(app.mysql,req.params.id)};
 });
}
