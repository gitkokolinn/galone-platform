export function startPublicRecovery(options:{needed:()=>boolean;read:(signal:AbortSignal)=>Promise<unknown>;intervalMs?:number;timeoutMs?:number}):()=>void;
