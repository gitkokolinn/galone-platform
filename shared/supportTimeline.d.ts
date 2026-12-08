export function mergeChatMessages<T extends {id:number;version?:number}>(current:T[],incoming:T[],changes?:T[]):T[];
export function addChatWindow(ranges:[number,number][],first:number,last:number):[number,number][];
export function chatWindowGaps(ranges:[number,number][]):{after:number;before:number}[];
