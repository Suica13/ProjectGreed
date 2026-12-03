/* Achievement definitions and deterministic progress. Combat evidence is server-owned. */
"use strict";
const Achievements = (() => {
  const unitReward = {slots:{units:5}}, shipReward = {slots:{ships:5}};
  const definitions = [];
  function add(id,name,description,target=1,reward=unitReward,kind="battle") {
    definitions.push({id,name,description,target,reward,kind});
  }
  const all="完成所有事件后成功撤离";
  add("pmc","PMC",`合约模式 · ${all}`,1,{items:{"0079t1-token":10}});
  add("party","优势在我",`合约模式 · 与其他玩家组队，${all}`,1,{items:{"0079t1-token":30}});
  add("wiped","欢迎来到街猫世界","合约模式 · 失去所有单位后失败",1,{items:{"0079t1-token":10}});
  add("filter","超时空战士",`合约模式 · 携带装备认知滤镜装置或拥有认知滤镜精英技能的单位，${all}`,1,{plugins:{cognitive_filter:1}});
  add("flesh","血肉之躯",`合约模式 · 0079 · 地面／宇宙 · N3以上 · 敌人：吉翁军 · 不使用MS与MA，${all}`);
  add("ships","时代没变",`合约模式 · 0079 · 地面／宇宙 · N3以上 · 只使用舰船，${all}`,1,shipReward);
  add("zaku","和扎古是不一样的啊!和扎古!",`合约模式 · 0079 · N5以上 · 敌人：联邦军 · 携带18台扎古II F2后期型出击，${all}`);
  add("gm","我就是喜欢吉姆!",`合约模式 · 0079 · N5以上 · 敌人：吉翁军 · 携带18台吉姆出击，${all}`);
  add("jazz","听到爵士乐就说明我来了！",`合约模式 · 0079 · 宇宙 · N5以上 · 敌人：吉翁军 · 携带全装甲高达[TB]、吉姆[TB]×4、吉姆加农[TB]×3及哥伦布级改，${all}`,1,{items:{"thunderbolt-token":30}});
  add("survivor","幸存者","合约模式 · N5以上 · 不击杀任何敌人，存活20回合并成功撤离，且自军无坠机");
  add("shotgun","借刀杀人","合约模式 · N5以上 · 使用霰弹枪武装击坠敌人（可跨局累计）",30);
  add("veteran","还不够..还能继续!",`合约模式 · N6以上 · ${all}（可跨局累计）`,100);
  add("army","一人成军",`合约模式 · N6以上 · 只携带一艘战舰、一台MS，${all}`);
  add("no-loss","No One Left Behind",`合约模式 · N6以上 · ${all}，且自军无坠机`);
  add("nameless","无名者",`合约模式 · N6以上 · 不使用自定义或ACE驾驶员，${all}，且自军无坠机`);
  add("sniper-ships","五百街猫神射手","合约模式 · N6以上 · 使用吉姆狙击型II的蓄力狙击技能，在6格外击坠敌人舰船（可跨局累计）",10);
  add("sniper","狙击疯魔","合约模式 · N10以上 · 使用吉姆狙击型II的蓄力狙击技能，在6格外击坠敌人（可跨局累计）",30);
  add("grenadier","掷弹兵","合约模式 · N10 · 使用手榴弹类武装击杀1000 COST以上的敌人（可跨局累计）",30);
  add("storm","暴风一号",`合约模式 · N10以上 · 只携带一艘战舰、四台MS，${all}`);
  add("celestial","天上来客",`合约模式 · N6以上 · 携带能天使、力天使、主天使、德天使，${all}`);
  add("frozen","最好的冻肉",`合约模式 · N10以上 · ${all}`);
  add("moonlight","凶狠跑刀崽月光","合约模式 · N10以上 · 不击杀任何敌人，存活20回合并成功撤离，且自军无坠机");
  add("solar","终于到手了…原装的太阳炉！","合约模式 · N10以上 · 武装介入 · 阿姆罗驾驶拥有太阳炉技能的机体，单局击破30台MS后撤离",30);
  add("rain","雨中冒险","合约模式 · N10以上 · 单局击坠100台敌人",100);
  add("graduate","毕业","宿舍中持有3个满级的自定义驾驶员",3,unitReward,"collection");
  add("mole","土拨鼠","格纳库中持有3台6级单位",3,unitReward,"collection");
  add("governor","总督","格纳库中持有3艘6级舰船",3,shipReward,"collection");
  for(const [id,name,role] of [["raid","高达格斗大师","突击"],["support","缩射高手","支援"],["general","都是托大家的福","泛用"],["normal","一般人","一般"]])
    add(id,name,`格纳库中持有10台6级${role}单位（按原始套件统计）`,10,unitReward,"collection");
  add("dias","不是高达","格纳库中持有1台6级力克迪亚斯",1,unitReward,"collection");
  add("brothers","葫芦兄弟","格纳库中持有6级试作型高达、高达、G3高达、高达4号机Bst、高达5号机Bst、高达6号机、高达7号机",7,unitReward,"collection");
  const byId=new Map(definitions.map(d=>[d.id,d]));
  const bonusSlots={units:0,ships:0};
  for(const d of definitions)for(const [kind,n] of Object.entries(d.reward.slots||{}))bonusSlots[kind]+=n;
  function normalize(value={}) {
    if(!value || typeof value!=="object" || Array.isArray(value))throw Error("成就存档无效");
    const result={};
    for(const [id,v] of Object.entries(value)) {
      const d=byId.get(id);
      if(!d || !v || !Number.isSafeInteger(v.progress) || v.progress<0 || v.progress>d.target || typeof v.claimed!=="boolean")throw Error("成就进度无效");
      if(v.claimed && v.progress!==d.target)throw Error("成就领取状态无效");
      result[id]={progress:v.progress,claimed:v.claimed};
    }
    return result;
  }
  function apply(value,updates=[]) {
    const result=normalize(value);
    for(const u of updates) {
      const d=byId.get(u.id);
      if(!d || d.kind!=="battle" || !Number.isSafeInteger(u.amount) || u.amount<0)throw Error("成就结算无效");
      const previous=result[u.id]||{progress:0,claimed:false};
      result[u.id]={...previous,progress:Math.min(d.target,["rain","solar"].includes(d.id)?Math.max(previous.progress,u.amount):previous.progress+u.amount)};
    }
    return result;
  }
  function collection(state,models,defaultKit,pilotProfiles=[],pilotMax=()=>8) {
    const stored=[...(state.storage?.units||[]),...(state.storage?.ships||[])].filter(u=>!u.destroyed&&!u.contactLoan&&!u.rentalUses&&u.unitGrowth?.level===6);
    const model=u=>models[u.unitId+"__"+defaultKit(u.unitId)];
    const ship=u=>(state.storage?.ships||[]).includes(u);
    const units=stored.filter(u=>!ship(u)), counts={};
    counts.graduate=new Map(pilotProfiles.filter(p=>p.custom&&!p.ace&&!p.aceId&&!p.needsRecruitment&&p.level>=pilotMax(p)).map(p=>[p.id,p])).size;
    counts.mole=units.length;counts.governor=stored.filter(ship).length;
    for(const role of ["raid","support","general","normal"])counts[role]=units.filter(u=>model(u)?.combatRole===role).length;
    counts.dias=units.filter(u=>u.unitId==="RMS_099").length;
    counts.brothers=["RX_78_1","RX_78_2","RX_78_3","RX_78_4_Bst","RX_78_5_Bst","RX_78_6","RX_78_7"].filter(id=>units.some(u=>u.unitId===id)).length;
    return counts;
  }
  function status(value,counts={}) {
    const saved=normalize(value);
    return definitions.map(d=>({...d,claimed:!!saved[d.id]?.claimed,progress:Math.min(d.target,saved[d.id]?.claimed?d.target:d.kind==="collection"?(counts[d.id]||0):(saved[d.id]?.progress||0))}));
  }
  function capture(room,G) {
    if(room.settings.mode!=="sweep")return;
    room.achievementRun={kills:[],seen:new Set(),losses:new Set(),players:{}};
    for(const p of room.seats.filter(p=>p&&!p.bot&&G.seatTeam(p.seat)===0)) {
      const units=room.game.units.filter(u=>G.ownerOf(u)===p.seat);
      room.achievementRun.players[p.id]=units.map(u=>{
        const m=G.modelOf(u);
        return {id:u.id,index:u.formationIndex,unitId:u.deploymentUnitId||m.prefabId,ship:m.unitTags?.includes("Ship"),ms:m.unitTags?.includes("MS"),ma:m.unitTags?.includes("MA"),
          filter:m.growthElite==="cognitive_filter"||u.unitGrowth?.elite==="cognitive_filter"||u.plugins?.includes("cognitive_filter"),custom:!!(u.pilot?.custom||u.pilot?.ace||u.pilot?.aceId)};
      });
    }
  }
  function recordKill(room,G,from,to,model,weapon) {
    const run=room.achievementRun;
    if(!run || run.seen.has(to.id))return;
    run.seen.add(to.id);
    if(to.team===0){
      const owner=room.seats[G.ownerOf(to)];
      if(owner&&run.players[owner.id]?.some(r=>r.id===to.id||(r.index!==undefined&&r.index===to.formationIndex)))run.losses.add(owner.id);
    }
    if(!from || from.team!==0 || to.team===0)return;
    const p=room.seats[G.ownerOf(from)];if(!p||p.bot)return;
    const m=G.modelOf(from),classes=typeof WeaponClasses!=="undefined"?WeaponClasses:require("./weapon-classes.js");
    run.kills.push({owner:p.id,actor:from.id,unit:m.prefabId,ship:!!model.unitTags?.includes("Ship"),ms:!!model.unitTags?.includes("MS"),cost:model.cost,
      distance:G.dist(from,to),weapon:weapon?classes.classify(weapon):null,snipe:weapon?.special?.type==="snipe",solar:!!m.solarFurnace,
      pilot:from.pilot?.aceId||from.pilot?.id});
  }
  function settlement(room,G,p) {
    const run=room.achievementRun,state=room.game?.contract,initial=run?.players[p.id];
    if(room.settings.mode!=="sweep"||!state||!initial?.length||p.bot)return [];
    const own=room.game.units.filter(u=>G.ownerOf(u)===p.seat), escaped=own.filter(u=>u.hp>0&&u.contractExtracted);
    const all=escaped.some(u=>u.contractAllEventsAtExtraction), noLoss=!run.losses.has(p.id)&&initial.every(r=>own.some(u=>u.hp>0&&(u.id===r.id||(r.index!==undefined&&u.formationIndex===r.index))));
    const kills=run.kills.filter(k=>k.owner===p.id), n=Number(room.settings.sweepDifficulty), era=/^UC_0079(?:_|$)/.test(room.settings.sweepEra), enemy=room.settings.sweepFaction;
    const count=id=>initial.filter(u=>u.unitId===id).length, enough=(id,num=1)=>count(id)>=num, result=[];
    const add=(id,amount)=>{if(amount)result.push({id,amount:Number(amount)})};
    const ships=initial.filter(u=>u.ship).length, ms=initial.filter(u=>u.ms).length;
    const survivor=escaped.some(u=>u.achievementExtractionTurn>=20)&&!kills.length&&noLoss;
    add("pmc",all);add("party",all&&Object.values(run.players).filter(a=>a.length).length>1);
    add("wiped",room.game.winner!==0&&!escaped.length&&initial.every(r=>!own.some(u=>u.hp>0&&(u.id===r.id||(r.index!==undefined&&u.formationIndex===r.index)))));
    add("filter",all&&initial.some(u=>u.filter));
    add("flesh",all&&era&&n>=3&&enemy==="ZEON"&&initial.every(u=>!u.ms&&!u.ma));
    add("ships",all&&era&&n>=3&&ships===initial.length);
    add("zaku",all&&era&&n>=5&&enemy==="EFSF"&&enough("MS_06F2",18));
    add("gm",all&&era&&n>=5&&enemy==="ZEON"&&enough("RGM_79",18));
    add("jazz",all&&era&&n>=5&&enemy==="ZEON"&&room.settings.sweepEnvironment==="space"&&initial.some(u=>/^FA_78_1_TB(?:_WeaponModeB)?$/.test(u.unitId))&&enough("RGM_79_TB",4)&&enough("RGC_80_TB",3)&&enough("ColumbusClassKai"));
    add("survivor",n>=5&&survivor);add("shotgun",n>=5?kills.filter(k=>["shell_shotgun","beam_shotgun"].includes(k.weapon)).length:0);
    add("veteran",n>=6&&all);add("army",n>=6&&all&&ships===1&&ms===1&&initial.length===2);
    add("no-loss",n>=6&&all&&noLoss);add("nameless",n>=6&&all&&noLoss&&initial.every(u=>!u.custom));
    const snipes=kills.filter(k=>k.unit==="RGM_79SP2"&&k.snipe&&k.distance>6);
    add("sniper-ships",n>=6?snipes.filter(k=>k.ship).length:0);add("sniper",n>=10?snipes.length:0);
    add("grenadier",n===10?kills.filter(k=>k.weapon==="grenade"&&k.cost>1000).length:0);
    add("storm",n>=10&&all&&ships===1&&ms===4&&initial.length===5);
    add("celestial",n>=6&&all&&enough("GN_001")&&enough("GN_002")&&(enough("GN_003")||enough("GN_003_MA"))&&enough("GN_005"));
    add("frozen",n>=10&&all);add("moonlight",n>=10&&survivor);
    if(n>=10&&enemy==="NONE")add("solar",Math.max(0,...escaped.map(u=>kills.filter(k=>k.actor===u.id&&k.ms&&k.solar&&/^Pilot_.*_AMR/.test(k.pilot||"")).length)));
    add("rain",n>=10?kills.length:0);
    return result;
  }
  return {definitions,byId,bonusSlots,normalize,apply,collection,status,capture,recordKill,settlement};
})();
if(typeof module!=="undefined")module.exports=Achievements;
