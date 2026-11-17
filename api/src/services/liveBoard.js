export function liveBoardSnapshot(row, now = new Date()) {
  const response = {server_time:now.toISOString(),round:null};
  const id = Number(row?.id);
  if (!Number.isSafeInteger(id) || id < 1) return response;
  let phase = 'waiting';
  if (row.game_mode === 'closed' || row.operation === 'break') phase = 'day-ended';
  else if (row.cancel_reason || row.resultOne === 'refund') phase = 'cancelled';
  else if (row.game_mode === 'paused') phase = 'paused';
  else if ([row.resultOne,row.resultTwo,row.resultThree].every(result => result && result !== 'none')) phase = 'result';
  else if (row.draw_started_at) phase = 'drawing';
  else if (row.status === 'closed' || (row.betting_deadline_at && now >= new Date(row.betting_deadline_at))) phase = 'closed';
  else if (row.status === 'active') phase = 'betting';
  response.round = {id,phase};
  return response;
}

export async function getLiveBoard(request, reply) {
  // One consistent, read-only snapshot. No account, stake, result or staff data
  // is exposed by the display endpoint.
  const [[row]] = await request.server.mysql.query(`
    SELECT d.id,d.status,d.operation,d.resultOne,d.resultTwo,d.resultThree,
           d.cancel_reason,d.draw_started_at,d.betting_deadline_at,c.mode AS game_mode
    FROM game_control c LEFT JOIN drawing d ON d.id=(SELECT MAX(id) FROM drawing)
    WHERE c.id=1 LIMIT 1
  `);
  reply.header('Cache-Control','no-store');
  return liveBoardSnapshot(row);
}
