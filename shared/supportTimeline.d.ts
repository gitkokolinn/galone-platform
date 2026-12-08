export function mergeChatMessages<T extends {id:number;version?:number}>(current:T[],incoming:T[],changes?:T[]):T[];
