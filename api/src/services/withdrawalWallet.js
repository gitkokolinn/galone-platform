// Caller holds the users row lock, inside the same transaction as the money.
// Cleared funds survive later deposits. Everything else follows the current
// wagering cycle; stakes consume that restricted portion before cleared cash.
const money=n=>Math.round(Number(n||0)*100)/100;
export async function ensureWithdrawalWalletSchema(db) {
  await db.query(`CREATE TABLE IF NOT EXISTS withdrawal_wallets (
    user_id BIGINT UNSIGNED PRIMARY KEY, cleared_balance DECIMAL(18,2) NOT NULL DEFAULT 0,
    cycle BIGINT UNSIGNED NOT NULL DEFAULT 0, requirement_open TINYINT NOT NULL DEFAULT 0,
    last_done DECIMAL(18,2) NOT NULL DEFAULT 0,
    updated_at DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3)
  ) ENGINE=InnoDB`);
  await db.query(`CREATE TABLE IF NOT EXISTS withdrawal_bet_funding (
    bet_type VARCHAR(10) NOT NULL, bet_id BIGINT UNSIGNED NOT NULL,
    user_id BIGINT UNSIGNED NOT NULL, stake DECIMAL(18,2) NOT NULL,
    cleared_stake DECIMAL(18,2) NOT NULL, cycle BIGINT UNSIGNED NOT NULL,
    outcome VARCHAR(12) NOT NULL DEFAULT 'pending', payout DECIMAL(18,2) NULL,
    PRIMARY KEY(bet_type,bet_id), KEY(user_id)
  ) ENGINE=InnoDB`);
}

// Read-only projection shared by money operations and staff inspection.
export function projectWithdrawalWallet(user,row,turnover){
 const balance=Math.max(0,money(user.balance)),remaining=turnover?.remaining??Math.max(0,Number(user.turnover_required)-Number(user.turnover_done)),open=remaining>0;
 const cycle=Number(row?.cycle||0)+(open&&row&&!Number(row.requirement_open)?1:0),invalidated=row&&Number(user.turnover_done)<Number(row.last_done);
 const cleared=open?(invalidated?0:Math.max(0,Math.min(balance,money(row?.cleared_balance)))):balance;
 return {balance,cleared,restricted:money(balance-cleared),cycle,open};
}

export async function withdrawalWallet(conn,userId,turnover) {
  const [[u]]=await conn.query('SELECT balance,turnover_required,turnover_done FROM users WHERE user_id=?',[userId]);
  if(!u)throw Error('Withdrawal wallet user missing');
  const balance=Math.max(0,money(u.balance));
  const remaining=turnover?.remaining??Math.max(0,Number(u.turnover_required)-Number(u.turnover_done));
  let [[row]]=await conn.query('SELECT * FROM withdrawal_wallets WHERE user_id=? FOR UPDATE',[userId]);
  if(!row){
    const cleared=remaining>0?0:balance;
    await conn.query('INSERT INTO withdrawal_wallets(user_id,cleared_balance,requirement_open,last_done) VALUES(?,?,?,?)',[userId,cleared,remaining>0?1:0,u.turnover_done]);
    row={cleared_balance:cleared,requirement_open:remaining>0?1:0,cycle:0,last_done:u.turnover_done};
    // Pending stakes from before the upgrade must retain their original bucket
    // on refund/settlement. Never invent a previously cleared balance when the
    // legacy account still had an outstanding all-balance restriction.
    for(const[kind,table]of[['one','requestone'],['two','requesttwo']])
      await conn.query(`INSERT IGNORE INTO withdrawal_bet_funding(bet_type,bet_id,user_id,stake,cleared_stake,cycle)
        SELECT ?,id,user_id,amount,IF(?=1,0,amount),0 FROM ${table} WHERE user_id=? AND status='pending'`,[kind,remaining>0?1:0,userId]);
  }
  const projected=projectWithdrawalWallet(u,row,turnover);
  await conn.query('UPDATE withdrawal_wallets SET cleared_balance=?,cycle=?,requirement_open=?,last_done=?,updated_at=UTC_TIMESTAMP(3) WHERE user_id=?',[projected.cleared,projected.cycle,projected.open?1:0,u.turnover_done,userId]);
  return projected;
}

export async function fundBet(conn,userId,kind,betId,amount) {
  const w=await withdrawalWallet(conn,userId);
  const clearedStake=Math.max(0,money(Number(amount)-w.restricted));
  if(clearedStake>w.cleared||Number(amount)>w.balance)throw Error('Bet funding exceeds balance');
  const[r]=await conn.query('INSERT IGNORE INTO withdrawal_bet_funding(bet_type,bet_id,user_id,stake,cleared_stake,cycle) VALUES(?,?,?,?,?,?)',[kind,betId,userId,amount,clearedStake,w.cycle]);
  if(r.affectedRows)await conn.query('UPDATE withdrawal_wallets SET cleared_balance=cleared_balance-? WHERE user_id=?',[clearedStake,userId]);
}

// Run BEFORE the corresponding balance credit. An old-cycle pending return is
// cleared even if a new deposit has since opened a different wagering cycle.
export async function settleBetFunding(conn,userId,kind,betId,amount,payout,{refund=false}={}) {
  const w=await withdrawalWallet(conn,userId);
  let [[allocation]]=await conn.query('SELECT * FROM withdrawal_bet_funding WHERE bet_type=? AND bet_id=? FOR UPDATE',[kind,betId]);
  if(!allocation){
    await conn.query('INSERT INTO withdrawal_bet_funding(bet_type,bet_id,user_id,stake,cleared_stake,cycle) VALUES(?,?,?,?,?,?)',[kind,betId,userId,amount,w.open?0:amount,w.cycle]);
    allocation={user_id:userId,stake:amount,cleared_stake:w.open?0:amount,cycle:w.cycle,outcome:'pending'};
  }
  if(String(allocation.user_id)!==String(userId))throw Error('Bet funding owner mismatch');
  if(allocation.outcome!=='pending')return false;
  const clearedReturn=!w.open||Number(allocation.cycle)!==w.cycle
    ?Number(payout):money(Number(payout)*Number(allocation.cleared_stake)/Number(allocation.stake));
  const[r]=await conn.query("UPDATE withdrawal_bet_funding SET outcome=?,payout=? WHERE bet_type=? AND bet_id=? AND outcome='pending'",[refund?'refunded':'settled',payout,kind,betId]);
  if(r.affectedRows&&clearedReturn)await conn.query('UPDATE withdrawal_wallets SET cleared_balance=cleared_balance+? WHERE user_id=?',[clearedReturn,userId]);
  return r.affectedRows===1;
}

export async function debitCleared(conn,userId,amount) {
  const w=await withdrawalWallet(conn,userId);
  if(Number(amount)>w.cleared)throw Error('Withdrawal exceeds cleared funds');
  await conn.query('UPDATE withdrawal_wallets SET cleared_balance=? WHERE user_id=?',[Math.max(0,money(w.cleared-Number(amount))),userId]);
}

// Rejected withdrawal holds return to cleared funds, never to a later deposit.
// Caller has already increased users.balance by this exact held amount.
export async function restoreCleared(conn,userId,amount) {
  await conn.query('UPDATE withdrawal_wallets SET cleared_balance=cleared_balance+? WHERE user_id=?',[amount,userId]);
}
