export const PRESENCE_INTERVAL:number;
export const PRESENCE_FRESHNESS:number;
export function presencePage(path:string):string;
export function bindPlayerPresence(send:(value:{type:'presence';visible:boolean;page:string|null})=>void,options?:any):()=>void;
