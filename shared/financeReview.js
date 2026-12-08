// A finance-origin review with no recorded received money can be closed by
// finance after an explicit bank check. Owner decisions and amount edits remain
// protected, including old rows with incomplete origin metadata.
export function canCancelUnreceivedDeposit(row){
 return row?.type==='deposit'&&row.status==='pending'&&row.review_class==='deposit_unconfirmed'&&row.review_actor_kind==='finance'&&!(Number(row.actual_amount)>0)&&row.pending_edit_amount==null;
}
