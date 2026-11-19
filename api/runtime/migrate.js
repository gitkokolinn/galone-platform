import {readFile} from 'node:fs/promises';
import {backfillAgentCodes} from '../src/services/agentCodes.js';
import './boot.js';import mysql from 'mysql2/promise';
if(process.env.GALONE_APP_MODE!=='production')throw Error('Production migration requires approved runtime settings');
const db=await mysql.createConnection({host:process.env.DB_HOST,port:Number(process.env.DB_PORT||3306),user:process.env.DB_USER,password:process.env.DB_PASSWORD,database:process.env.DB_NAME});
try{
 for(const table of ['users','admin_users','staff_accounts','settings','drawing','recharge_requests','withdraw_requests','requestone','requesttwo','deposit_receiver_accounts'])await db.query('SELECT 1 FROM `'+table+'` LIMIT 1');
 const[[owner]]=await db.query("SELECT COUNT(*) n FROM admin_users WHERE role='super_admin' AND is_active=1");if(!Number(owner.n))throw Error('Production requires an existing active owner account');
 for(const file of ['20261118-agent-codes.sql','20261119-agent-milestones.sql'])for(const statement of (await readFile(new URL('../migrations/'+file,import.meta.url),'utf8')).split(';').map(s=>s.trim()).filter(Boolean))await db.query(statement);
 console.log('Agent codes assigned:',await backfillAgentCodes(db));
 console.log('Existing production schema verified; accounts and balances preserved.');
}finally{await db.end()}
