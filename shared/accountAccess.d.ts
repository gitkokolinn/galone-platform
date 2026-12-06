export interface AccessState {active:boolean;version:number;reason_code?:string;my?:string;ch?:string;at?:string}
export const ACCESS_REASONS:Readonly<Record<string,{label:string;my:string;ch:string}>>;
export function accessState(row:unknown):AccessState;
export function accessMutationAllowed(method:string,path:string):boolean;
export function mergeAccess(previous:AccessState|undefined,incoming:AccessState|undefined):AccessState|undefined;
