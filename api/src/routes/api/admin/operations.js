import {createReadStream} from 'node:fs';
import {fileURLToPath} from 'node:url';
import {fingerprintDatabase,archiveRuntime,runtimeRoot,maintenanceState,changeMaintenance,backupStatus,runFixed} from '../../../services/operations.js';
export default async function operations(app){
 const guards=[app.authenticateAdmin,app.requireSuperAdmin];let busy=false;
 async function exclusive(fn){if(busy)throw Object.assign(Error('အခြားပြုပြင်မှု ဆောင်ရွက်နေပါသည်။'),{statusCode:409});busy=true;try{return await fn()}finally{busy=false}}
 app.get('/admin/operations/status',{preHandler:guards},async()=>({maintenance:await maintenanceState(),backups:await backupStatus(runtimeRoot()),runtime:{testing:process.env.GALONE_TESTING==='true',offsite_configured:Boolean(process.env.OFFSITE_S3_BUCKET&&process.env.OFFSITE_BACKUP_KEY)},source:process.env.RAILWAY_SERVICE_ID?'railway':'vps'}));
 app.get('/admin/operations/fingerprint',{preHandler:guards},()=>exclusive(()=>fingerprintDatabase(app.mysql)));
 app.get('/admin/operations/snapshot',{preHandler:guards},async(req,reply)=>exclusive(async()=>{const file=await archiveRuntime(runtimeRoot());reply.header('Content-Type','application/gzip').header('Content-Disposition','attachment; filename="galone-private-runtime.tar.gz"').header('Cache-Control','no-store');return reply.send(createReadStream(file))}));
 app.post('/admin/operations/offsite-backup',{preHandler:guards},()=>exclusive(async()=>{await runFixed(process.execPath,[fileURLToPath(new URL('../../../../../preview/offsite-job.mjs',import.meta.url))]);return(await backupStatus(runtimeRoot())).offsite}));
 app.post('/admin/operations/maintenance',{preHandler:guards,schema:{body:{type:'object',additionalProperties:false,required:['enabled'],properties:{enabled:{type:'boolean'}}}}},async req=>exclusive(async()=>{const value=await changeMaintenance(req.body.enabled,req.currentAdmin.admin_id);app.operationsMaintenance=value.enabled;return value}));
}
