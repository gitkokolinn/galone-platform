const fail=(text,statusCode=400)=>{throw Object.assign(Error(text),{statusCode})};
export function typingState(app,id,role){let expires=0;const now=Date.now();for(const[key,row]of app.supportTypingStates||[]){if(row.expires<=now)app.supportTypingStates.delete(key);else if(row.id===Number(id)&&row.role===role)expires=Math.max(expires,row.expires)}return expires?{expires_at:new Date(expires).toISOString()}:null}
function emit(app,c,role){const state=typingState(app,c.id,role),payload={type:'support_typing',conversation_id:Number(c.id),role,active:!!state,expires_at:state?.expires_at||null},raw=JSON.stringify(payload);
 if(role==='user'){for(const socket of app.supportSockets||[])if(socket.readyState===1&&socket.expires>Date.now())socket.send(raw)}
 else if(c.user_id!=null)app.broadcastToUser?.(String(c.user_id),payload);else for(const socket of app.supportGuestSockets||[])if(socket.readyState===1&&socket.guestId===Number(c.guest_id))socket.send(raw);
}
export function publishTyping(app,c,role,body,staffId){
 if(!c)return{ok:true};if(typeof body?.active!=='boolean'||!/^[-\w]{12,80}$/.test(body?.typing_id||''))fail('စာရိုက်အခြေအနေ မမှန်ပါ။');if(role==='staff'&&c.assigned_to&&Number(c.assigned_to)!==staffId)fail('အခြားဝန်ထမ်း ကိုင်တွယ်နေပါသည်။',409);
 typingState(app,c.id,role);const key=c.id+':'+role+':'+body.typing_id;if(body.active&&app.supportTypingStates.size<5000)app.supportTypingStates.set(key,{id:Number(c.id),role,expires:Date.now()+6000});else app.supportTypingStates.delete(key);emit(app,c,role);return{ok:true};
}
export function clearTyping(app,c,role){for(const[key,row]of app.supportTypingStates||[])if(row.id===Number(c.id)&&row.role===role)app.supportTypingStates.delete(key);emit(app,c,role)}
