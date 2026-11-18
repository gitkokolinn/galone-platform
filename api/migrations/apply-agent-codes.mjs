import '../testing/guard.js';
import {readFile} from 'node:fs/promises';
import {getPool} from '../src/lib/db.js';
import {backfillAgentCodes} from '../src/services/agentCodes.js';
const db=getPool();try{for(const statement of (await readFile(new URL('20261118-agent-codes.sql',import.meta.url),'utf8')).split(';').map(s=>s.trim()).filter(Boolean))await db.query(statement);console.log('Agent code migration complete:',await backfillAgentCodes(db),'existing agents assigned')}finally{await db.end()}
