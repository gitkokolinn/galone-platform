export async function ensureBettingPauseSchema(db) {
  const [columns] = await db.query("SHOW COLUMNS FROM settings LIKE 'betting_paused'");
  if (!columns.length) {
    try { await db.query("ALTER TABLE settings ADD COLUMN betting_paused TINYINT(1) NOT NULL DEFAULT 0"); }
    catch (error) { if (error?.code !== "ER_DUP_FIELDNAME") throw error; }
  }
}

export async function bettingPaused(db) {
  const [[row]] = await db.query("SELECT betting_paused FROM settings WHERE id=1");
  return Boolean(row?.betting_paused);
}
