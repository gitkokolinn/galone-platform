// Existing sessions use version zero until the owner changes their password.
export async function ensureAuthSessions(db){
 const[columns]=await db.query("SHOW COLUMNS FROM users LIKE 'auth_version'");
 if(!columns.length)await db.query('ALTER TABLE users ADD COLUMN auth_version INT UNSIGNED NOT NULL DEFAULT 0');
}
export function sessionMatches(identity,account){
 return Boolean(account)&&Number(identity.auth_version||0)===Number(account.auth_version||0);
}
