const test=require('node:test'),assert=require('node:assert/strict'),Wire=require('../shared/state-wire');
const state=count=>({type:'state',room:'large',matchId:'battle',viewTeam:0,you:{id:'p',seat:0},revision:1,game:{round:1,tiles:Array.from({length:60},()=>Array(60).fill('plain')),units:Array.from({length:count},(_,i)=>({id:'unit-'+i,hp:1000,x:i%20,y:Math.floor(i/20),pilot:{name:'pilot '+i,stats:{shooting:150}}}))}});
for(const count of [47,48,216])test(`${count} visible units preserve every delta and bound full refresh frequency`,()=>{
 const encoder=Wire.createEncoder(),decoder=Wire.createDecoder(),s=state(count),full=[];let bytes=0,firstLength;
 for(let i=1;i<=600;i++){
  s.revision=i;s.game.units[i%count].hp--;if(i%13===0)s.game.units.reverse();
  const raw=encoder.encode(s),message=JSON.parse(raw);firstLength??=raw.length;bytes+=raw.length;if(message.type==='state')full.push(i);
  const result=decoder.decode(message);assert.deepEqual(result,s);result.game.units[0].pilot.name='local animation mutation';
 }
 assert.deepEqual(full,count<48?[1,128,256,384,512]:[1,512]);assert(bytes<firstLength*600*.03);
 encoder.reset();assert.equal(JSON.parse(encoder.encode(s)).type,'state');
 s.viewTeam=1;assert.equal(JSON.parse(encoder.encode(s)).type,'state');
});
test('large battle removes newly hidden actors and never leaks them from the wire baseline',()=>{
 const encoder=Wire.createEncoder(),decoder=Wire.createDecoder(),s=state(216);decoder.decode(JSON.parse(encoder.encode(s)));
 s.game.units=s.game.units.filter(u=>Number(u.id.slice(5))%2===0);s.revision++;
 const patch=JSON.parse(encoder.encode(s)),received=decoder.decode(patch);assert.deepEqual(received,s);assert.equal(received.game.units.length,108);
 s.game.units=[];assert.deepEqual(decoder.decode(JSON.parse(encoder.encode(s))),s);
});
