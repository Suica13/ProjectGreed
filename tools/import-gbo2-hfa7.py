"""Scoped Battle Operation 2 V5 Heavy Full Armor Gundam 7th import. Source MOD is read-only.

Native unitLevel is a tier (6), not Battle Universe's thousand-scale level.
Raw tier COST and payloads remain native. Shared GBO2 policy and additive
editor adjustments are applied at runtime; same-name weapons are prepared only for this imported hull.
"""
import os,sys,copy,json,re,importlib.util,argparse,shutil,subprocess
from pathlib import Path
os.environ['PROJECTGREED_MOD_DLC_ROOT']=r'E:/RustedWarfare_Reunion/mods/GundamWars_BattleOperation2_V5'
from mod_source import ROOT,ASSETS,load,parse,section,stat,resolve
from native_combat import native_weapon,damage_spawn,CHANNELS
from weapon_store import dumps
spec=importlib.util.spec_from_file_location('bulk',Path(__file__).with_name('import-0079-page-one.py'))
bulk=importlib.util.module_from_spec(spec);spec.loader.exec_module(bulk)
bulk.MAIN=ROOT;bulk.base.MAIN=ROOT
bulk.CHANNELS=CHANNELS
# Shared files with the same name differ between MOD generations. Namespace
# only collisions and retain the imported resource reference in every consumer.
asset_aliases={}
def scoped_asset(source,target):
 if target.exists() and target.read_bytes()!=source.read_bytes():
  original=target.name;target=target.with_name('GBO2_'+target.name);asset_aliases[original]=target.name
 target.parent.mkdir(parents=True,exist_ok=True)
 if not target.exists():shutil.copyfile(source,target)
 return target.name
def aliases(value):
 if isinstance(value,dict):return {k:aliases(v) for k,v in value.items()}
 if isinstance(value,list):return [aliases(v) for v in value]
 if isinstance(value,str) and '/' in value:
  head,tail=value.rsplit('/',1)
  return head+'/'+asset_aliases.get(tail,tail)
 return value
bulk.asset=scoped_asset;bulk.base.asset=scoped_asset
current_data={}
original_load=load
def payload_load(path,*args,**kwargs):
 data=copy.deepcopy(original_load(path,*args,**kwargs))
 for _ in range(8):
  missing={v['@copyFromSection'] for v in data.values() if '@copyFromSection' in v and v['@copyFromSection'] not in data}
  for key in missing:
   if key not in current_data:raise ValueError('Missing parent '+key)
   data[key]=copy.deepcopy(current_data[key])
 for key in data:
  if key.startswith('projectile_') and 'spawnUnit' in data[key]:data[key]['spawnUnit']=damage_spawn(data[key]['spawnUnit'])
 return data
bulk.load=payload_load
NAMES={'HFA_78_3_SUPPLY':('重型全装甲7号机','Heavy Full Armor Gundam 7th','重装フルアーマーガンダム7号機')}
WEAPONS={
'EF_RX_78_7_BR':('7号机光束步枪','Gundam 7th Beam Rifle','ガンダム7号機用ビーム・ライフル','beam_rifle',2,5),
'EF_BeamSaber_F':('光束军刀','Beam Saber','ビーム・サーベル','melee',1,1),
'EF_HFA_78_3_BeamCannon_Double':('双联光束炮','Twin Beam Cannons','連装ビーム・キャノン','beam_cannon',2,6),
'EF_HFA_78_3_MegaBeamCannon':('重型MEGA光束炮','Heavy Mega Beam Cannon','大型メガ・ビーム・キャノン','beam_cannon',3,7),
'EF_HFA_78_3_MegaBeamCannon_BurstMode':('重型MEGA光束炮照射','Heavy Mega Beam Irradiation','大型メガ・ビーム照射','beam_cannon',3,7),
'EF_HFA_78_3_BodyMS':('机体导弹发射器','Body Missile Launchers','機体ミサイル・ランチャー','missile',2,5)}
def localized(names):return {lang:{'name':n} for lang,n in zip(('zh','en','ja'),names)}
def main():
 effects=bulk.read(ASSETS/'effects/effects.json');report=[];prefabs=[]
 for id,names in NAMES.items():
  global current_data
  path=ROOT/'Units/BattleUnits/RX-78-7/HFA-78-3.ini';data=load(path)
  # The heavy form's own initialization is authoritative over inherited defaults.
  current_data=data
  stats=parse(path)['hiddenAction_InitializeStats']['setUnitMemory'];values={k:float(v) for k,v in re.findall(r'(\w+)=(-?[\d.]+)',stats)}
  data=copy.deepcopy(data);data['graphics']['icon_build']=data['graphics']['icon_zoomed_out']
  p=bulk.visual({'id':id,'source':path.relative_to(ROOT).as_posix()},data)
  p.update(name=names[0],localization=localized(names),tags=['EFSF','UC_0079_T2'],weapons={},weaponKits=[],skills=[],mechanics=[],formOnly=id.endswith('_MA'))
  p['stats'].update(hp=values['baseHpMax'],en=values['baseEnMax'],cost=values['unitLevel']*250,move=round(5*values['baseBoostMoveSpeed']/1.4)+1,mobility=100,accuracy=100,actionPoints=10,vision=round(values['baseFogOfWarSightRange']/5),movementType='air' if values['flyUnit'] else 'ground',adaptability={k:min(100,values[v+'Adaptability']) for k,v in [('ground','ground'),('water','water'),('air','sky'),('space','space')]})
  p['unitTags']=['MA','LargeUnit']
  p['sourceStats'].update(nativeLevel=6,hp=values['baseHpMax'],en=values['baseEnMax'],boostSpeed=values['baseBoostMoveSpeed'],technologyEra='UC_0079_T2',technologyWeight=1,costPolicy='GBO2 tier x 250')
  p['shield'].update(hp=values['baseShieldMax'],blockChance=.5 if values['baseShieldMax'] else 0,coverage=1 if values['baseShieldMax'] else 0,requiredParts=['leftArm'] if values['baseShieldMax'] else [])
  # Only actions actually equipped by this exact form; inherited weapons of other forms stay unavailable.
  for action in ['action_Weapon'+str(i) for i in range(6)]:
   parent=data.get(action,{}).get('@copyFromSection','')
   if not parent.startswith('template_') or parent in ('template_NoWeapon','template_TransfromAction'):continue
   candidates=[f for f in bulk.graph(path) if '/Weapon/' in f.as_posix() and parent in load(f)]
   if not candidates:raise ValueError('Missing equipped weapon source '+id+'/'+parent)
   source=candidates[-1];weapons=bulk.weapon(p,source,effects)
   if not weapons:raise ValueError('No weapon payload '+str(source))
   # Multi-barrel/sequence wrappers are one weapon, not duplicated complete volleys.
   key,w=weapons[0];w['source']['entry']=action
   native_weapon(p,w,data)
   base=re.sub(r'_Lv\d+$','',source.stem);label=WEAPONS[base]
   w.update(name=label[0],localization=localized(label[:3]),category={'beam_machine_gun':'machine_gun','beam_pistol':'beam_gun','vulcan':'machine_gun'}.get(label[3],label[3]),min=label[4],max=label[5],actionCost=1,level=2 if '_Lv2' in source.stem else 1)
   w['sourceName']='GBO2_'+base
   w['requiredParts']=list(dict.fromkeys(part for step in w['attack']['steps'] for part in step.get('requiredParts',[])))
   if not w['requiredParts']:w['requiredParts']=['leftArm'] if 'Shield' in base or 'Combo' in base else ['backpack'] if base=='CB_GN_005_BeamCannon' else ['rightArm']
   if label[3]=='vulcan':w['weaponClass']='small_vulcan'
   if base.startswith('EF_HFA_78_3_'):
    w['requiredParts']=['backpack'] if 'MegaBeam' in base else []
   p['weapons'][base]=w
  p['weaponKits']=[{'id':'default','name':'标准武装','weapons':list(p['weapons']),'primary':next(iter(p['weapons'])),'cost':0}]
  for layer in p['layers']:
   condition=layer.pop('_nativeVisibility','') or ''
   index=re.search(r'nowWeaponIndex\s*==\s*(\d+)',condition)
   if index:layer.setdefault('visibleWhen',{})['weaponDisplayIndex']=int(index[1])
  from native_presentation import correct
  # Reuse mount/visibility correction; GBO2 renamed runtime memory fields.
  saved_stats=copy.deepcopy(p['stats']);saved_source=copy.deepcopy(p['sourceStats'])
  legacy=copy.deepcopy(data);legacy['hiddenAction_GBO2Compatibility']={'setUnitMemory':'enMax=1000, boostMoveSpeed='+str(values['baseBoostMoveSpeed'])+', baseReactionLevel=100, baseAccuracyLevel=100'}
  correct(p,legacy)
  p['stats']=saved_stats;p['sourceStats']=saved_source
  from native_sensors import correct as correct_sensors
  correct_sensors(p,data)
  # GBO2 has no Battle Universe carrier tag. Restore compatibility after
  # native_presentation corrects transport metadata from the source MOD.
  p['transport']={'slotCost':4,'loadTags':['CanLoadInto']}
  p['presentation']['shield']=values['baseShieldMax']>0
  icon=ASSETS/'units'/id/'textures/HFA_78_3.svg'
  if icon.exists():
   p['materials']['icon']=icon.name;p['materials']['textures'][icon.name]='textures/'+icon.name
  p['sourceStats']['adaptability']={k:values[v+'Adaptability'] for k,v in [('ground','ground'),('water','water'),('air','sky'),('space','space')]}
  for layer in p['layers']:
   bone=layer['bone']
   native_layer='decal_'+layer['name']
   if native_layer in data and re.sub(r'\s+','',section(data,native_layer).get('isVisible','')).lower() in ('false','iffalse'):
    layer['hidden']=True
   parts={'Head':'head','Eye':'head','LeftArm':'leftArm','LeftShoulder':'leftArm','LeftWeapon':'leftArm','RightArm':'rightArm','RightShoulder':'rightArm','RightWeapon':'rightArm','LeftLeg':'leftLeg','LeftFoot':'leftLeg','RightLeg':'rightLeg','RightFoot':'rightLeg'}
   if bone in parts:layer['requiredParts']=[parts[bone]]
  p['unitTags']=['MA','LargeUnit']
  p['stats'].update(speed=100,partStructuralStrength=100)
  p['stats']['footprint']={'width':1,'height':1}
  if id=='HFA_78_3_SUPPLY':
   import native_irradiation
   native_irradiation.MAIN=ROOT
   def gbo_beam_load(file,*args):
    # V5 stores all palettes in one INI; Battle Universe split them by color.
    renamed=not file.exists() and file.name.endswith('_Pink.ini')
    if renamed:file=file.with_name(file.name.replace('_Pink.ini','.ini'))
    result=copy.deepcopy(load(file,*args))
    if renamed:
     for key in list(result):
      if key.endswith('_Pink'):result[key.removesuffix('_Pink')]=result[key]
    for value in result.values():value.setdefault('imageScaleY','1')
    return result
   native_irradiation.load=gbo_beam_load
   native_irradiation.BEAMS[id]='EF_HFA_78_3_MegaBeamCannon_BurstMode'
   native_irradiation.apply(p,data)
   p['skills'][-1]['effectPrefix']='GBO2_Irradiation'
   for part in ('Start','Mid','End','Charge'):
    source=ROOT/('Resource/Image/Fx/Weapon/Beam/Charge/Image/Beam_Charge_1_Pink.png' if part=='Charge' else f'Resource/Image/Fx/Weapon/Beam/HighMegaCannon/Image/HighMegaCannon_1_{part}_Pink.png')
    name='GBO2_Irradiation_'+part+'_Pink';target=ASSETS/'effects/textures'/(name+'.png');scoped_asset(source,target)
    effect=copy.deepcopy(effects['Irradiation_'+part+'_Pink']);effect['texture']='textures/'+target.name;effect['source']=source.relative_to(ROOT).as_posix();effects[name]=effect
   p['skills'][-1]['effect']='GBO2_Irradiation_Charge_Pink'
  for source in bulk.graph(path):
   if '/Skills/' in source.as_posix() and source.suffix=='.gw':
    adapted=source.stem.startswith('TMS_') or source.stem=='GNField'
    existing=next((m for m in p['mechanics'] if m['id']==source.stem),None)
    if existing:existing['source']=source.relative_to(ROOT).as_posix()
    else:p['mechanics'].append({'id':source.stem,'status':'adapted' if adapted else 'review','name':source.stem,'source':source.relative_to(ROOT).as_posix()})
  purge=bulk.read(ASSETS/'units/FA_78_3/unit.json')['skills']
  p['skills'].extend(copy.deepcopy([v for v in purge if v.get('id')=='ExitUnit']))
  p['skills'][-1]['nativeAction']='action_Weapon6'
  p['skills'][-1]['source']['kitMap']={'default':'kit_0'}
  report.append({'id':id,'source':p['source'],'nativeLevel':6,'weapons':{k:w.get('nativeTiming') for k,w in p['weapons'].items()},'purgeTarget':'RX_78_7','review':['Native real-time stagger and DP passives are not implemented in the turn-based rules.']})
  prefabs.append(p)

 for p in prefabs:bulk.write(ASSETS/'units'/p['id']/'unit.json',aliases(p))
 catalog=bulk.read(ASSETS/'unit-catalog.json')
 for id in NAMES:
  ref=f'units/{id}/unit.json'
  if ref not in catalog['units']:catalog['units'].append(ref)
 bulk.write(ASSETS/'unit-catalog.json',catalog);bulk.write(ASSETS/'effects/effects.json',effects)
 Path('docs/imports/reports/gbo2-hfa7.json').write_text(json.dumps(report,ensure_ascii=False,indent=2)+'\n',encoding='utf-8',newline='\n')
 subprocess.run(['node','-e',"const fs=require('fs'),C=require('./tools/weapon-store.cjs'),P=require('./tools/gbo2-import-policy.cjs');const f='assets/units/HFA_78_3_SUPPLY/unit.json',d=JSON.parse(fs.readFileSync('assets/weapons.json')).definitions;fs.writeFileSync(f,JSON.stringify(C.packPrefab(P.prepare(C.expandPrefab(JSON.parse(fs.readFileSync(f)),d),d),d),null,2)+'\\n');"],check=True)
 print('Imported HFA_78_3_SUPPLY')
if __name__=='__main__':main()
