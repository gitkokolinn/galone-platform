import bcrypt from 'bcrypt';
import {createHash} from 'node:crypto';

// Prehash new passwords so bcrypt's 72-byte limit does not silently discard
// the end of a long or multilingual password. Existing hashes still work.
const PREFIX='galone-bcrypt-sha256-v1:';
const digest=value=>createHash('sha256').update('galone:user-password:v1\0').update(value,'utf8').digest('base64');
export const validUserPassword=value=>typeof value==='string'&&Array.from(value).length>=6;
export const normalizeUsername=value=>typeof value==='string'?value.trim().normalize('NFC'):'';
export const validUsername=value=>typeof value==='string'&&Array.from(value).length>=1&&Array.from(value).length<=100&&!/[<>\p{Cc}\p{Cs}\p{Zl}\p{Zp}\u202a-\u202e\u2066-\u2069\u200b\ufeff]/u.test(value)&&/[\p{L}\p{N}\p{P}\p{S}]/u.test(value);
export const hashUserPassword=async value=>PREFIX+await bcrypt.hash(digest(value),10);
export const verifyUserPassword=(value,hash)=>typeof hash==='string'&&hash.startsWith(PREFIX)?bcrypt.compare(digest(value),hash.slice(PREFIX.length)):bcrypt.compare(value,hash);
