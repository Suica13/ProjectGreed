const test=require('node:test'),assert=require('node:assert/strict');
const A=require('../shared/achievements');
const G={ownerOf:u=>u.owner,seatTeam:s=>s%2,modelOf:u=>u.model,dist:(a,b)=>Math.abs(a.x-b.x)};
function unit(id,tags=['MS'],extra={}){return {id,owner:0,team:0,hp:100,x:0,formationIndex:id,model:{prefabId:id,unitTags:tags,cost:1200},...extra};}
function fixture(units=[unit('RGM_79')],settings={}){
 const p={id:'p1',seat:0},room={settings:{mode:'sweep',sweepDifficulty:10,sweepEra:'UC_0079_T2',sweepFaction:'ZEON',sweepEnvironment:'space',...settings},seats:[p],game:{winner:0,units,contract:{turn:20}}};
 A.capture(room,G);for(const u of units)Object.assign(u,{contractExtracted:true,contractAllEventsAtExtraction:true,achievementExtractionTurn:20});
 const result=()=>Object.fromEntries(A.settlement(room,G,p).map(r=>[r.id,r.amount]));return {room,p,result};
}
test('all 33 definitions are unique, valid, and use the corrected original normal role',()=>{
 assert.equal(A.definitions.length,33);assert.equal(A.byId.size,33);assert.match(A.byId.get('normal').description,/一般单位/);
 assert.equal(A.bonusSlots.ships,10);assert(A.bonusSlots.units>100);
});
test('completion, real human party, failure, filter and original manifest conditions',()=>{
 const {room,result}=fixture();assert.equal(result().pmc,1);assert.equal(result().party,undefined);assert.equal(result().nameless,1);
 room.achievementRun.players.bot=[];assert.equal(result().party,undefined);
 room.achievementRun.players.p2=[{}];assert.equal(result().party,1);
 room.game.units[0].contractAllEventsAtExtraction=false;assert.equal(result().pmc,undefined);
 room.game.units[0].hp=0;room.game.winner=1;assert.equal(result().wiped,1);
 assert.equal(fixture([unit('u',['MS'],{plugins:['cognitive_filter']})]).result().filter,1);
 assert.equal(fixture([unit('u',['MS'],{unitGrowth:{elite:'cognitive_filter'}})]).result().filter,1);
 assert.equal(fixture([unit('u',['MS'],{pilot:{custom:true}})]).result().nameless,undefined);
 assert.equal(fixture([unit('ship',['Ship'])]).result().ships,1);
 assert.equal(fixture([unit('tank',[])]).result().flesh,1);
 assert.equal(fixture([unit('ma',['MA'])]).result().flesh,undefined);
 assert.equal(fixture([unit('ship',['Ship']),unit('ms')]).result().army,1);
 assert.equal(fixture([unit('ship',['Ship']),...Array.from({length:4},(_,i)=>unit('ms'+i))]).result().storm,1);
 assert.equal(fixture([unit('ship',['Ship']),...Array.from({length:5},(_,i)=>unit('ms'+i))]).result().storm,undefined);
 for(const [id,enemy,key] of [['MS_06F2','EFSF','zaku'],['RGM_79','ZEON','gm']]) {
  const f=fixture(Array.from({length:18},(_,i)=>unit(id,['MS'],{id:String(i)})),{sweepFaction:enemy});assert.equal(f.result()[key],1);
  f.room.achievementRun.players.p1.pop();assert.equal(f.result()[key],undefined);
 }
 assert.equal(fixture(['GN_001','GN_002','GN_003_MA','GN_005'].map(id=>unit(id))).result().celestial,1);
 const jazz=['FA_78_1_TB_WeaponModeB',...Array(4).fill('RGM_79_TB'),...Array(3).fill('RGC_80_TB'),'ColumbusClassKai'].map((id,i)=>unit(id,['MS'],{id:String(i)}));
 assert.equal(fixture(jazz).result().jazz,1);assert.equal(fixture(jazz,{sweepEnvironment:'ground'}).result().jazz,undefined);
 assert.equal(fixture(undefined,{sweepDifficulty:5}).result().veteran,undefined);
 assert.equal(fixture(undefined,{sweepDifficulty:9}).result().frozen,undefined);
 assert.equal(fixture([unit('s',['Ship'])],{sweepEra:'UC_0087_T1'}).result().ships,undefined);
});
test('survival requires twenty turns at own extraction, no kills and no casualties',()=>{
 const f=fixture();assert.equal(f.result().survivor,1);assert.equal(f.result().moonlight,1);
 f.room.game.units[0].achievementExtractionTurn=19;f.room.game.contract.turn=30;assert.equal(f.result().survivor,undefined);
 f.room.game.units[0].achievementExtractionTurn=20;f.room.achievementRun.kills.push({owner:'p1'});assert.equal(f.result().survivor,undefined);
 f.room.achievementRun.kills=[];f.room.game.units[0].hp=0;assert.equal(f.result().survivor,undefined);
 const restored=fixture(),actor=restored.room.game.units[0];actor.hp=0;
 A.recordKill(restored.room,G,null,actor,actor.model,null);actor.hp=100;
 assert.equal(restored.result()['no-loss'],undefined);
});
test('kill attribution deduplicates, excludes allies and enforces weapon, distance, cost and difficulty',()=>{
 const from=unit('RGM_79SP2'),f=fixture([from]);
 let serial=0;
 function kill(distance,weapon,ship=false,cost=1200,team=1){const t=unit('target'+serial++,ship?['Ship']:['MS'],{x:distance,team,hp:0});t.model.cost=cost;A.recordKill(f.room,G,from,t,t.model,weapon);A.recordKill(f.room,G,from,t,t.model,weapon);}
 kill(6,{special:{type:'snipe'}});kill(7,{special:{type:'snipe'}},true);kill(7,{category:'sniper'});
 assert.equal(f.result()['sniper-ships'],1);assert.equal(f.result().sniper,1);assert.equal(f.result().rain,3);
 kill(2,{weaponClass:'shell_shotgun'});kill(2,{weaponClass:'beam_shotgun'});assert.equal(f.result().shotgun,2);
 kill(2,{weaponClass:'grenade'},false,1000);kill(2,{weaponClass:'grenade'},false,1001);kill(2,{weaponClass:'grenade_launcher'});assert.equal(f.result().grenadier,1);
 const before=f.result().rain;kill(7,{special:{type:'snipe'}},false,1200,0);assert.equal(f.result().rain,before);
 f.room.settings.sweepDifficulty=5;assert.equal(f.result().sniper,undefined);assert.equal(f.result()['sniper-ships'],undefined);assert.equal(f.result().shotgun,2);
});
test('solar furnace progress belongs to an extracted Amuro actor in armed intervention',()=>{
 const a=unit('GN_001',{},{pilot:{aceId:'Pilot_EFSF_0079_N_ACE_AMR'}});a.model={prefabId:'GN_001',unitTags:['MS'],solarFurnace:{enRecoveryPercent:20}};
 const f=fixture([a],{sweepFaction:'NONE'});
 for(let i=0;i<30;i++){const t=unit('t'+i,['MS'],{team:1,hp:0});A.recordKill(f.room,G,a,t,t.model,{type:'melee'});}
 assert.equal(f.result().solar,30);a.contractExtracted=false;assert.equal(f.result().solar,undefined);
 a.contractExtracted=true;f.room.settings.sweepFaction='ZEON';assert.equal(f.result().solar,undefined);
});
test('single-match best scores never add across games; cumulative achievements do',()=>{
 let v=A.apply({},[{id:'rain',amount:60},{id:'solar',amount:20},{id:'shotgun',amount:15}]);
 v=A.apply(v,[{id:'rain',amount:50},{id:'solar',amount:20},{id:'shotgun',amount:15}]);
 assert.equal(v.rain.progress,60);assert.equal(v.solar.progress,20);assert.equal(v.shotgun.progress,30);
 assert.throws(()=>A.apply(v,[{id:'graduate',amount:3}]));assert.throws(()=>A.normalize({pmc:{progress:0,claimed:true}}));
});
test('collections use original kits, exact chassis, permanent inventory and current pilot level',()=>{
 const models={},units=[],ships=[];let serial=0;
 function own(id,role='normal',level=6,extra={}){models[id+'__original']={combatRole:role};const u={id:String(++serial),unitId:id,unitGrowth:{level},kitId:'modified',...extra};units.push(u);return u;}
 for(const role of ['raid','support','general','normal'])for(let i=0;i<10;i++)own(role+i,role);
 for(const id of ['RX_78_1','RX_78_2','RX_78_3','RX_78_4_Bst','RX_78_5_Bst','RX_78_6','RX_78_7','RMS_099'])own(id,'general');
 for(let i=0;i<3;i++)ships.push({unitId:'ship'+i,unitGrowth:{level:6}});
 own('loan','raid',6,{contactLoan:'test'});own('dead','raid',6,{destroyed:true});own('rental','raid',6,{rentalUses:3});own('low','raid',5);
 const pilots=[1,2,3].map(id=>({id,custom:true,level:8}));pilots.push({id:4,custom:true,ace:true,level:8});
 let c=A.collection({storage:{units,ships}},models,()=> 'original',pilots);assert.equal(c.graduate,3);assert.equal(c.raid,10);assert.equal(c.support,10);assert.equal(c.normal,10);assert.equal(c.governor,3);assert.equal(c.brothers,7);assert.equal(c.dias,1);
 units.splice(units.findIndex(u=>u.unitId==='RX_78_7'),1);c=A.collection({storage:{units,ships}},models,()=> 'original');assert.equal(c.brothers,6);
 assert.equal(A.status({},c).find(a=>a.id==='brothers').progress,6);
 assert.equal(A.status({brothers:{progress:7,claimed:true}},c).find(a=>a.id==='brothers').progress,7);
});
