/* Persistent physical-chassis progression; no client-supplied combat multipliers. */
"use strict";
const UnitGrowth=(()=>{
 const thresholds=[0,3,9,15,30,50];
 const traits=[
  ['beam_shooter','光束射手','光束加成+2%，每级+1%'],['shell_shooter','实弹射手','实弹加成+2%，每级+1%'],
  ['melee','格斗特化','格斗加成+2%，每级+1%'],['shooting','射击特化','射击加成+2%，每级+1%'],
  ['speed','机动特化','机动+1%，每级+0.5%'],['reaction','反应提升','反应+1%，每级+0.5%'],['accuracy','精确打击','命中+1%，每级+0.5%'],
  ['shield','盾牌守卫','盾牌耐久+10%、格挡率+5%，每级+5%和+2.5%'],['hp','耐久特化','耐久+5%，每级+2.5%'],['en','额外补给','EN+5%，每级+2.5%'],
  ['mass_production','批量生产','COST-2.5%，每级再减2.5%，最终按25取整'],['frame','强化骨架','零件强度+20%，每级+10%'],
  ['education','教育型电脑','驾驶员经验+5%，每级+2.5%'],['command','指挥强化','驾驶员指挥效果+5%，每级+2.5%'],['terrain','全地形车','全地形适应性+10%，每级+10%']
 ].map(([id,name,description])=>({id,name,description}));
 const elites=[
  ['mobile_warrior','机动战士','机动、反应、命中各+5%'],['limit_break','界限突破','攻击力、防御力各+5%，移动力+1'],
  ['autonomous','自律机器','免除机体维护费，驾驶员经验+10%'],['cognitive_filter','认知滤镜','合约模式和任务模式无视年代限制出击'],
  ['continuation','战斗续行','击破敌人恢复10%EN与5%HP，每回合一次'],['melee_master','格斗大师','格斗武器不受轮次上限限制，反击可使用所有格斗武器'],
  ['shooting_master','射击大师','射击武器不受轮次上限限制'],['guts','根性','受到致命伤害时保留1HP，每局一次'],
  ['fortress','固若金汤','受到伤害-10%，防御时防御力+5%、格挡率+10%'],['bird_eye','鸟眼','视野与侦察距离+25%，命中+5%']
 ].map(([id,name,description])=>({id,name,description}));
 function normalize(value){
  const g={level:value?.level??1,experience:value?.experience??0,trait:value?.trait??null,elite:value?.elite??null};
  if(!Number.isInteger(g.level)||g.level<1||g.level>6||!Number.isSafeInteger(g.experience)||g.experience<0||g.experience>1e12||
    (g.trait!==null&&(!traits.some(t=>t.id===g.trait)||g.level<2))||(g.elite!==null&&(!elites.some(t=>t.id===g.elite)||g.level<6)))throw Error('单位成长数据无效');
  if(g.level===6)g.experience=0;
  return g;
 }
 const required=(value,model)=>{const g=normalize(value);return g.level===6?0:Math.max(1,Math.round(model.cost*thresholds[g.level]));};
 function gain(value,points,model){
  if(!Number.isSafeInteger(points)||points<0)throw Error('单位经验无效');
  const g=normalize(value);if(g.level===6)return g;g.experience+=points;
  while(g.level<6&&g.experience>=required(g,model)){g.experience-=required(g,model);g.level++;}
  if(g.level===6)g.experience=0;return g;
 }
 function choose(value,kind,id){
  const g=normalize(value),list=kind==='trait'?traits:kind==='elite'?elites:[];
  if(!list.some(t=>t.id===id)||g.level<(kind==='trait'?2:6)||g[kind])throw Error('单位特性或精英技能不可更换');
  return {...g,[kind]:id};
 }
 function effects(value){
  const g=normalize(value),n=g.level-2,e={};
  const put=(key,v)=>e[key]=(e[key]||0)+v;
  if(g.trait){
   const small=(2+n)/100,half=(1+n*.5)/100;
   switch(g.trait){
    case 'beam_shooter':put('beamPercent',small);break;case 'shell_shooter':put('shellPercent',small);break;
    case 'melee':put('melee',(2+n));break;case 'shooting':put('shooting',(2+n));break;
    case 'speed':put('speedPercent',half);break;case 'reaction':put('reactionPercent',half);break;case 'accuracy':put('accuracyPercent',half);break;
    case 'shield':put('shieldPercent',.1+n*.05);put('blockChance',.05+n*.025);break;
    case 'hp':put('hpPercent',.05+n*.025);break;case 'en':put('enPercent',.05+n*.025);break;
    case 'mass_production':put('growthCostPercent',-.025*(g.level-1));break;
    case 'frame':put('partPercent',.2+n*.1);break;case 'education':put('experience',.05+n*.025);break;
    case 'command':put('commandPercent',.05+n*.025);break;case 'terrain':put('adaptability',10*(g.level-1));break;
   }
  }
  switch(g.elite){
   case 'mobile_warrior':put('speedPercent',.05);put('reactionPercent',.05);put('accuracyPercent',.05);break;
   case 'limit_break':put('allDamagePercent',.05);put('growthDefense',.05);put('move',1);break;
   case 'autonomous':put('experience',.1);break;
   case 'fortress':put('incomingDamage',-.1);break;
   case 'bird_eye':put('sensorsPercent',.25);put('accuracyPercent',.05);break;
  }
  return e;
 }
 const slotCount=value=>{const level=normalize(value).level;return level===6?8:level+1;};
 const slotLevel=index=>index<2?1:Math.min(6,index);
 const categoryCaps=role=>({'攻击':role==='general'?2:3,'防御':role==='raid'?2:3,'机动':role==='support'?2:3,'辅助':3,'特殊':2});
 function uncappedWeapon(unit,weapon){return weapon?.slot!=='skill' && unit?.unitGrowth?.elite===(weapon?.type==='melee'?'melee_master':'shooting_master');}
 function survive(unit){if(unit.hp<=0&&unit.unitGrowth?.elite==='guts'&&!unit.growthGutsUsed){unit.hp=1;unit.growthGutsUsed=true;return true;}return false;}
 function kill(game,actor,target,model){
  if(actor.hp<=0||target.hp>0||actor.team===target.team||actor.unitGrowth?.elite!=='continuation'||actor.growthRecoveryRound===game.round)return;
  actor.growthRecoveryRound=game.round;actor.hp=Math.min(model.hp,actor.hp+Math.round(model.hp*.05));actor.en=Math.min(model.en,actor.en+Math.round(model.en*.1));
 }
 return {traits,elites,normalize,required,gain,choose,effects,slotCount,slotLevel,categoryCaps,uncappedWeapon,survive,kill};
})();
if(typeof module!=="undefined")module.exports=UnitGrowth;
