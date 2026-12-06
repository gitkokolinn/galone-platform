export const DEPOSIT_REFERENCE_REASON:'wrong_transaction_number';
export interface DepositCorrection {requestId:number;method:'kpay'|'wave';url:string}
export function depositCorrection(context:unknown):DepositCorrection|null;
