import test from 'node:test';
import assert from 'node:assert/strict';
import {clientAddress} from '../../preview/client-address.mjs';
const request=(remote,xff)=>({socket:{remoteAddress:remote},headers:{'x-forwarded-for':xff}});
test('public clients cannot bypass per-client limits with forwarded IP headers',()=>{
 assert.equal(clientAddress(request('198.51.100.2','203.0.113.9'),true),'198.51.100.2');
 assert.equal(clientAddress(request('127.0.0.1','203.0.113.9')),'127.0.0.1');
 assert.equal(clientAddress(request('172.18.0.3','not an IP'),true),'172.18.0.3');
});
test('private Caddy proxy preserves independent client limits and IPv6 clients',()=>{
 assert.equal(clientAddress(request('::ffff:172.18.0.3','203.0.113.9'),true),'203.0.113.9');
 assert.equal(clientAddress(request('172.18.0.3','spoofed, 198.51.100.3'),true),'198.51.100.3');
 assert.equal(clientAddress(request('172.18.0.3','2001:db8::1'),true),'2001:db8::1');
 assert.notEqual(clientAddress(request('172.18.0.3','198.51.100.3'),true),clientAddress(request('172.18.0.3','198.51.100.4'),true));
});
