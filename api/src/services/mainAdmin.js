import jwt from 'jsonwebtoken';
export async function ensureMainAdmin(db){
 const [cols]=await db.query('SHOW COLUMNS FROM admin_users');
 for(const [name,definition] of [['is_active','TINYINT NOT NULL DEFAULT 1'],['session_version','INT NOT NULL DEFAULT 1']])if(!cols.some(c=>c.Field===name))await db.query(`ALTER TABLE admin_users ADD COLUMN ${name} ${definition}`);
}
export async function verifyMainAdmin(db,token){
 const claims=jwt.verify(token,process.env.ADMIN_JWT_SECRET,{algorithms:['HS256']});
 const [[a]]=await db.query('SELECT id,name,email,role,is_active,session_version FROM admin_users WHERE id=?',[claims.admin_id]);
 if(!a||!a.is_active||Number(a.session_version)!==Number(claims.version??1))throw Error('Session revoked');
 return {...claims,admin_id:a.id,name:a.name,email:a.email,role:a.role};
}
