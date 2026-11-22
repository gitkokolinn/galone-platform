export const MAX_USERNAME_LENGTH:12;
export function normalizeUsername(value:unknown):string;
export function usernameLength(value:string):number;
export function usernameIssue(value:unknown):'empty'|'max'|'invalid'|null;
export function limitUsername(value:string,maximum?:number):string;
export function normalizePhoneInput(value:string):string;
export function validPhoneInput(value:string):boolean;
