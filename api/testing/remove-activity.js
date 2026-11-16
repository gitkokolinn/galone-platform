// One-way feature rollback: remove only the retired activity-recording triggers.
// Existing account, wallet, bet, audit and chat data are not modified.
import 'dotenv/config';
import mysql from 'mysql2/promise';
if(process.env.GALONE_TESTING!=='true'||process.env.DB_NAME!=='galone_test'||!['127.0.0.1','localhost'].includes(process.env.DB_HOST))throw Error('Requires the local testing database.');
const password=process.env.MYSQL_ROOT_PASSWORD||process.env.DB_ROOT_PASSWORD;
if(!password)throw Error('Private startup database credential is required.');
const db=await mysql.createConnection({host:process.env.DB_HOST,port:process.env.DB_PORT||3306,user:'root',password,database:'galone_test'});
try{
 const[rows]=await db.query("SELECT TRIGGER_NAME FROM information_schema.TRIGGERS WHERE TRIGGER_SCHEMA=DATABASE() AND TRIGGER_NAME LIKE 'galone_activity_v1_%'");
 for(const row of rows){if(!/^galone_activity_v1_[a-z_]+$/.test(row.TRIGGER_NAME))throw Error('Unexpected trigger name');await db.query('DROP TRIGGER IF EXISTS `'+row.TRIGGER_NAME+'`')}
 console.log('Retired activity recording disabled; existing business data preserved.');
}finally{await db.end()}
