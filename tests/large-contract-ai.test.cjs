const test=require('node:test'),assert=require('node:assert/strict');
const G=require('../shared/rules'),Timing=require('../shared/movement-timing'),{createRoomEngine}=require('../shared/room-engine');
async function run(t,n=10){
 let serial=0;const events=[],errors=[],seen=new Set();
 const engine=createRoomEngine({rules:{...G,aiSquadChoice:()=>null,aiChoiceSteps:function*(game,unit){yield;return unit.moved?null:{x:unit.x+4,y:unit.y};}},randomId:()=>`squad-${++serial}`,randomToken:()=>`token-${++serial}`,randomSeed:()=>1,randomAIMoveDelay:()=>0,aiDelayMs:1,send:(_,s)=>{
  if(s.type==='error')errors.push(s);const e=s.lastEvent;if(e?.type==='move'&&!seen.has(e.id)){seen.add(e.id);events.push({id:e.unitId,time:performance.now(),duration:Timing.duration(e.path),revision:s.revision});}
 }});t.after(()=>engine.close());
 const clients=[{readyState:1},{readyState:1}];engine.join(clients[0],{mode:'create',room:'SQUADLOAD',characterFaction:'PMC'});engine.join(clients[1],{mode:'join',room:'SQUADLOAD',characterFaction:'PMC'});
 const room=engine.rooms.get('SQUADLOAD'),entry={unitId:'Type61',kitId:'standard'};
 room.game=G.create(false,1,[[entry],[entry]],false,{fogMode:'disabled'});const [a,b]=room.game.units;
 room.game.width=60;room.game.height=40;room.game.tiles=Array.from({length:40},()=>Array(60).fill('plain'));
 room.game.units=Array.from({length:36},(_,i)=>({...structuredClone(a),id:`ai-${i}`,x:3,y:3+Math.floor(i/3)*2,squadId:`group-${Math.floor(i/3)}`,squadSlot:i%3,fullBoost:{moveBonus:4,mobilityMultiplier:1}}));
 Object.assign(b,{x:54,y:15});room.game.units.push(b);
 Object.assign(room,{started:true,matchId:'large-ai',phase:'idle',activeSeats:[true,true],turnDone:[false,false],turnNotBefore:0,plans:[],planSequence:0,responses:[],reactions:[],pending:null});
 Object.assign(room.settings,{mode:'sweep',sweepDifficulty:n,fogMode:'disabled'});room.seats[0].bot=true;const start=performance.now();engine.broadcast(room);
 const end=Date.now()+15000;while(events.length<6&&Date.now()<end)await new Promise(r=>setTimeout(r,10));
 assert.equal(errors.length,0);assert(events.length>=6,`only ${events.length} moves`);
 const overlap=events.map((e,i)=>events.slice(0,i+1).filter(p=>p.time+p.duration>e.time).length);
 assert(Math.max(...overlap)<=3,JSON.stringify(overlap));assert(Math.max(...overlap)>=3,`three squads should overlap: ${JSON.stringify(events)}`);
 assert.equal(new Set(events.map(e=>Math.floor(Number(e.id.slice(3))/3))).size,events.length);
 assert(events.every((e,i)=>!i||e.revision>events[i-1].revision));
 console.log(JSON.stringify({difficulty:n,units:37,firstSixMs:performance.now()-start,maxMovingSquads:Math.max(...overlap),moves:events.map(e=>({id:e.id,ms:Math.round(e.time-start),duration:e.duration}))}));
 engine.close();
}
for(const n of [6,10])test(`N${n} overlaps three squads while preserving authority and unique revisions`,t=>run(t,n));
