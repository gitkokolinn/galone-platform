export const MIN_COMMISSION_WITHDRAWAL=5000;
// Requests are whole kyat; a payout may use any part of the available wallet.
export function commissionWithdrawalAmount(value){
 if(typeof value!=='number'&&typeof value!=='string')return null;
 const text=String(value).trim();if(!/^\d+$/.test(text))return null;
 const amount=Number(text);return Number.isSafeInteger(amount)&&amount>=MIN_COMMISSION_WITHDRAWAL?amount:null;
}
