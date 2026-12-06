export const DEPOSIT_REFERENCE_REASON='wrong_transaction_number';

// Notification links are derived from server-owned context, never from a URL
// supplied in a message or a player-controlled account field.
export function depositCorrection(context){
 if(!context||typeof context!=='object'||Array.isArray(context)||context.reason_code!==DEPOSIT_REFERENCE_REASON)return null;
 const requestId=Number(context.request_id),method=context.method;
 if(!Number.isSafeInteger(requestId)||requestId<1||!['kpay','wave'].includes(method))return null;
 return {requestId,method,url:`/recharge?help=transaction&method=${method}`};
}
