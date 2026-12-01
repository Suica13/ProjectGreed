"""Port ProjectWar NEWCITY_01 without changing its source checkout or artwork."""
from pathlib import Path
import json, math, base64, shutil, sys, subprocess
ROOT=Path(__file__).resolve().parents[1]
SOURCE=Path(sys.argv[1]) if len(sys.argv)>1 else Path('F:/ProjectWar/public/assets/maps/NEWCITY_01')
OUT=ROOT/'assets/maps/projectwar-newcity';OUT.mkdir(parents=True,exist_ok=True)
source=json.loads((SOURCE/'map.json').read_text(encoding='utf-8'))
# Preserve native terrain pixels and sprite placement; no generated replacement art.
subprocess.run(['node',str(ROOT/'tools/compose-projectwar-newcity.cjs'),str(SOURCE),str(OUT/'newcity.png')],check=True)
shutil.copyfile(SOURCE/'map.json',OUT/'source-map.json')
W,H=30,19;unit=320
terrain=[['plain']*W for _ in range(H)]
for y in range(H):
 for x in range(W):
  wx,wy=(x+.5)*unit,(y+.5)*unit
  for b in source['obstacles']:
   if abs(wx-b['x'])<b['width']/2 and abs(wy-b['y'])<b['height']/2:
    terrain[y][x]='rock';break
  if terrain[y][x]=='plain' and any('Woods' in s['file'] and abs(wx-s['x'])<s['width']/2 and abs(wy-s['y'])<s['height']/2 for s in source['sprites']):terrain[y][x]='forest'
occupied=set()
def clear(x,y,size=3):
 return x>=0 and y>=0 and x+size<=W and y+size<=H and all(terrain[yy][xx]!='rock' and (xx,yy) not in occupied for yy in range(y,y+size) for xx in range(x,x+size))
def nearest(x,y,area=None,size=3):
 choices=[(xx,yy) for yy in range(max(0,y-10),min(H-size+1,y+11)) for xx in range(max(0,x-10),min(W-size+1,x+11)) if clear(xx,yy,size) and (not area or (area['x']<=xx and xx+size<=area['x']+area['width'] and area['y']<=yy and yy+size<=area['y']+area['height']))]
 if not choices:raise ValueError('No deployment space')
 return min(choices,key=lambda p:((p[0]-x)**2+(p[1]-y)**2,p[1],p[0]))
# Authored road cells. Facilities and point anchors occupy ONE cell; their
# capture/support radii are independent and must not displace their artwork.
base_cells={'base-A':(3,3),'base-B':(3,7),'base-C':(3,13),
            'base-X':(27,3),'base-Y':(27,7),'base-Z':(27,13)}
point_cells={'point-1':(9,4),'point-2':(20,4),'point-7':(14,7),
             'point-10':(9,16),'point-11':(20,16)}
facilities=[];points=[]
for b in source['bases']:
 x,y=base_cells[b['id']]
 if not clear(x,y,1):raise ValueError('HQ road cell is blocked: '+b['id'])
 facilities.append(dict(id=b['id'],type='base',team=b['owner'],x=x,y=y));occupied.add((x,y))
for p in source['points']:
 x,y=point_cells[p['id']]
 if not clear(x,y,1):raise ValueError('Point road cell is blocked: '+p['id'])
 points.append(dict(id=p['id'],name='据点 '+p['name'],x=x,y=y));occupied.add((x,y))
areas=[dict(x=0,y=8,width=12,height=11),dict(x=18,y=8,width=12,height=11)]
spawns=[];deployment=[]
for position in range(5):
 for team in range(2):
  a=areas[team];x,y=nearest(a['x']+2+(position%3)*3,a['y']+2+(position//3)*3,a,size=1)
  spawns.append(dict(team=team,position=position+1,x=x,y=y));deployment.append(dict(a))
  occupied.add((x,y))
old=json.loads((ROOT/'assets/maps/battlefield/frontline.json').read_text(encoding='utf-8'))
name='雇佣兵战争 · 新都市';description='移植自ProjectWar新都市：每方三座主基地、五个据点。保留战力条与据点消耗，编组被击毁后不能重新部署。'
colors={'plain':'#4d484b','rock':'#4b4543','forest':'#3f563d'}
doc=dict(format='ProjectGreedTileMap',version=1,id='battlefield_newcity',name=name,description=description,width=W,height=H,tileWidth=40,tileHeight=40,environment='ground',defaultTerrain='plain',maxTeams=2,playersPerTeam=5,supportedModes=['battlefield'],seed=1,tilesets=[],tiles=[dict(id='terrain_'+t,name=t,terrain=t,environment='ground',color=c,decorative=False,dynamic=False) for t,c in colors.items()],rules=[],units=[],spawns=spawns,deploymentAreas=deployment)
doc['layers']=[dict(id='newcity-rules',name='地形规则',type='tile',placement='below',decorative=False,dynamic=False,visible=True,opacity=1,data=['terrain_'+t for row in terrain for t in row]),dict(id='newcity-native',name='ProjectWar新都市原图',type='image',placement='below',decorative=True,dynamic=False,visible=True,opacity=1,image=dict(src='data:image/png;base64,'+base64.b64encode((OUT/'newcity.png').read_bytes()).decode(),x=0,y=0,width=W,height=H))]
doc['surfaceCover']=False
doc['climate']=dict(weather=dict(allowed=['overcast'],weights=dict(overcast=1),durationRounds=5,fixed=True),time=dict(allowed=['noon'],durationRounds=5,fixed=True))
mapdata={k:doc[k] for k in ['id','name','description','width','height','environment','maxTeams','playersPerTeam','supportedModes','spawns','deploymentAreas','surfaceCover','climate']}
mapdata.update(deploymentRadius=4,tiles=terrain,cellEnvironments=[['ground']*W for _ in range(H)],tileMap=doc,battlefield={**old['battlefield'],'facilities':facilities,'points':points})
mapdata['localization']={'en':{'name':'Mercenary War · New City','description':'ProjectWar New City: three headquarters per side and five control points. Strength attrition remains; destroyed formations cannot redeploy.'},'ja':{'name':'傭兵戦争・新都市','description':'ProjectWarの新都市を移植。各陣営に主基地3基、拠点5か所。戦力消耗を維持し、撃破された編隊は再出撃できません。'}}
(ROOT/'assets/maps/battlefield/newcity.json').write_text(json.dumps(mapdata,ensure_ascii=False,separators=(',',':'))+'\n',encoding='utf-8')
catalog=ROOT/'assets/unit-catalog.json';c=json.loads(catalog.read_text(encoding='utf-8'));c['maps']=[p for p in c['maps'] if not p.startswith('maps/battlefield/')]+['maps/battlefield/newcity.json'];catalog.write_text(json.dumps(c,ensure_ascii=False,indent=2)+'\n',encoding='utf-8')
print(json.dumps(dict(map=doc['id'],size=[W,H],bases=facilities,points=points,pngBytes=(OUT/'newcity.png').stat().st_size)))
