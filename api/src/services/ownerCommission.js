import { moneyMinor, moneyText } from "../../../shared/ownerFinance.js";
// Commission is captured inside the original bet transaction, without changing
// the existing credit/reversal amounts. Legacy rows remain explicitly estimated.
export async function recordBetCommission(
  conn,
  bettorId,
  bets,
  { directId = null, secondId = null, direct = 0, second = 0 } = {},
) {
  if (!bets?.length) return;
  const total = bets.reduce((sum, bet) => sum + moneyMinor(bet.amount), 0n);
  let usedDirect = 0n,
    usedSecond = 0n;
  for (let index = 0; index < bets.length; index++) {
    const bet = bets[index],
      last = index === bets.length - 1,
      amount = moneyMinor(bet.amount),
      one = last
        ? moneyMinor(direct) - usedDirect
        : (moneyMinor(direct) * amount) / total,
      two = last
        ? moneyMinor(second) - usedSecond
        : (moneyMinor(second) * amount) / total;
    usedDirect += one;
    usedSecond += two;
    await conn.query(
      "INSERT INTO owner_bet_commission(bet_type,bet_id,bettor_id,direct_id,second_id,direct_amount,second_amount) VALUES(?,?,?,?,?,?,?)",
      [
        bet.type,
        bet.id,
        bettorId,
        directId,
        secondId,
        moneyText(one),
        moneyText(two),
      ],
    );
  }
}
export async function revokeBetCommission(conn, bets) {
  for (const bet of bets || [])
    await conn.query(
      "UPDATE owner_bet_commission SET state='revoked' WHERE bet_type=? AND bet_id=?",
      [bet.type, bet.id],
    );
}
