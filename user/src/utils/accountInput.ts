export const normalizeUsername=(value:string)=>value.trim().normalize('NFC');
export function usernameProblem(value:string){
 const name=normalizeUsername(value);
 if(!name)return 'username_error_empty';
 if(Array.from(name).length>100)return 'username_error_max';
 if(/[<>\p{Cc}\p{Cs}\p{Zl}\p{Zp}\u202a-\u202e\u2066-\u2069\u200b\ufeff]/u.test(name)||!/[\p{L}\p{N}\p{P}\p{S}]/u.test(name))return 'username_error_invalid';
 return null;
}
export const passwordEnough=(value:string)=>Array.from(value).length>=6;
