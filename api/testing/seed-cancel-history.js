import './guard.js';import {getPool} from '../src/lib/db.js';import {createRound,closeRound,settleRound} from '../src/services/roundLifecycle.js';
const db=getPool(),app={mysql:db,wsConnections:new Map(),broadcastToAll(){},broadcastToAdmins(){},broadcastToUser(){}};
try{
 const[[old]]=await db.query('SELECT * FROM drawing ORDER BY id DESC LIMIT 1');if(old?.resultOne==='none')await settleRound(app,old.id,{reason:'manual'});
 const login=await fetch('http://127.0.0.1:4000/api/auth/login',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({phone:'testuser',password:'TestUser#2026',language:'my'})});const user=await login.json();if(!login.ok)throw Error('Local login failed');
 for(const reason of ['an_sao','manual','timeout']){const id=await createRound(app,{restart:true});const response=await fetch('http://127.0.0.1:4000/api/bet/one',{method:'POST',headers:{'Content-Type':'application/json',Authorization:'Bearer '+user.token},body:JSON.stringify({user_id:user.user_id,play_id:id,animal:'ကျား',amount:500,client_request_id:crypto.randomUUID()})});if(!response.ok)throw Error(await response.text());if(reason==='timeout')await closeRound(app,id);await settleRound(app,id,{reason,...(reason==='timeout'?{now:new Date(Date.now()+181000)}:{})});}
 const id=await createRound(app,{restart:true});await closeRound(app,id);await settleRound(app,id,{results:['ကျား','ဆင်','ငါး']});console.log('Local history fixture ready: three distinct cancellations and one normal result.');
}finally{await db.end()}
