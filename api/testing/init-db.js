import {ensureAuthSessions} from '../src/services/authSessions.js';
import {ensureWelcomeTurnoverSchema} from '../src/services/turnover.js';
import {ensureWithdrawalWalletSchema} from '../src/services/withdrawalWallet.js';
import {ensureDepositReceiverSchema} from '../src/services/depositReceivers.js';
import './guard.js';
import mysql from 'mysql2/promise';
import bcrypt from 'bcrypt';
import {hashAdminPassword} from '../src/services/adminCredentials.js';
import {youtubeEmbed} from '../src/services/youtube.js';
import {ensureRoundLifecycleSchema} from '../src/services/roundLifecycle.js';
import { readFile } from 'node:fs/promises';
const db = await mysql.createConnection({
  host: process.env.DB_HOST, port: Number(process.env.DB_PORT), user: process.env.DB_USER,
  password: process.env.DB_PASSWORD, database: process.env.DB_NAME, multipleStatements: true,
});
try {
  await db.query(await readFile(new URL('schema.sql', import.meta.url), 'utf8'));
  await ensureRoundLifecycleSchema(db);
  await ensureAuthSessions(db);
  await ensureDepositReceiverSchema(db);
  await ensureWelcomeTurnoverSchema(db);
  await ensureWithdrawalWalletSchema(db);
  // Idempotent demo seeds: never reset existing balances or overwrite passwords.
  if(process.env.SEED_DEMO_DATA!=='false'){
  await db.execute(`INSERT IGNORE INTO users (user_id,username,phone,password,balance,verified_recharge_amount,verified_total_recharge_amount,language)
    VALUES (1,'testuser','09000000001',?,100000,10000,10000,'my'),(2,'otheruser','09000000002',?,100000,10000,10000,'my')`,
    [await bcrypt.hash('TestUser#2026', 10), await bcrypt.hash('OtherUser#2026', 10)]);
  await db.execute(`INSERT IGNORE INTO admin_users (id,name,email,password,role) VALUES (1,'Test Owner','owner@example.test',?,'super_admin')`, [await hashAdminPassword(process.env.TEST_OWNER_PASSWORD || 'TestAdmin#2026')]);
  }
  if(process.env.TEST_OWNER_PASSWORD){
    if(process.env.TEST_OWNER_PASSWORD.length < 16)throw Error('Testing owner password must be at least 16 characters');
    const[managed]=await db.query("SHOW COLUMNS FROM admin_users LIKE 'session_version'");
    if(!managed.length)await db.execute('UPDATE admin_users SET password=? WHERE id=1',[await hashAdminPassword(process.env.TEST_OWNER_PASSWORD)]);
  }
  await db.query(`INSERT IGNORE INTO settings (id,betting_status,video,video_status,payment_override,payment_override_until,payment_override_by) VALUES (1,'open','','pause','none',NULL,NULL)`);
  await db.query("UPDATE settings SET payment_override='none',payment_override_until=NULL,payment_override_by=NULL WHERE payment_override_by='local test setup'");
  await db.query(`INSERT IGNORE INTO drawing (id,status,operation) VALUES (1,'active','none')`);
  await db.query(`INSERT IGNORE INTO live_display (id,mode,title_my,title_zh,message_my,message_zh,published_at) VALUES (1,'custom','တိုက်ရိုက်ထုတ်လွှင့်မှု ခေတ္တရပ်နားထားပါသည်','直播暂时停止','မကြာမီ ပြန်လည်ထုတ်လွှင့်ပါမည်။ ခဏစောင့်ပေးပါ။','即将恢复直播，请稍候。',NOW())`);
  await db.query("UPDATE live_display SET title_my='တိုက်ရိုက်ထုတ်လွှင့်မှု ခေတ္တရပ်နားထားပါသည်',title_zh='直播暂时停止',message_my='မကြာမီ ပြန်လည်ထုတ်လွှင့်ပါမည်။ ခဏစောင့်ပေးပါ။',message_zh='即将恢复直播，请稍候。' WHERE title_my='စမ်းသပ်စနစ်' AND title_zh='测试环境'");
  if(process.env.SEED_DEMO_DATA!=='false')await db.query(`INSERT IGNORE INTO recharge_requests (id,user_id,amount,original_amount,method,acc_name,acc_number,transaction_number,status,updated_at) VALUES (1,1,10000,10000,'kpay','TEST ONLY','09000000001','TEST-SEED-1','completed',NOW()),(2,2,10000,10000,'kpay','TEST ONLY','09000000002','TEST-SEED-2','completed',NOW())`);
  if(process.env.TEST_YOUTUBE_URL){
    const video=youtubeEmbed(process.env.TEST_YOUTUBE_URL);
    await db.query("UPDATE settings SET video=?,video_status='resume' WHERE id=1 AND video=''",[video]);
    await db.query("UPDATE live_display SET mode='youtube' WHERE id=1 AND title_my='စမ်းသပ်စနစ်'");
  }
  console.log('Local testing schema and demo accounts ready. No real funds or external services.');
} finally { await db.end(); }
