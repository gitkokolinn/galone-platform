import {depositReceiverAdminView,saveDepositAccount,saveReceiverSchedule} from '../../../services/depositReceivers.js';
export default async function(app) {
 const preHandler=[app.authenticateAdmin,app.requireSuperAdmin];
 const id=req=>{const value=Number(req.params.id);if(!Number.isSafeInteger(value)||value<1)throw Object.assign(new Error('အမှတ် မှားနေပါသည်။'),{statusCode:400});return value};
 app.get('/admin/deposit-receivers',{preHandler},()=>depositReceiverAdminView(app.mysql));
 app.post('/admin/deposit-receivers/accounts',{preHandler},req=>saveDepositAccount(app,req.currentAdmin.admin_id,null,req.body));
 app.patch('/admin/deposit-receivers/accounts/:id',{preHandler},req=>saveDepositAccount(app,req.currentAdmin.admin_id,id(req),req.body));
 app.post('/admin/deposit-receivers/schedules',{preHandler},req=>saveReceiverSchedule(app,req.currentAdmin.admin_id,null,req.body));
 app.patch('/admin/deposit-receivers/schedules/:id',{preHandler},req=>saveReceiverSchedule(app,req.currentAdmin.admin_id,id(req),req.body));
}
