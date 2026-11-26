export type ChatTranslation={status:'ready'|'original';text?:string;target:'my'|'ch'};
export const translationLabels:Record<'my'|'ch',Record<'automatic'|'original'|'loading'|'failed'|'retry'|'setup',string>>;
export function needsChatTranslation(text:string,target:string):boolean;
export function queueChatTranslation<T>(run:()=>Promise<T>,signal:AbortSignal):Promise<T>;
