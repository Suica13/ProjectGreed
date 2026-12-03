const test=require('node:test'),assert=require('node:assert/strict');
const G=require('../shared/rules'),E=require('../shared/economy'),W=require('../shared/warehouse'),Codec=require('../shared/save-codec');
const {createServer}=require('../server'),WebSocket=require('ws');
function large(){
 const value=E.initial();value.baseFacilities={version:2,levels:{hq:5,factory:5,giantFactory:5,beacon:3,academy:5}};
 value.inventory={RGM_79:110,Medea:44};value.storage=W.empty();value.licenses={RGM_79:true,Medea:true};
 return E.validate(value);
}
test('maximum warehouse survives lossless storage packing, detached records and profile validation',()=>{
 const value=large(),items=[...value.storage.units,...value.storage.ships];
 assert.equal(items.length,154);assert.equal(W.profile(items,G.models).length,154);
 const bonus=require('../shared/achievements').bonusSlots;
 assert.throws(()=>W.profile(Array.from({length:155+bonus.units+bonus.ships},(_,i)=>({...items[0],id:'overflow-'+i})),G.models));
 items[0].hp=25;items[0].brokenParts={head:true};items[0].rentalUses=3;items[0].pilotId='custom-preserved';
 const text=Codec.stringify(value),raw=JSON.stringify(value),decoded=Codec.parse(text);
 assert.deepEqual(decoded,value);assert(text.length<raw.length*.6);
 decoded.storage.units[1].unitGrowth.level=2;assert.equal(decoded.storage.units[2].unitGrowth.level,1);
 const packed=Codec.packStorage(value);packed.storagePacked.storage.units[0][0]=99999;
 assert.throws(()=>Codec.unpackStorage(packed));
 console.log(JSON.stringify({rawBytes:Buffer.byteLength(raw),packedBytes:Buffer.byteLength(text),profileBytes:Buffer.byteLength(JSON.stringify(W.profile(items,G.models)))}));
});
test('154 chassis join a real server, switch to a mission, read COST and start deployment',async t=>{
 const app=createServer({host:'127.0.0.1',port:0}),address=await app.listen(),ws=new WebSocket(`ws://127.0.0.1:${address.port}/ws`);
 t.after(async()=>{ws.terminate();await app.close();});
 const frames=[];ws.on('message',data=>frames.push(JSON.parse(data)));await new Promise((r,j)=>{ws.once('open',r);ws.once('error',j);});
 async function until(pred){const end=Date.now()+15000;while(Date.now()<end){const error=frames.find(m=>m.type==='error');assert(!error,JSON.stringify(error));const result=frames.find(pred);if(result)return result;await new Promise(r=>setTimeout(r,10));}assert.fail('Timed out waiting for room state');}
 const value=large(),items=W.profile([...value.storage.units,...value.storage.ships],G.models);
 ws.send(JSON.stringify({type:'hello',version:require('../project.json').version,mode:'create',room:'LARGEPROFILE',roomMode:'sweep',characterFaction:'PMC',name:'Large',licenses:value.licenses,inventory:value.inventory,storedUnits:items,contactTasks:[{id:'efsf-13',status:'accepted'}]}));
 await until(m=>m.type==='joined');let state=await until(m=>m.type==='state');
 const room=app.rooms.get('LARGEPROFILE');assert.equal(room.seats[0].storedUnits.length,154);
 let serial=0;async function act(action,fields={}){frames.length=0;const id='large-'+ ++serial;ws.send(JSON.stringify({type:'action',action,id,revision:state.revision,...fields}));state=await until(m=>m.type==='state'&&m.ack===id);return state;}
 await act('configure_room',{...state.settings,battleMode:'mission',mapId:'mission_efsf_13',costLimit:9000});
 assert.equal(state.settings.mode,'mission');assert(G.armyBudget(state.settings,state.members.find(m=>m.seat===0))>0);
 const ship=items.find(u=>u.unitId==='Medea');
 await act('start_game',{formation:[{unitId:ship.unitId,kitId:ship.kitId,stockId:ship.id}],storedUnits:items});
 assert.equal(state.phase,'assembly');await act('confirm_formation');assert.equal(state.phase,'deployment');
});
