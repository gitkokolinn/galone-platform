import test from 'node:test';
import assert from 'node:assert/strict';
import jwt from 'jsonwebtoken';
import {SESSION_MAX_AGE,SESSION_SIGN_OPTIONS,sessionExpiresAt,upgradeLegacySession} from '../src/services/sessionPolicy.js';
import {verifyUserSession,upgradeUserSession} from '../src/services/userSessions.js';
import {sessionMatches} from '../src/services/authSessions.js';

test('login sessions remain valid indefinitely until explicitly revoked',()=>{
 const secret='disposable-session-policy-test-secret',now=Math.floor(Date.now()/1000);
 const token=jwt.sign({user_id:'1'},secret,{...SESSION_SIGN_OPTIONS});
 const identity=jwt.decode(token);
 assert.equal(identity.exp,undefined);assert.equal(sessionExpiresAt(identity),Infinity);
 assert.equal(jwt.verify(token,secret,{clockTimestamp:now+100*365*86400}).user_id,'1');
 assert.equal(upgradeLegacySession(identity,secret,now+100*365*86400),null);
});

test('old player tokens survive their former deadline while signature, not-before and revocation remain enforced',()=>{
 const secret='disposable-player-session-secret',now=Math.floor(Date.now()/1000);
 const old=jwt.sign({user_id:'7',auth_version:4,iat:now-86400,exp:now-100},secret,{algorithm:'HS256'});
 const verified=verifyUserSession(old,secret);
 assert(sessionMatches(verified,{auth_version:4}));assert(!sessionMatches(verified,{auth_version:5}));
 const upgraded=upgradeUserSession(verified,secret);assert(upgraded);assert.equal(upgraded.identity.iat,now-86400);assert.equal(upgraded.identity.exp,undefined);
 assert.equal(jwt.verify(upgraded.token,secret,{clockTimestamp:now+100*365*86400}).user_id,'7');
 assert.equal(upgradeUserSession(upgraded.identity,secret),null);
 assert.throws(()=>verifyUserSession(old,secret+'wrong'));
 assert.throws(()=>verifyUserSession(old.slice(0,-5)+'other',secret));
 assert.throws(()=>verifyUserSession(jwt.sign({user_id:'7',nbf:now+600},secret),secret));
 assert.throws(()=>verifyUserSession(jwt.sign({user_id:'7'},secret,{algorithm:'HS384'}),secret));
 assert.throws(()=>verifyUserSession(jwt.sign({user_id:'invalid'},secret),secret));
});

test('only still-valid expiring sessions upgrade, preserving original login, identity and CSRF',()=>{
 const secret='disposable-session-policy-test-secret',now=1800000000;
 const old={sub:'7',iss:'galone-testing',aud:'live-staff',version:3,csrf:'unchanged',iat:now-100,exp:now+800};
 const upgraded=upgradeLegacySession(old,secret,now);
 const identity=jwt.verify(upgraded.token,secret,{clockTimestamp:now,audience:'live-staff',issuer:'galone-testing'});
 assert.equal(identity.iat,old.iat);assert.equal(identity.exp,undefined);
 assert.equal(identity.sub,'7');assert.equal(identity.version,3);assert.equal(identity.csrf,'unchanged');
 assert.equal(upgraded.maxAge,SESSION_MAX_AGE);
 assert.equal(upgradeLegacySession({...old,exp:now-1},secret,now),null);
 assert.equal(upgradeLegacySession({...old,iat:undefined},secret,now),null);
 assert.equal(upgradeLegacySession(identity,secret,now+1000),null);
});
