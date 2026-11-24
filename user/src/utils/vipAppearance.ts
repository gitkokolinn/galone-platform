// Visual identity only. Deposit requirements and reward rates come from /vip.
export function vipAppearance(value?:number){
 const tier=Number(value);
 const level=Number.isInteger(tier)&&tier>=1&&tier<=5?tier:1;
 const colors=['#D4AF37','#B99BE9','#75B8EE','#79CDA9','#EA909F'];
 const color=colors[level-1];
 return {level,name:`VIP ${level}`,nameCn:`VIP ${level}`,role:level===1?'user':`vip_${level}`,color,borderColor:color,glowColor:`${color}30`,gradient:`linear-gradient(135deg, ${color}30, #16120d)`,image:`/vip/vip${level}-192.webp`,badgeImage:`/vip/vip${level}-96.webp`};
}
