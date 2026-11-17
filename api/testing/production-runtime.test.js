import test from 'node:test';import assert from 'node:assert/strict';import {createECDH,randomBytes} from 'node:crypto';
import {assertSupportedRuntime,assertProductionConfig,runtimeInfo} from '../src/services/runtime.js';
import {validateSubscription} from '../src/services/pushSubscriptions.js';
test('production mode requires explicit approval and complete private configuration; testing stays isolated',()=>{
 assert.equal(assertSupportedRuntime({GALONE_TESTING:'true'}),'testing');assert.throws(()=>assertSupportedRuntime({GALONE_TESTING:'false'}));assert.throws(()=>assertSupportedRuntime({GALONE_TESTING:'true',GALONE_APP_MODE:'production'}));
 const env={GALONE_TESTING:'false',GALONE_APP_MODE:'production',SITE_ORIGIN:'https://galonegalonebet.com',DB_HOST:'127.0.0.1',DB_NAME:'legacy_database',DB_USER:'app',LIVE_STAFF_SECURE_COOKIE:'true',SEED_DEMO_DATA:'false'};
 for(const k of ['JWT_SECRET','ADMIN_JWT_SECRET','ADMIN_TOKEN','STAFF_API_KEY','DB_PASSWORD','VAPID_PUBLIC_KEY','VAPID_PRIVATE_KEY','BOT_TOKEN','OFFSITE_S3_BUCKET','OFFSITE_BACKUP_KEY'])env[k]=randomBytes(32).toString('hex');
 assert.equal(assertProductionConfig(env),true);assert.deepEqual(runtimeInfo(env),{environment:'production',real_money:true});assert.throws(()=>assertProductionConfig({...env,SEED_DEMO_DATA:'true'}));assert.throws(()=>assertProductionConfig({...env,LIVE_STAFF_SECURE_COOKIE:'false'}));assert.throws(()=>assertProductionConfig({...env,JWT_SECRET:'short'}));
});
test('push registrations accept valid provider keys and reject private-address SSRF and malformed credentials',()=>{
 const ec=createECDH('prime256v1');ec.generateKeys();const body={endpoint:'https://fcm.googleapis.com/fcm/send/owned-subscription',subscription_keys:{p256dh:ec.getPublicKey().toString('base64url'),auth:randomBytes(16).toString('base64url')}};
 assert.equal(validateSubscription(body).endpoint,body.endpoint);
 for(const endpoint of ['http://fcm.googleapis.com/token','https://127.0.0.1/admin','https://fcm.googleapis.com.attacker.test/token','https://user@fcm.googleapis.com/token','https://fcm.googleapis.com:8443/token'])assert.throws(()=>validateSubscription({...body,endpoint}));
 assert.throws(()=>validateSubscription({...body,subscription_keys:{auth:'invalid',p256dh:'invalid'}}));
});
