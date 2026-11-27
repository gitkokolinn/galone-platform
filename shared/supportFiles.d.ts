export const SUPPORT_FILE_LIMIT:number;
export const SUPPORT_FILE_ACCEPT:string;
export function supportFileIssue(file:{name:string;size:number}):''|'file_type'|'file_empty'|'file_limit';
