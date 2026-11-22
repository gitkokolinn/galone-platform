const assert=require('node:assert/strict');
// Check the viewport as the player sees it. Never scroll the action into view.
module.exports=async function assertBetDockPinned(page,label){
 const action=page.locator('[data-place-bet]');await action.waitFor();
 const layout=await action.evaluate(button=>{
  const dock=button.closest('[data-bet-dock],.preview-bet-action'),b=button.getBoundingClientRect(),d=dock?.getBoundingClientRect();
  const hit=document.elementFromPoint(b.x+b.width/2,b.y+b.height/2);
  return {position:dock&&getComputedStyle(dock).position,button:b.toJSON(),dock:d?.toJSON(),width:innerWidth,height:innerHeight,reachable:!!hit&&(hit===button||button.contains(hit))};
 });
 assert.equal(layout.position,'fixed',label+': action must be pinned to the viewport');
 assert(layout.button.top>=0&&layout.button.bottom<=layout.height+1&&layout.button.left>=-1&&layout.button.right<=layout.width+1,label+': whole action is visible without scrolling '+JSON.stringify(layout));
 assert(layout.height-layout.button.bottom<=28,label+': action stays at the bottom '+JSON.stringify(layout));
 assert(layout.reachable,label+': no content covers the action '+JSON.stringify(layout));
 return layout;
};
