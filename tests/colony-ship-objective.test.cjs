const test=require('node:test'),assert=require('node:assert/strict'),G=require('../shared/rules'),M=require('../shared/mission-mode'),C=require('../shared/mission-commissions');
const map=G.getMap('mission_efsf_29'),m=map.mission;
test('colony interception has four initial ship objectives and no ship reinforcement',()=>{
 M.validate(m,map,G);
 const ships=m.actors.filter(a=>a.team===1 && G.models[a.unitId+'__'+a.kitId].ship);
 assert.equal(ships.length,4);assert(ships.every(a=>a.initial && a.group==='targets'));
 assert.equal(ships.filter(a=>a.unitId==='GwanzanClass').length,1);
 assert.equal(m.actors.filter(a=>a.group==='targets').length,4);
 assert.deepEqual(m.protect,[]);assert.equal(m.commission.deadlineRound,20);assert(!m.commission.nodes);
 for(const e of m.events)for(const a of e.actions)if(a.type==='spawn')assert(a.actors.every(id=>!ships.some(s=>s.id===id)));
 assert.equal(m.events.find(e=>e.id==='enemy-support-1').when.group,'enemy-wave-0');
});
for(const [round,remaining,expected] of [[20,1,undefined],[20,0,0],[21,1,1],[21,0,1]])test(`colony deadline round ${round} ships ${remaining}`,()=>{
 const targets=m.actors.filter(a=>a.group==='targets');
 const game={round,units:[...targets.map((a,i)=>({missionActor:a.id,team:1,hp:i<remaining?1:0})),{team:1,hp:10}],mission:{commission:{kills:[],visited:[],failed:false}}};
 C.poll({game,settings:{mapId:map.id}},G);assert.equal(game.mission.requestedWinner,expected);
});
