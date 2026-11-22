import {usernameIssue} from './accountIdentity.js';
export {normalizeUsername} from './accountIdentity.js';
import bcrypt from 'bcrypt';
import {createHash} from 'node:crypto';

// Prehash new passwords so bcrypt's 72-byte limit does not silently discard
// the end of a long or multilingual password. Existing hashes still work.
const PREFIX='galone-bcrypt-sha256-v1:';
const digest=value=>createHash('sha256').update('galone:user-password:v1\0').update(value,'utf8').digest('base64');
export const validUserPassword=value=>typeof value==='string'&&Array.from(value).length>=6;
export const validUsername=value=>typeof value==='string'&&usernameIssue(value)===null;
export const hashUserPassword=async value=>PREFIX+await bcrypt.hash(digest(value),10);
export const verifyUserPassword=(value,hash)=>typeof hash==='string'&&hash.startsWith(PREFIX)?bcrypt.compare(digest(value),hash.slice(PREFIX.length)):bcrypt.compare(value,hash);
