// Match the public user picker and server supportFiles.js. The server still
// validates the actual bytes/signature; browser MIME labels are not reliable.
export const SUPPORT_FILE_LIMIT=10*1024*1024;
export const SUPPORT_FILE_ACCEPT='.jpg,.jpeg,.png,.gif,.webp,.pdf,.txt,.csv,.docx,.xlsx,.zip';
export function supportFileIssue(file){
 if(!/\.(jpe?g|png|gif|webp|pdf|txt|csv|docx|xlsx|zip)$/i.test(String(file?.name||'')))return'file_type';
 if(!file.size)return'file_empty';
 if(file.size>SUPPORT_FILE_LIMIT)return'file_limit';
 return'';
}
