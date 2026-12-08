import test from 'node:test';
import assert from 'node:assert/strict';
import {staffPushHint} from '../admin/support-staff/pushRegistration.js';
test('unsupported guidance distinguishes ordinary browsers from iPhone and iPad installation',()=>{
 assert(!staffPushHint(false,{userAgent:'Chrome Android',secure:true}).includes('iPhone'));
 assert(staffPushHint(false,{userAgent:'iPhone Safari',secure:true,standalone:false}).includes('Home Screen'));
 assert(staffPushHint(false,{platform:'MacIntel',touchPoints:5,secure:true,standalone:false}).includes('Home Screen'));
 const installed=staffPushHint(false,{userAgent:'iPhone Safari',secure:true,standalone:true});assert(installed.includes('Update'));assert(!installed.includes('Chrome'));
});
test('permission and secure-context guidance explain the actual next step',()=>{
 assert(staffPushHint(true,{permission:'denied',secure:true}).includes('Allow'));
 assert(staffPushHint(false,{secure:false}).includes('HTTPS'));
 assert(staffPushHint(true,{permission:'granted',secure:true}).includes('စာအသစ်'));
});
