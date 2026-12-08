export type FileFingerprint={name:string;size:number;sha256:string};
export type PendingChatSend={clientId:string;text:string;file:FileFingerprint|null;localFile?:File|null;state:'sending'|'uncertain';replyTo?:number;forwardFrom?:number;forwardVersion?:number;albumId?:string};
export type ComposerMode={type:'reply'|'edit';message:{id:number;body:string;version?:number};previousDraft?:string};
export type ComposerRecord={draft:string;file:File|null;pending:PendingChatSend|null;mode:ComposerMode|null;draftPersisted:boolean;pendingPersisted:boolean};
export function createComposerStore(owner:string|number,storage?:Storage|null):{
 get(id:string|number):ComposerRecord;
 subscribe(id:string|number,listener:()=>void):()=>void;
 setDraft(id:string|number,draft:string):ComposerRecord;
 setFile(id:string|number,file:File|null):ComposerRecord;
 setMode(id:string|number,mode:ComposerMode|null):ComposerRecord;
 bindFile(id:string|number,requestId:string,file:File):void;
 stage(id:string|number,pending:Omit<PendingChatSend,'state'>):PendingChatSend;
 uncertain(id:string|number,requestId:string):void;
 reject(id:string|number,requestId:string):void;
 complete(id:string|number,requestId:string):void;
 persist(id:string|number):ComposerRecord;
};
export function fingerprintFile(file?:File|null):Promise<FileFingerprint|null>;
export function sameFile(a?:FileFingerprint|null,b?:FileFingerprint|null):boolean;
