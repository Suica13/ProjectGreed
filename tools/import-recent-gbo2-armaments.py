"""Refresh recent imports from exact GBO2 hulls; BU hulls/equivalent weapons win."""
import sys,os,json,re,copy,importlib.util
from pathlib import Path
PROJECT=Path(__file__).resolve().parents[1] if Path(__file__).parent.name=='tools' else Path.cwd()
sys.path.insert(0,str(PROJECT/'tools'))
spec=importlib.util.spec_from_file_location('g',PROJECT/'tools/import-gbo2-hfa7.py');g=importlib.util.module_from_spec(spec);spec.loader.exec_module(g)
from weapon_store import loads,dumps
from native_presentation import correct
ROOT=g.ROOT; A=g.ASSETS
LABELS={
'Common_Cqb_A':('格斗','Melee','格闘','melee'),
'Common_Push_A':('冲撞','Tackle','タックル','melee'),
'EF_BeamSaber_F_FA_78_1B':('光束军刀','Beam Saber','ビーム・サーベル','melee'),
'Common_Cannon_FA_78_1B':('肩部加农炮','Shoulder Cannon','ショルダー・キャノン','cannon'),
'EF_FA_78_1B_LMS':('背部导弹发射器','Back Missile Launcher','背部ミサイル・ランチャー','missile'),
'EF_FA_78_1B_MoveShoot':('机体导弹齐射','Body Missile Salvo','機体ミサイル一斉射撃','missile'),
'EF_FA_78_1_TB_MSL':('导弹发射器［TB］','Missile Launcher [TB]','ミサイル・ランチャー［TB］','missile'),
'EF_FA_78_1_BodyMS':('机体导弹发射器','Body Missile Launcher','機体ミサイル・ランチャー','missile'),
'EF_FA_78_1_TB_AMS':('背包导弹发射器［TB］','Backpack Missile Launcher [TB]','バックパック・ミサイル［TB］','missile'),
'ZN_HeatSword_AF':('热能剑','Heat Sword','ヒート・ソード','melee'),
'ZN_TwinBeamSword_AF':('双头光束剑','Twin Beam Sword','ビーム・ナギナタ','melee'),
'ZN_TwinBeamSword_C':('双头光束剑横扫','Twin Beam Sword Sweep','ビーム・ナギナタ薙ぎ払い','melee'),
'Common_ArmGrenadeLauncher':('腕部榴弹发射器','Arm Grenade Launcher','腕部グレネード・ランチャー','grenade_launcher'),
'EF_90mmMG_Sub':('90mm副机枪','90mm Sub Machine Gun','90mm副マシンガン','machine_gun'),
'EF_Grenade_A':('手榴弹','Hand Grenade','ハンド・グレネード','grenade'),
'EF_100mmMG_Double':('双持100mm机枪','Dual 100mm Machine Guns','100mmマシンガン二挺','machine_gun'),
'Common_Vulcan_Single':('火神炮','Vulcan Gun','バルカン砲','machine_gun'),
'UK_WorkLoader_MS':('导弹发射器','Missile Launcher','ミサイル・ランチャー','missile')}
def norm(s):return re.sub('[^a-z0-9]','',s.lower())
def read(id):return loads((A/'units'/id/'unit.json').read_text(encoding='utf-8'))
def main():
 ids=set()
 for report in ['0079-missing-hulls','duel-selected-variants','duel-additional-eight','fa-78nt1-duel']:
  rows=json.loads((PROJECT/'docs/imports/reports'/f'{report}.json').read_text(encoding='utf-8'))
  if isinstance(rows,dict):rows=rows.get('units',rows.get('imported',[]))
  ids.update(row['id'] for row in rows)
 ids.update(['RX_78GP01_Aqua','FA_78_1_TB','FA_78_1_TB_WeaponModeB','FA_78_1_TB_NA','MS_06R_TB','MS_06R_TB_WeaponModeB','MS_06F_TB','RGM_79_TB'])
 files=list((ROOT/'Units/BattleUnits').rglob('*.ini'))
 effects=json.loads((A/'effects/effects.json').read_text(encoding='utf-8'));report=[]
 for id in sorted(ids):
  old=read(id);record={'id':id};report.append(record)
  if old['source'].startswith('GW_BattleUniverse'):
   record.update(status='preserved-battle-universe',source=old['source']);continue
  if old['source'].startswith('GundamWars_BattleOperation2'):
   record.update(status='already-gbo2',source=old['source']);continue
  wanted='FA_78_1_TB_StyleB' if id=='FA_78_1_TB_WeaponModeB' else id
  matches=[f for f in files if norm(f.stem)==norm(wanted)]
  if not matches:
   dirs=[d for d in (ROOT/'Units/BattleUnits').iterdir() if d.is_dir() and norm(d.name)==norm(id)]
   record.update(status='textures-only' if dirs else 'no-matching-hull');continue
  assert len(matches)==1,(id,matches)
  path=matches[0];data=copy.deepcopy(g.load(path));g.current_data=data
  data['graphics'].setdefault('icon_build',data['graphics']['icon_zoomed_out'])
  p=g.bulk.visual({'id':id,'source':path.relative_to(ROOT).as_posix()},data)
  p['weapons']={};p['skills']=[]
  for action in ['action_Weapon'+str(i) for i in range(10)]:
   parent=data.get(action,{}).get('@copyFromSection','')
   if not parent.startswith('template_'):continue
   sources=[f for f in g.bulk.graph(path) if '/Weapon/' in f.as_posix() and parent in g.load(f)]
   if not sources:continue
   source=sources[-1];found=g.bulk.weapon(p,source,effects)
   if not found:continue
   key,w=found[0];w['source']['entry']=action;g.native_weapon(p,w,data)
   stem=re.sub(r'_Lv\d+$','',source.stem)
   previous=next((v for k,v in old['weapons'].items() if re.sub(r'_Lv\d+$','',k)==stem),None)
   if previous:
    for k in ['name','localization','category','weaponClass','min','max']:
     if k in previous:w[k]=copy.deepcopy(previous[k])
   if stem in LABELS:
    label=LABELS[stem];w.update(name=label[0],localization=g.localized(label[:3]),category=label[3],weaponClass=label[3])
   w.update(sourceName='GBO2_'+stem,level=int(re.search(r'_Lv(\d+)$',source.stem)[1]) if re.search(r'_Lv(\d+)$',source.stem) else 1,actionCost=1,armamentSource='GBO2')
   w['source']['package']=ROOT.name
   w['requiredParts']=list(dict.fromkeys(part for s in w['attack']['steps'] for part in s.get('requiredParts',[])))
   if not w.get('category'):w['category']='melee' if w['type']=='melee' else 'beam_rifle' if w['type']=='beam' else 'machine_gun'
   key=stem
   if id=='FA_78_1_TB' and stem=='EF_BeamSaber_BF':key='EF_BeamSaber_Lv2'
   p['weapons'][key]=w
  assert p['weapons'],id
  p['weaponKits']=[{'id':'default','weapons':list(p['weapons']),'primary':next(iter(p['weapons'])),'cost':0}]
  # Namespace native flashes so same-name Duel effects cannot leak into GBO2 guns.
  for key,w in p['weapons'].items():
   flashes=[]
   if w['type']=='melee':
    for step in w['attack']['steps']:
     for effect in step.get('swingEffects',[]):
      if effect in effects:continue
      value=g.section(data,'effect_'+effect);image=g.resolve(value['image']);filename=g.scoped_asset(image,A/'effects/textures'/('GBO2_'+image.name))
      n=lambda k,default:g.bulk.numeric(value.get(k,default),data,default)
      effects[effect]={'texture':'textures/'+filename,'frames':int(n('total_frames',1)),'startFrame':int(n('animateFrameStart',0)),'endFrame':int(n('animateFrameEnd',0)),'fps':n('animateFrameSpeed',1)*60,'scaleFrom':n('scaleFrom',1),'scaleTo':n('scaleTo',1),'alpha':n('alpha',1),'rotation':n('dirOffset',0),'offset':{'x':n('xOffsetRelative',0),'y':n('yOffsetRelative',0)},'drift':n('ySpeedRelative',0)*60,'attached':value.get('attachedToUnit','false')=='true','sounds':[],'source':ROOT.name+'/'+w['source']['file']+': '+effect}
    continue
   for barrel in w['source']['barrels']:
    t=g.section(data,'turret_'+barrel['id']);name=t.get('shoot_flame','').strip()
    if not name or name.lower()=='none':flashes.append(None);continue
    value=g.section(data,'effect_'+name)
    if not value.get('image'):raise ValueError('Missing native flash '+id+'/'+key+'/'+name)
    image=g.resolve(value['image']);filename=g.scoped_asset(image,A/'effects/textures'/('GBO2_'+image.name))
    effect='GBO2_'+id+'_'+name
    n=lambda k,default:g.bulk.numeric(value.get(k,default),data,default)
    effects[effect]={'texture':'textures/'+filename,'frames':int(n('total_frames',1)),'startFrame':int(n('animateFrameStart',0)),'endFrame':int(n('animateFrameEnd',0)),'fps':n('animateFrameSpeed',1)*60,'scaleFrom':n('scaleFrom',1),'scaleTo':n('scaleTo',1),'alpha':n('alpha',1),'rotation':n('dirOffset',0),'offset':{'x':n('xOffsetRelative',0),'y':n('yOffsetRelative',0)},'drift':n('ySpeedRelative',0)*60,'attached':value.get('attachedToUnit','false')=='true','sounds':[],'source':ROOT.name+'/'+path.relative_to(ROOT).as_posix()+': '+name}
    effects[effect]['endFrame']=min(effects[effect]['endFrame'],effects[effect]['frames']-1);flashes.append(effect)
   if flashes and all(flashes):w['muzzleEffects']=flashes
   elif flashes and not any(flashes):w['source']['noMuzzleFlash']=True
  saved_stats=copy.deepcopy(p['stats'])
  legacy=copy.deepcopy(data);legacy['hiddenAction_GBO2Compatibility']={'setUnitMemory':'enMax=1000, boostMoveSpeed=1.4, baseReactionLevel=100, baseAccuracyLevel=100'}
  for layer in p['layers']:
   condition=layer.pop('_nativeVisibility','') or ''
   index=re.search(r'nowWeaponIndex\s*==\s*(\d+)',condition)
   if index:layer.setdefault('visibleWhen',{})['weaponDisplayIndex']=int(index[1])
   if re.sub(r'\s+','',condition).lower() in ('false','iffalse'):layer['hidden']=True
  correct(p,legacy)
  for kind,candidates in {'move':['OnMovingBoost','OnMoving'],'stagger':['Common_Stagger_A','Common_Stagger']}.items():
   p['presentation'][kind]=next((clip for clip in candidates if clip in p['animations']),p['presentation'][kind])
  for layer in p['layers']:
   if layer['name']=='Movement' and 'HoverMove' in layer.get('texture',''):layer.update(visibleWhen={'moving':True,'onLand':True},frameFps=10)
  # Keep the requested chassis panel and existing forms; replace the matching native rig
  # together with its weapon actions, so new barrels do not use stale Duel mounts.
  existing_icon=old['materials']['icon'];existing_icon_path=old['materials']['textures'].get(existing_icon)
  for field in ['skeleton','layers','materials','animations','weapons','presentation']:
   old[field]=p[field]
  if existing_icon!='MS.png' and existing_icon_path:
   old['materials']['icon']=existing_icon;old['materials']['textures'][existing_icon]=existing_icon_path
  old.pop('pairedWeapons',None)
  if old['presentation']['idle']=='ImportedIdle':
   idle=json.loads((A/'animations/Common_Idle__EMS_10.json').read_text(encoding='utf-8'));idle['curves']={k:v for k,v in idle['curves'].items() if k in old['skeleton']}
   dest=A/'animations'/(id+'__ProjectIdle.json');dest.write_text(json.dumps(idle)+'\n',encoding='utf-8');old['animations']['ProjectIdle']='../../animations/'+dest.name;old['presentation']['idle']='ProjectIdle'
  old['armamentSource']=ROOT.name+'/'+path.relative_to(ROOT).as_posix()
  old['weaponKits']=[dict(old['weaponKits'][0],weapons=list(p['weapons']),primary=next(iter(p['weapons'])))]
  for w in old['weapons'].values():
   if w.get('projectile'):w['projectile'].setdefault('forwardOffset',0)
  record.update(status='replaced',source=old['armamentSource'],weapons=list(p['weapons']))
  (A/'units'/id/'unit.json').write_text(dumps(g.aliases(old),ensure_ascii=False,indent=2)+'\n',encoding='utf-8')
  print(id,len(p['weapons']),flush=True)
 (A/'effects/effects.json').write_text(json.dumps(effects,ensure_ascii=False,indent=2)+'\n',encoding='utf-8')
 (PROJECT/'docs/imports/reports/recent-gbo2-armaments.json').write_text(json.dumps(report,ensure_ascii=False,indent=2)+'\n',encoding='utf-8')
if __name__=='__main__':main()
