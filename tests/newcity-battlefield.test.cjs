const test=require('node:test'),assert=require('node:assert/strict');
const G=require('../shared/rules'),B=G.battlefieldMode,M=require('../shared/map-document');
const source=require('../assets/maps/projectwar-newcity/source-map.json');
function game(){const armies=Array(12).fill(null);armies[2]=[{unitId:'Type61',kitId:'standard'}];return G.create(false,7319,armies,false,{mode:'battlefield',mapId:B.defaultMapId,battlefieldTeams:[{faction:'EFSF',era:'UC_0079_T1'},{faction:'ZEON',era:'UC_0079_T1'}]});}
test('NewCity is the only offered battlefield and preserves the source bases and five points',()=>{
 assert.deepEqual(require('../assets/unit-catalog.json').maps.filter(p=>p.startsWith('maps/battlefield/')),['maps/battlefield/newcity.json']);
 const map=G.getMap(B.defaultMapId);M.validate(map.tileMap);B.validateMap(map);assert.equal(map.width,30);assert.equal(map.height,19);assert.equal(map.tileMap.spawns.length,10);assert.equal(map.tileMap.tileWidth,40);
 assert.deepEqual(map.battlefield.points.map(p=>p.id),source.points.map(p=>p.id));
 for(const team of [0,1])assert.equal(map.battlefield.facilities.filter(f=>f.team===team&&f.type==='base').length,3);
 assert.deepEqual(map.battlefield.facilities.map(b=>[b.x,b.y]),[[3,3],[3,7],[3,13],[27,3],[27,7],[27,13]]);
 assert.deepEqual(map.battlefield.points.map(p=>[p.x,p.y]),[[9,4],[20,4],[14,7],[9,16],[20,16]]);
 const occupied=new Set();
 for(const site of [...map.battlefield.facilities,...map.battlefield.points]){
  const x=site.x,y=site.y,key=x+','+y;
  assert(x<map.width&&y<map.height);assert.notEqual(map.tiles[y][x],'rock');assert(!occupied.has(key));occupied.add(key);
 }
 for(const [i,spawn] of map.tileMap.spawns.entries()){
  const area=map.tileMap.deploymentAreas[i],key=spawn.x+','+spawn.y;
  assert(spawn.x>=area.x&&spawn.x<area.x+area.width&&spawn.y>=area.y&&spawn.y<area.y+area.height);
  assert.notEqual(map.tiles[spawn.y][spawn.x],'rock');assert(!occupied.has(key));occupied.add(key);
 }
 assert(map.tiles.flat().includes('rock'));assert(map.tiles.flat().includes('forest'));assert(map.tileMap.layers.some(l=>l.type==='image'&&l.image.src.startsWith('data:image/png;base64,')));
 for(const team of [0,1]){const a=map.tileMap.deploymentAreas.filter((_,i)=>i%2===team);assert(a.every(v=>JSON.stringify(v)===JSON.stringify(a[0])));}
});
test('destroyed player formations never redeploy, including legacy queued requests',()=>{
 const g=game(),actor=g.units.find(u=>G.ownerOf(u)===2);actor.hp=0;g.battlefield.reserves=[{id:actor.id,ownerSeat:2,readyRound:0,request:{siteId:'base:base-A',arrivalRound:0}}];B.sync(G,g);assert.deepEqual(g.battlefield.reserves,[]);assert.throws(()=>B.requestDeployment(G,g,2,actor.id,'base:base-A'),/不允许重新部署/);g.round=20;B.advance(G,g);assert.equal(g.units.filter(u=>G.ownerOf(u)===2&&u.hp>0).length,0);
});
test('three headquarters remain required when strength survives; strength attrition and round limit still decide results',()=>{
 const g=game(),bases=g.units.filter(u=>u.team===0&&u.facility?.type==='base'),maximum=g.battlefield.maximum[0];
 bases[0].hp=Math.floor(bases[0].hp/2);B.sync(G,g);assert.equal(g.battlefield.strength[0],maximum);
 for(let i=0;i<3;i++){
  bases[i].hp=0;B.sync(G,g);assert.equal(g.battlefield.strength[0],maximum*(1-(i+1)*.25));
  assert.equal(g.winner,i===2?1:null);assert.equal(g.battlefield.basesAlive[0],2-i);
  B.sync(G,g);assert.equal(g.battlefield.strength[0],maximum*(1-(i+1)*.25));
 }

 const depleted=game();depleted.battlefield.losses[1]=depleted.battlefield.maximum[1];B.sync(G,depleted);assert.equal(depleted.winner,0);assert.equal(depleted.battlefield.basesAlive[1],3);
 const timed=game();timed.battlefield.completed=100;timed.battlefield.losses[0]=100;B.sync(G,timed);assert.equal(timed.winner,1);assert.equal(timed.battlefield.result,'time-limit');
});
test('capture point disadvantage drains strength once per round; simultaneous base destruction draws',()=>{
 const g=game();g.units=g.units.filter(u=>u.facility);g.battlefield.points[0].owner=0;g.round=2;B.advance(G,g);assert.equal(g.battlefield.controlLosses[1],g.battlefield.maximum[1]/100);B.advance(G,g);assert.equal(g.battlefield.controlLosses[1],g.battlefield.maximum[1]/100);
 for(const u of g.units.filter(u=>u.facility?.type==='base'))u.hp=0;B.sync(G,g);assert.equal(g.winner,-1);g.round+=20;B.advance(G,g);assert(g.units.filter(u=>u.facility?.type==='base').every(u=>u.hp===0));
});

test('HFA783 occupies one cell in every heading without changing its native artwork',()=>{
 const id=Object.keys(G.models).find(id=>id.startsWith('HFA_78_3_SUPPLY'));
 assert(id);
 for(const angle of [0,90,180,270])assert.equal(G.cells({model:id,x:5,y:5,angle}).length,1);
});
