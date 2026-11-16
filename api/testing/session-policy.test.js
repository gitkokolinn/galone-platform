import test from 'node:test';
import assert from 'node:assert/strict';
import jwt from 'jsonwebtoken';
import {SESSION_MAX_AGE,SESSION_TOKEN_EXPIRY,upgradeLegacySession} from '../src/services/sessionPolicy.js';

test('sessions last 365 days and expire rather than renewing on every request',()=>{
 const secret='disposable-session-policy-test-secret',now=Math.floor(Date.now()/1000);
 const token=jwt.sign({user_id:'1'},secret,{expiresIn:SESSION_TOKEN_EXPIRY});
 const identity=jwt.decode(token);
 assert.equal(identity.exp-identity.iat,365*86400);
 assert.equal(jwt.verify(token,secret,{clockTimestamp:now+300*86400}).user_id,'1');
 assert.throws(()=>jwt.verify(token,secret,{clockTimestamp:identity.exp+1}),/expired/);
 assert.equal(upgradeLegacySession(identity,secret,now+300*86400),null);
});

test('only still-valid shorter sessions upgrade, preserving original login, identity and CSRF',()=>{
 const secret='disposable-session-policy-test-secret',now=1800000000;
 const old={sub:'7',iss:'galone-testing',aud:'live-staff',version:3,csrf:'unchanged',iat:now-100,exp:now+800};
 const upgraded=upgradeLegacySession(old,secret,now);
 const identity=jwt.verify(upgraded.token,secret,{clockTimestamp:now,audience:'live-staff',issuer:'galone-testing'});
 assert.equal(identity.iat,old.iat);assert.equal(identity.exp,old.iat+SESSION_MAX_AGE);
 assert.equal(identity.sub,'7');assert.equal(identity.version,3);assert.equal(identity.csrf,'unchanged');
 assert.equal(upgraded.maxAge,SESSION_MAX_AGE-100);
 assert.equal(upgradeLegacySession({...old,exp:now-1},secret,now),null);
 assert.equal(upgradeLegacySession({...old,iat:undefined},secret,now),null);
 assert.equal(upgradeLegacySession(identity,secret,now+1000),null);
});
