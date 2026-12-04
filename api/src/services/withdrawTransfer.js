import {transferReferenceInput,validTransferReference} from '../../../shared/transferReference.js';

export function requireTransferReference(value){
 if(!validTransferReference(value))throw Object.assign(Error('ငွေလွှဲလုပ်ငန်းစဉ်နံပါတ် နောက်ဆုံး 5 လုံးကို တိတိကျကျ ထည့်ပေးပါ။'),{statusCode:400,code:'transfer_reference_invalid'});
 return transferReferenceInput(value);
}
export function transferNotificationParams(row,reference){
 return {amount:Number(row.amount).toLocaleString('en-US'),method:row.method==='kpay'?'KBZPay':row.method==='wave'?'WavePay':String(row.method),account:row.acc_number?'••••'+String(row.acc_number).slice(-4):'—',reference};
}
