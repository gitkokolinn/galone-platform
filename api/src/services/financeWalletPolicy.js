// Shared by every approval channel. Caller has already locked the wallet request row.
export async function financeHold(conn,type,id) {
  const [[row]]=await conn.query('SELECT on_hold,reason,review_class FROM finance_request_holds WHERE request_type=? AND request_id=? FOR UPDATE',[type,id]);
  return (row?.on_hold||row?.review_class) ? {ok:true,result:'on_hold',staff_message:'ဒီတောင်းဆိုချက်ကို စစ်ဆေးရန် ခဏဆိုင်းထားပါသည်။ အကြောင်းရင်း: '+row.reason} : null;
}
