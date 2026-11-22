import {usernameIssue} from '../../../shared/accountIdentity.js';
export {normalizeUsername,usernameLength,limitUsername,MAX_USERNAME_LENGTH,normalizePhoneInput,validPhoneInput} from '../../../shared/accountIdentity.js';
export function usernameProblem(value:string){const issue=usernameIssue(value);return issue?('username_error_'+issue):null}
export const passwordEnough=(value:string)=>Array.from(value).length>=6;
